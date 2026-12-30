package br.com.condominio.feature.passkey.dto;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * @param requestId identifica o desafio guardado no servidor; volta na conclusão
 * @param publicKey opções para {@code navigator.credentials}, no formato JSON do WebAuthn
 */
public record PasskeyOptionsResponse(String requestId, JsonNode publicKey) {}
