package br.com.condominio.feature.poll.dto;

import br.com.condominio.feature.poll.PollStatus;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Enquete para o morador.
 *
 * @param participatingUnits unidades que votaram; só depois de encerrada
 * @param myOptionId escolha de quem está logado, e só se o voto da unidade foi feito por ele
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PollView(
    UUID id,
    String title,
    String description,
    PollStatus status,
    Instant closesAt,
    Instant closedAt,
    List<PollOptionView> options,
    Long participatingUnits,
    ParticipationView participation,
    UUID myOptionId) {}
