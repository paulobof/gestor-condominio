package br.com.condominio.feature.complaint.syndic;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * {@code to} vazio e {@code cc} vazia limpam a configuração. Regras no {@link SyndicEmailService}.
 */
public record SyndicEmailRequest(
    @Size(max = 254) String to, @Size(max = 50) List<@NotNull @Size(max = 254) String> cc) {}
