package br.com.condominio.feature.passkey.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * @param rememberMe "Permanecer conectado"; ausente vale {@code false}
 */
public record PasskeyLoginRequest(
    @NotBlank String requestId, @NotNull JsonNode credential, boolean rememberMe) {}
