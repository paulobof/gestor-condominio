package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.activity.ActivityAction;
import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.Complaint;
import br.com.condominio.feature.complaint.ComplaintAdminService;
import br.com.condominio.feature.complaint.ComplaintEventWriter;
import br.com.condominio.feature.complaint.ComplaintException;
import br.com.condominio.feature.complaint.ComplaintRepository;
import br.com.condominio.feature.complaint.ComplaintStatus;
import br.com.condominio.feature.complaint.DispatchChannel;
import br.com.condominio.feature.complaint.batch.ComplaintBatchService;
import br.com.condominio.feature.complaint.batch.dto.ComplaintBatchView;
import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.email.ChargeLine;
import br.com.condominio.feature.complaint.email.ComplaintEmailRenderer;
import br.com.condominio.feature.complaint.email.EmailDraft;
import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * O que a gestão leva à síndica: o lote de encaminhamento, as cobranças e o alerta diário de prazo
 * vencido. Nunca com autor nem unidade. Por WhatsApp, o app envia pelo outbox depois do commit
 * ({@link SyndicWhatsAppListener}). Por e-mail, o app só prepara o texto: quem envia é a gestão, da
 * conta dela, e nada muda até ela confirmar.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SyndicDispatchService {

  /** Marca do último dia em que o alerta de prazo vencido rodou (idempotência diária). */
  static final String OVERDUE_MARK = "complaints.overdue_alert.last_date";

  private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  private final ComplaintRepository repo;
  private final ComplaintBatchService batches;
  private final SyndicContactService contacts;
  private final ComplaintCatalogService catalog;
  private final ComplaintEventWriter events;
  private final ApplicationEventPublisher publisher;
  private final ActivityNotifier activity;
  private final FrontendLinks links;
  private final AppSettingRepository settings;
  private final Clock clock;
  private final SyndicEmailService emails;
  private final ComplaintEmailRenderer emailRenderer;

  /**
   * "Enviar para a síndica": confirma o lote e envia o texto numa só transação. Lote desatualizado
   * (texto diferente do que a gestão viu) → 409 BATCH_STALE e nada é gravado nem enviado.
   */
  @Transactional
  public ComplaintBatchView sendBatch(List<UUID> ids, String expectedText, UUID actor) {
    requireText(expectedText);
    SyndicContact contact = contacts.require();
    ComplaintBatchView batch = batches.create(ids, expectedText, actor, DispatchChannel.WHATSAPP);
    Map<String, Object> data = withLink(contact);
    data.put("text", batch.renderedText());
    publisher.publishEvent(
        new SyndicMessage(contact.phone(), WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH, data));
    return batch;
  }

  /**
   * "Já enviei, marcar como encaminhadas": confirma o lote que a gestão enviou por e-mail, com a
   * mesma conferência do texto (409 BATCH_STALE se algo mudou depois de gerado).
   */
  @Transactional
  public ComplaintBatchView confirmBatchByEmail(List<UUID> ids, String expectedText, UUID actor) {
    requireText(expectedText);
    emails.require();
    return batches.create(ids, expectedText, actor, DispatchChannel.EMAIL);
  }

  /** E-mail de cobrança pronto para enviar. Não registra nada. */
  @Transactional(readOnly = true)
  public EmailDraft previewChargeEmail(List<UUID> ids) {
    LocalDate today = today(clock.now());
    return chargeEmail(loadChargeable(ids, today), today);
  }

  /**
   * Registra a cobrança que a gestão enviou por e-mail. Se o texto enviado não corresponde mais às
   * reclamações (409 CHARGE_STALE), nada é gravado.
   */
  @Transactional
  public ChargeResult confirmChargeByEmail(List<UUID> ids, String expectedText, UUID actor) {
    requireText(expectedText);
    emails.require();
    Instant now = clock.now();
    LocalDate today = today(now);
    List<Complaint> list = loadChargeable(ids, today);
    if (!expectedText.equals(chargeEmail(list, today).body())) {
      throw new ComplaintException(
          "CHARGE_STALE",
          "Alguma reclamação mudou depois que o e-mail de cobrança foi gerado. Confira o texto novo"
              + " antes de confirmar.");
    }
    recordCharge(list, actor, now, DispatchChannel.EMAIL);
    return new ChargeResult(list.size(), now);
  }

  /**
   * "Cobrar síndica" por WhatsApp (um item ou vários): só ENCAMINHADAS sem resposta ou com prazo
   * vencido. Grava o evento CHARGED e a data da última cobrança em cada uma e envia uma mensagem só
   * com a lista.
   */
  @Transactional
  public ChargeResult charge(List<UUID> ids, UUID actor) {
    SyndicContact contact = contacts.require();
    Instant now = clock.now();
    List<Complaint> list = loadChargeable(ids, today(now));
    recordCharge(list, actor, now, DispatchChannel.WHATSAPP);
    Map<String, Object> data = withLink(contact);
    data.put("items", itemLines(list));
    publisher.publishEvent(
        new SyndicMessage(contact.phone(), WhatsAppTemplate.COMPLAINT_SYNDIC_CHARGE, data));
    return new ChargeResult(list.size(), now);
  }

  private void recordCharge(
      List<Complaint> list, UUID actor, Instant now, DispatchChannel channel) {
    for (Complaint c : list) {
      c.charge(actor, now, channel);
      events.flush(c);
    }
  }

  private List<Complaint> loadChargeable(List<UUID> ids, LocalDate today) {
    Set<UUID> distinct = new LinkedHashSet<>(ids);
    List<Complaint> list = repo.findAllById(distinct);
    if (list.size() != distinct.size()) {
      throw new ComplaintException("NOT_FOUND", "Alguma reclamação não foi encontrada.");
    }
    for (Complaint c : list) {
      if (!isChargeable(c, today)) {
        throw new ComplaintException(
            "INVALID_STATE",
            "A reclamação #"
                + c.getCode()
                + " não está aguardando a síndica (só encaminhadas sem resposta ou com prazo"
                + " vencido).");
      }
    }
    return list;
  }

  private EmailDraft chargeEmail(List<Complaint> list, LocalDate today) {
    CatalogIndex idx = indexOf(list);
    return emailRenderer.charge(
        today,
        list.stream()
            .map(
                c ->
                    new ChargeLine(
                        c.getCode() == null ? 0 : c.getCode(),
                        idx.typeName(c.getTypeId()),
                        idx.subtypeName(c.getSubtypeId()),
                        idx.locationName(c.getLocationId()),
                        c.getLocationDetail(),
                        c.getDescription(),
                        c.getForwardedAt() == null ? null : today(c.getForwardedAt()),
                        c.getDueDate()))
            .toList());
  }

  private static void requireText(String expectedText) {
    if (expectedText == null || expectedText.isBlank()) {
      throw new ComplaintException("INVALID_INPUT", "Gere o texto antes de enviar.");
    }
  }

  /** Encaminhada sem resposta da síndica, ou com prazo já vencido. */
  public static boolean isChargeable(Complaint c, LocalDate today) {
    if (c.getStatus() != ComplaintStatus.FORWARDED) return false;
    boolean noResponse = c.getSyndicResponse() == null || c.getSyndicResponse().isBlank();
    boolean overdue = c.getDueDate() != null && c.getDueDate().isBefore(today);
    return noResponse || overdue;
  }

  /**
   * Alerta diário de prazo vencido: avisa o grupo da gestão e a síndica (se houver destino). Roda
   * no máximo uma vez por dia (America/Sao_Paulo): a marca em app_setting é lida com lock e gravada
   * na mesma transação, então uma segunda execução no mesmo dia não envia nada.
   *
   * @return quantas reclamações vencidas foram avisadas (0 se já rodou hoje ou não há nenhuma)
   */
  @Transactional
  public int alertOverdue() {
    LocalDate today = today(clock.now());
    AppSetting mark =
        settings
            .findByKeyForUpdate(OVERDUE_MARK)
            .orElseGet(() -> settings.saveAndFlush(AppSetting.of(OVERDUE_MARK, null, null)));
    if (today.toString().equals(mark.getValue())) {
      log.info("complaint.overdue.skipped reason=already_ran_today");
      return 0;
    }
    mark.change(today.toString(), null);
    List<Complaint> overdue =
        repo.findByStatusAndDueDateBeforeOrderByDueDateAsc(ComplaintStatus.FORWARDED, today);
    if (overdue.isEmpty()) return 0;
    String codes = overdue.stream().map(c -> "#" + c.getCode()).collect(Collectors.joining(", "));
    activity.notify(
        ActivityAction.ALERT,
        "Reclamações com prazo vencido",
        codes,
        null,
        links.adminComplaints());
    SyndicContact contact = contacts.resolve();
    if (contact.available()) {
      Map<String, Object> data = withLink(contact);
      data.put("items", itemLines(overdue));
      publisher.publishEvent(
          new SyndicMessage(contact.phone(), WhatsAppTemplate.COMPLAINT_SYNDIC_OVERDUE, data));
    }
    log.info("complaint.overdue.alerted count={} syndic={}", overdue.size(), contact.source());
    return overdue.size();
  }

  /** Uma linha por reclamação: "• #12 · Tipo / Subtipo · Local (detalhe) · prazo dd/MM/yyyy". */
  String itemLines(List<Complaint> list) {
    CatalogIndex idx = indexOf(list);
    return list.stream()
        .map(
            c -> {
              StringBuilder sb =
                  new StringBuilder("• #")
                      .append(c.getCode())
                      .append(" · ")
                      .append(idx.typeName(c.getTypeId()))
                      .append(" / ")
                      .append(idx.subtypeName(c.getSubtypeId()))
                      .append(" · ")
                      .append(idx.locationName(c.getLocationId()));
              if (c.getLocationDetail() != null && !c.getLocationDetail().isBlank()) {
                sb.append(" (").append(c.getLocationDetail()).append(")");
              }
              if (c.getDueDate() != null) {
                sb.append(" · prazo ").append(c.getDueDate().format(BR_DATE));
              }
              return sb.toString();
            })
        .collect(Collectors.joining("\n"));
  }

  private CatalogIndex indexOf(List<Complaint> list) {
    return catalog.index(
        list.stream().map(Complaint::getTypeId).collect(Collectors.toSet()),
        list.stream().map(Complaint::getSubtypeId).collect(Collectors.toSet()),
        list.stream().map(Complaint::getLocationId).collect(Collectors.toSet()));
  }

  /** A síndica que usa o app recebe o link da tela dela; o número avulso, não. */
  private Map<String, Object> withLink(SyndicContact contact) {
    Map<String, Object> data = new HashMap<>();
    if (contact.source() == SyndicContact.Source.USER) data.put("link", links.syndicComplaints());
    return data;
  }

  private static LocalDate today(Instant now) {
    return LocalDate.ofInstant(now, ComplaintAdminService.ZONE);
  }

  public record ChargeResult(int count, Instant chargedAt) {}
}
