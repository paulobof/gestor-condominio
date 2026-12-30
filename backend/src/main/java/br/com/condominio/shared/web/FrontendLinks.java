package br.com.condominio.shared.web;

import br.com.condominio.feature.password.PasswordResetProperties;
import java.net.URI;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Links absolutos para telas do frontend, usados nas mensagens de WhatsApp. A base vem de {@code
 * app.frontend.base-url} (env {@code APP_FRONTEND_BASE_URL}); sem ela, usa a origem de {@code
 * app.password-reset.base-url}, que já aponta para o frontend de cada ambiente.
 */
@Component
public class FrontendLinks {

  private final String base;

  public FrontendLinks(
      @Value("${app.frontend.base-url:}") String explicitBase, PasswordResetProperties reset) {
    this.base = resolveBase(explicitBase, reset.getBaseUrl());
  }

  static String resolveBase(String explicitBase, String resetUrl) {
    if (explicitBase != null && !explicitBase.isBlank()) {
      return explicitBase.strip().replaceAll("/+$", "");
    }
    URI u = URI.create(resetUrl);
    return u.getScheme() + "://" + u.getRawAuthority();
  }

  /** Origem do frontend, sem barra final. */
  public String base() {
    return base;
  }

  /** Reclamação como o morador vê. */
  public String complaint(UUID id) {
    return base + "/reclamacoes/" + id;
  }

  /** Lista da gestão de reclamações. */
  public String adminComplaints() {
    return base + "/admin/reclamacoes";
  }

  /** Tela da síndica (só encaminhadas). */
  public String syndicComplaints() {
    return base + "/sindica/reclamacoes";
  }

  /** Reclamação na tela de gestão. */
  public String adminComplaint(UUID id) {
    return base + "/admin/reclamacoes/" + id;
  }
}
