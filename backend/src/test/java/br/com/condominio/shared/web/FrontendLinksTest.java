package br.com.condominio.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.condominio.feature.password.PasswordResetProperties;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class FrontendLinksTest {

  private static PasswordResetProperties reset(String url) {
    PasswordResetProperties p = new PasswordResetProperties();
    p.setBaseUrl(url);
    return p;
  }

  @Test
  void withoutExplicitBase_usesOriginOfPasswordResetUrl() {
    UUID id = UUID.randomUUID();
    FrontendLinks links = new FrontendLinks("", reset("https://app.exemplo.com.br/reset"));
    assertThat(links.complaint(id)).isEqualTo("https://app.exemplo.com.br/reclamacoes/" + id);
    assertThat(links.adminComplaint(id))
        .isEqualTo("https://app.exemplo.com.br/admin/reclamacoes/" + id);
    assertThat(links.adminComplaints()).isEqualTo("https://app.exemplo.com.br/admin/reclamacoes");
    assertThat(links.syndicComplaints())
        .isEqualTo("https://app.exemplo.com.br/sindica/reclamacoes");
  }

  @Test
  void explicitBase_winsAndTrailingSlashIsDropped() {
    UUID id = UUID.randomUUID();
    FrontendLinks links = new FrontendLinks("http://localhost:5173/", reset("https://outro/reset"));
    assertThat(links.complaint(id)).isEqualTo("http://localhost:5173/reclamacoes/" + id);
  }
}
