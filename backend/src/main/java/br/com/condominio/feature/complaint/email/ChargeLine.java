package br.com.condominio.feature.complaint.email;

import java.time.LocalDate;

/** Um item da cobrança por e-mail, já com nomes resolvidos. Sem dados do autor por construção. */
public record ChargeLine(
    long code,
    String typeName,
    String subtypeName,
    String locationName,
    String locationDetail,
    String description,
    LocalDate forwardedOn,
    LocalDate dueDate) {}
