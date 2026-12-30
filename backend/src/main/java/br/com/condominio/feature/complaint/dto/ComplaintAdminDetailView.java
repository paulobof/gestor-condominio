package br.com.condominio.feature.complaint.dto;

import java.util.List;

/** {@code authorName}/{@code unitCode} só vêm para quem tem COMPLAINT_AUTHOR_VIEW (senão nulos). */
public record ComplaintAdminDetailView(
    ComplaintView complaint, String authorName, String unitCode, List<ComplaintEventView> events) {}
