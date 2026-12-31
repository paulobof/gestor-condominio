package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.complaint.ComplaintException;
import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Para quem a gestão envia, da conta dela, os e-mails de reclamações: a síndica/administração e o
 * conselho em cópia. Os endereços são PII: nunca vão para log nem para mensagem de erro.
 */
@Service
@RequiredArgsConstructor
public class SyndicEmailService {

  public static final String TO_KEY = "complaints.syndic_email";
  public static final String CC_KEY = "complaints.council_emails";
  static final int MAX_CC = 10;

  /** Tamanho de {@code app_setting.value}; também mantém o link do e-mail curto. */
  static final int MAX_CC_CHARS = 500;

  // Sem separadores, aspas, sinais de menor/maior nem quebras: o endereço vai em link e cabeçalho.
  private static final Pattern EMAIL =
      Pattern.compile(
          "[a-z0-9_%+'-]+(\\.[a-z0-9_%+'-]+)*"
              + "@([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]([a-z0-9-]*[a-z0-9])");

  private final AppSettingRepository settings;

  @Transactional(readOnly = true)
  public SyndicEmailView get() {
    String cc = value(CC_KEY);
    return new SyndicEmailView(value(TO_KEY), cc == null ? List.of() : List.of(cc.split(",")));
  }

  /** Destinatário obrigatório para enviar por e-mail; sem ele, 422 com orientação. */
  @Transactional(readOnly = true)
  public void require() {
    if (value(TO_KEY) == null) {
      throw new ComplaintException(
          "NO_SYNDIC_EMAIL",
          "Cadastre o e-mail da síndica ou administração em Encaminhar reclamações.");
    }
  }

  @Transactional
  public SyndicEmailView save(String rawTo, List<String> rawCc, UUID actor) {
    String to = normalize(rawTo);
    Set<String> cc = new LinkedHashSet<>();
    for (String raw : rawCc == null ? List.<String>of() : rawCc) {
      String email = normalize(raw);
      if (!email.isEmpty()) cc.add(email);
    }
    cc.remove(to); // quem já é o destinatário não recebe cópia
    if (to.isEmpty() && !cc.isEmpty()) {
      throw invalid("Informe o e-mail da síndica ou administração antes dos e-mails em cópia.");
    }
    if (cc.size() > MAX_CC) {
      throw invalid("Informe no máximo " + MAX_CC + " e-mails em cópia.");
    }
    String joined = String.join(",", cc);
    if (joined.length() > MAX_CC_CHARS) {
      throw invalid("A lista de e-mails em cópia está longa demais.");
    }
    put(TO_KEY, to.isEmpty() ? null : to, actor);
    put(CC_KEY, joined.isEmpty() ? null : joined, actor);
    return new SyndicEmailView(to.isEmpty() ? null : to, List.copyOf(cc));
  }

  private static String normalize(String raw) {
    String email = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
    if (email.isEmpty()) return email;
    if (email.length() > 254 || email.indexOf('@') > 64 || !EMAIL.matcher(email).matches()) {
      throw invalid("Há um e-mail inválido. Confira os endereços.");
    }
    return email;
  }

  private String value(String key) {
    return settings.findByKey(key).map(AppSetting::getValue).filter(v -> !v.isBlank()).orElse(null);
  }

  private void put(String key, String value, UUID actor) {
    settings
        .findByKey(key)
        .ifPresentOrElse(
            s -> s.change(value, actor), () -> settings.save(AppSetting.of(key, value, actor)));
  }

  private static ComplaintException invalid(String message) {
    return new ComplaintException("INVALID_INPUT", message);
  }
}
