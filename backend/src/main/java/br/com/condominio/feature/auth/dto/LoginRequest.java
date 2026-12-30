package br.com.condominio.feature.auth.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * @param rememberMe "Permanecer conectado"; ausente vale {@code false}
 */
public record LoginRequest(@NotBlank String email, @NotBlank String password, boolean rememberMe) {}
