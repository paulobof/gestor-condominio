package br.com.condominio.feature.passkey;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Tudo opcional: em branco, o RP ID e as origens saem da configuração que cada ambiente já tem (ver
 * {@link WebAuthnSettings}).
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "app.webauthn")
public class WebAuthnProperties {
  private String rpId = "";
  private String rpName = "HELBOR TRILOGY HOME";

  /** Origens permitidas separadas por vírgula; em branco, usa as do CORS. */
  private String allowedOrigins = "";

  private Duration challengeTtl = Duration.ofMinutes(5);
}
