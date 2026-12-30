package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.complaint.ComplaintException;
import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolve o destino das mensagens à síndica: primeiro a usuária ativa com a role Síndico que tenha
 * telefone; senão o "WhatsApp da síndica" configurado pela gestão (app_setting). O número é PII:
 * nunca vai para log.
 */
@Service
@RequiredArgsConstructor
public class SyndicContactService {

  public static final String SETTING_KEY = "complaints.syndic_whatsapp";

  // JdbcTemplate não passa pelo @SQLRestriction: filtros de soft delete explícitos.
  private static final String SYNDIC_USER_PHONE =
      "SELECT u.phone FROM \"user\" u "
          + "JOIN user_role ur ON ur.user_id = u.id "
          + "JOIN role r ON r.id = ur.role_id "
          + "WHERE r.name = 'SYNDIC' AND u.status = 'ACTIVE' AND u.deleted_at IS NULL "
          + "AND u.phone IS NOT NULL AND btrim(u.phone) <> '' "
          + "ORDER BY ur.assigned_at LIMIT 1";

  private final JdbcTemplate jdbc;
  private final AppSettingRepository settings;

  @Transactional(readOnly = true)
  public SyndicContact resolve() {
    List<String> phones = jdbc.queryForList(SYNDIC_USER_PHONE, String.class);
    if (!phones.isEmpty()) return new SyndicContact(SyndicContact.Source.USER, phones.get(0));
    String configured = configuredPhone();
    return configured == null
        ? SyndicContact.none()
        : new SyndicContact(SyndicContact.Source.SETTING, configured);
  }

  /** Destino obrigatório para enviar; sem ele, 422 com orientação. */
  @Transactional(readOnly = true)
  public SyndicContact require() {
    SyndicContact c = resolve();
    if (!c.available()) {
      throw new ComplaintException(
          "NO_SYNDIC_CONTACT",
          "Não há para onde enviar: cadastre a síndica no app com telefone ou informe o WhatsApp da"
              + " síndica nas configurações de reclamações.");
    }
    return c;
  }

  @Transactional(readOnly = true)
  public String configuredPhone() {
    return settings
        .findByKey(SETTING_KEY)
        .map(AppSetting::getValue)
        .filter(v -> v != null && !v.isBlank())
        .orElse(null);
  }

  /** Grava (ou limpa, com vazio) o "WhatsApp da síndica". Guarda só os dígitos. */
  @Transactional
  public void setConfiguredPhone(String raw, UUID actor) {
    String digits = raw == null ? "" : raw.replaceAll("\\D", "");
    if (!digits.isEmpty() && (digits.length() < 10 || digits.length() > 13)) {
      throw new ComplaintException(
          "INVALID_INPUT", "Informe o WhatsApp com DDD (ex.: 11 98888-7777).");
    }
    String value = digits.isEmpty() ? null : digits;
    settings
        .findByKey(SETTING_KEY)
        .ifPresentOrElse(
            s -> s.change(value, actor),
            () -> settings.save(AppSetting.of(SETTING_KEY, value, actor)));
  }
}
