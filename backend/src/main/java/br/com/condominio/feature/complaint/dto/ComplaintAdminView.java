package br.com.condominio.feature.complaint.dto;

/** {@code authorName}/{@code unitCode} só vêm para quem tem COMPLAINT_AUTHOR_VIEW (senão nulos). */
public record ComplaintAdminView(ComplaintView complaint, String authorName, String unitCode) {}
