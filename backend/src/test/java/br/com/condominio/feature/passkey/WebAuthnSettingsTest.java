package br.com.condominio.feature.passkey;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class WebAuthnSettingsTest {

  @Test
  void prod_dominioDoCookieCobreAppERaiz() {
    WebAuthnSettings s =
        WebAuthnSettings.resolve(
                "",
                "helbortrilogyhome.com.br",
                "https://app.helbortrilogyhome.com.br",
                "",
                "https://app.helbortrilogyhome.com.br, https://helbortrilogyhome.com.br/")
            .orElseThrow();

    assertThat(s.rpId()).isEqualTo("helbortrilogyhome.com.br");
    assertThat(s.origins())
        .containsExactly(
            "https://app.helbortrilogyhome.com.br", "https://helbortrilogyhome.com.br");
  }

  @Test
  void hml_semDominioDeCookie_usaOHostDoFrontend() {
    String url = "https://hml.app.helbor.paulobof.com.br";
    WebAuthnSettings s = WebAuthnSettings.resolve("", "", url, "", url).orElseThrow();

    assertThat(s.rpId()).isEqualTo("hml.app.helbor.paulobof.com.br");
    assertThat(s.origins()).containsExactly(url);
  }

  @Test
  void dev_localhost() {
    WebAuthnSettings s =
        WebAuthnSettings.resolve("", "", "http://localhost:5173", "", "http://localhost:5173")
            .orElseThrow();
    assertThat(s.rpId()).isEqualTo("localhost");
    assertThat(s.origins()).containsExactly("http://localhost:5173");
  }

  @Test
  void valoresExplicitosVencem() {
    WebAuthnSettings s =
        WebAuthnSettings.resolve(
                "exemplo.com",
                "outro.com",
                "https://app.outro.com",
                "https://x.exemplo.com",
                "https://app.outro.com")
            .orElseThrow();
    assertThat(s.rpId()).isEqualTo("exemplo.com");
    assertThat(s.origins()).containsExactly("https://x.exemplo.com");
  }

  @Test
  void descartaOrigemDeForaOuSemHttps() {
    WebAuthnSettings s =
        WebAuthnSettings.resolve(
                "exemplo.com",
                "",
                "https://exemplo.com",
                "",
                "https://exemplo.com,http://exemplo.com,https://falsoexemplo.com,*,lixo:::")
            .orElseThrow();
    assertThat(s.origins()).containsExactly("https://exemplo.com");
  }

  @Test
  void configAusenteOuInutilizavel_desligaSemErro() {
    assertThat(WebAuthnSettings.resolve(null, null, null, null, null)).isEmpty();
    assertThat(WebAuthnSettings.resolve("", "", "nao e url", "", "x")).isEmpty();
    assertThat(WebAuthnSettings.resolve("", "", "http://192.168.0.5", "", "http://192.168.0.5"))
        .isEmpty();
    assertThat(WebAuthnSettings.resolve("", "", "https://a.com", "", "https://b.com")).isEmpty();
  }
}
