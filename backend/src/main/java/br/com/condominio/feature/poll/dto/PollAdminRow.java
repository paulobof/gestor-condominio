package br.com.condominio.feature.poll.dto;

import br.com.condominio.feature.poll.PollStatus;
import java.time.Instant;
import java.util.UUID;

/** Linha da lista de gestão: só quantas unidades votaram, nunca totais por opção. */
public record PollAdminRow(
    UUID id,
    String title,
    PollStatus status,
    Instant createdAt,
    Instant closesAt,
    Instant closedAt,
    long participatingUnits) {}
