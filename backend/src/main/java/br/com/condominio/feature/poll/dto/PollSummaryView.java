package br.com.condominio.feature.poll.dto;

import br.com.condominio.feature.poll.PollStatus;
import java.time.Instant;
import java.util.UUID;

/** Linha da lista do morador. */
public record PollSummaryView(
    UUID id,
    String title,
    String description,
    PollStatus status,
    Instant closesAt,
    Instant closedAt,
    ParticipationView participation) {}
