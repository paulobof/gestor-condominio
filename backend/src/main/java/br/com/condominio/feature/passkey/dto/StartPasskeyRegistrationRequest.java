package br.com.condominio.feature.passkey.dto;

import jakarta.validation.constraints.NotBlank;

public record StartPasskeyRegistrationRequest(@NotBlank String currentPassword) {}
