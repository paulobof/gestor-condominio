package br.com.condominio.feature.poll.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;

/**
 * Opção da enquete. {@code votes} e {@code percent} só existem na resposta de enquete encerrada.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PollOptionView(UUID id, String label, Long votes, Double percent) {}
