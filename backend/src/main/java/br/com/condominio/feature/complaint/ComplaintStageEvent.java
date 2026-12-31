package br.com.condominio.feature.complaint;

import java.time.Instant;
import java.util.UUID;

/**
 * Recorte do histórico usado nas datas do andamento: só o que aconteceu e quando. Quem agiu nem sai
 * do banco, para não haver como vazar para outros moradores ou para a síndica.
 */
public record ComplaintStageEvent(
    UUID complaintId, ComplaintEventKind kind, String toValue, Instant createdAt) {}
