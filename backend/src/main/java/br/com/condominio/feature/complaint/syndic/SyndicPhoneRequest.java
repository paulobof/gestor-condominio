package br.com.condominio.feature.complaint.syndic;

import jakarta.validation.constraints.Size;

/** Vazio ou nulo limpa o número. */
public record SyndicPhoneRequest(@Size(max = 30) String phone) {}
