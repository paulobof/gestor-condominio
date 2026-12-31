package br.com.condominio.feature.whatsapp;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WhatsAppOutboxRepository extends JpaRepository<WhatsAppOutboxEntry, UUID> {

  /**
   * Entradas em PENDING ou FAILED ainda dentro do orçamento de tentativas (max_attempts), criadas e
   * tentadas pela última vez antes de {@code idleSince}: as mais novas podem estar no meio do envio
   * imediato (listener) ou de outra instância. Usado pelo WhatsAppRetryScheduler.
   */
  @Query(
      "SELECT e FROM WhatsAppOutboxEntry e "
          + "WHERE e.status IN ("
          + "  br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry$Status.PENDING, "
          + "  br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry$Status.FAILED) "
          + "  AND e.attempts < :maxAttempts "
          + "  AND e.createdAt < :idleSince "
          + "  AND (e.lastAttemptAt IS NULL OR e.lastAttemptAt < :idleSince) "
          + "ORDER BY e.createdAt ASC")
  List<WhatsAppOutboxEntry> findRetryable(
      @Param("maxAttempts") int maxAttempts,
      @Param("idleSince") Instant idleSince,
      Pageable pageable);

  /**
   * Reserva a linha para reenvio num único UPDATE: com dois backends no ar (deploy), só um recebe
   * 1. A reserva é o próprio {@code last_attempt_at}, então expira sozinha se o processo morrer.
   */
  @Modifying(flushAutomatically = true, clearAutomatically = true)
  @Query(
      "UPDATE WhatsAppOutboxEntry e SET e.lastAttemptAt = :now "
          + "WHERE e.id = :id AND e.deletedAt IS NULL "
          + "  AND e.status <> br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry$Status.SENT "
          + "  AND (e.lastAttemptAt IS NULL OR e.lastAttemptAt < :idleSince)")
  int claim(@Param("id") UUID id, @Param("now") Instant now, @Param("idleSince") Instant idleSince);

  /** Soft-delete em massa de entradas SENT mais antigas que cutoff (retenção 90 dias). */
  @Modifying
  @Query(
      "UPDATE WhatsAppOutboxEntry e SET e.deletedAt = :now "
          + "WHERE e.deletedAt IS NULL AND e.createdAt < :cutoff")
  int softDeleteOlderThan(@Param("cutoff") Instant cutoff, @Param("now") Instant now);
}
