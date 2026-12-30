package br.com.condominio.shared.security;

import java.time.Duration;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Getter
@Setter
@ConfigurationProperties(prefix = "app.security.jwt")
public class JwtProperties {
  private String issuer;
  private String audience;
  private Duration accessTtl = Duration.ofMinutes(15);

  /** Sessões abertas antes de existir "Permanecer conectado". */
  private Duration refreshTtl = Duration.ofDays(7);

  /** Sem "Permanecer conectado". */
  private Duration sessionRefreshTtl = Duration.ofHours(12);

  /** Com "Permanecer conectado". */
  private Duration rememberRefreshTtl = Duration.ofDays(30);

  /** Teto absoluto: por mais que renove, a sessão acaba e pede login de novo. */
  private Duration sessionMaxLifetime = Duration.ofDays(90);

  /** Renovar com token trocado há menos que isto é outra aba, não reuso. */
  private Duration refreshRotationGrace = Duration.ofSeconds(10);

  private String activeKid;
  private List<String> keys = List.of();
}
