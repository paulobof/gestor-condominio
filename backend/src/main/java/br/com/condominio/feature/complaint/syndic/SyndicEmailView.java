package br.com.condominio.feature.complaint.syndic;

import java.util.List;

/** Destino do e-mail à síndica: {@code to} nulo = não configurado; {@code cc} = conselho. */
public record SyndicEmailView(String to, List<String> cc) {}
