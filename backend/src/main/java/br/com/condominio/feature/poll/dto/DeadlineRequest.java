package br.com.condominio.feature.poll.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;

public record DeadlineRequest(@NotNull Instant closesAt) {}
