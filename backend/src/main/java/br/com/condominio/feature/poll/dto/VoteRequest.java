package br.com.condominio.feature.poll.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/**
 * Voto da unidade.
 *
 * @param replace a pessoa sabe que a unidade já votou e quer trocar. Sem isso, um voto que chega
 *     depois de outro da mesma unidade é recusado em vez de sobrescrever em silêncio.
 */
public record VoteRequest(@NotNull UUID optionId, boolean replace) {

  /** Sem a escolha, para que ela não vá parar em log. */
  @Override
  public String toString() {
    return "VoteRequest[replace=" + replace + "]";
  }
}
