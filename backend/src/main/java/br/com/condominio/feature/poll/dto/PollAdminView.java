package br.com.condominio.feature.poll.dto;

import br.com.condominio.feature.poll.PollStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Enquete para a gestão: vê os mesmos totais que o morador, e só depois de encerrada. */
public record PollAdminView(
    UUID id,
    String title,
    String description,
    PollStatus status,
    Instant createdAt,
    Instant closesAt,
    Instant openedAt,
    Instant closedAt,
    List<PollOptionView> options,
    long participatingUnits) {}
