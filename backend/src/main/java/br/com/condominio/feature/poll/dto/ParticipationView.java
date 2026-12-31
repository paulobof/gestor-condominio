package br.com.condominio.feature.poll.dto;

/**
 * Situação de quem está logado: se pode votar, se a unidade já votou e se foi por ele. Nunca diz a
 * escolha.
 */
public record ParticipationView(boolean canVote, boolean unitVoted, boolean votedByMe) {}
