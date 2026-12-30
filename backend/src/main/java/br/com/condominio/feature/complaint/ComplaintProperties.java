package br.com.condominio.feature.complaint;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Configuração de reclamações (prefixo {@code app.complaints}). */
@Getter
@Setter
@ConfigurationProperties(prefix = "app.complaints")
public class ComplaintProperties {

  /** Máximo de reclamações que um usuário abre em 24 horas (canceladas contam). */
  private int maxPerDay = 10;
}
