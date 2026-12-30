package br.com.condominio.feature.passkey.dto;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record FinishPasskeyRegistrationRequest(
    @NotBlank String requestId, @NotNull JsonNode credential, @Size(max = 60) String deviceName) {}
