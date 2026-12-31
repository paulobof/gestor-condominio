package br.com.condominio.feature.poll.dto;

import br.com.condominio.feature.poll.Poll;
import br.com.condominio.feature.poll.PollOption;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** Rascunho da enquete (criar ou editar). */
public record PollRequest(
    @NotBlank @Size(max = Poll.TITLE_MAX) String title,
    @Size(max = Poll.DESCRIPTION_MAX) String description,
    @NotNull @Size(min = Poll.MIN_OPTIONS, max = Poll.MAX_OPTIONS)
        List<@NotBlank @Size(max = PollOption.LABEL_MAX) String> options,
    @NotNull Instant closesAt) {}
