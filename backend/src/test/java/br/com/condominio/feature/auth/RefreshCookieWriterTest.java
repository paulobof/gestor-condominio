package br.com.condominio.feature.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

class RefreshCookieWriterTest {

  private final RefreshCookieWriter writer = new RefreshCookieWriter("exemplo.com.br", true);

  private String header(MockHttpServletResponse r) {
    return r.getHeader("Set-Cookie");
  }

  @Test
  void escreveComDominioSecureEHttpOnly() {
    MockHttpServletResponse r = new MockHttpServletResponse();
    writer.write(r, "tok", Duration.ofDays(1));
    assertThat(header(r))
        .contains("refresh_token=tok", "Domain=exemplo.com.br", "Secure", "HttpOnly")
        .contains("SameSite=Strict", "Path=/api/auth", "Max-Age=86400");
  }

  /** Sem o mesmo Domain o navegador trata como outro cookie e o persistente sobreviveria. */
  @Test
  void limpaUsandoOMesmoDominio() {
    MockHttpServletResponse r = new MockHttpServletResponse();
    writer.clear(r);
    assertThat(header(r)).contains("Domain=exemplo.com.br", "Max-Age=0", "Path=/api/auth");
  }
}
