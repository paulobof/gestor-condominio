package br.com.condominio.feature.complaint.catalog.dto;

import jakarta.validation.constraints.NotNull;

public record ShowOnBoardRequest(@NotNull Boolean showOnBoard) {}
