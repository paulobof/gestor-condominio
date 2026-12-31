package br.com.condominio.persistence;

import org.testcontainers.DockerClientFactory;

/** Decide se os testes com Postgres real rodam ou são pulados. */
public final class PostgresAvailability {

  public static final String ENABLED = "br.com.condominio.persistence.PostgresAvailability#enabled";

  private PostgresAvailability() {}

  /**
   * No CI ({@code CI=true}) rodam sempre: sem Docker, o container não sobe e o teste falha, em vez
   * de ser pulado com o job verde. Na máquina de quem desenvolve, sem Docker, são pulados.
   */
  static boolean enabled() {
    return "true".equals(System.getenv("CI")) || DockerClientFactory.instance().isDockerAvailable();
  }
}
