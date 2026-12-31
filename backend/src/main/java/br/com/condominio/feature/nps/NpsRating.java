package br.com.condominio.feature.nps;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

/**
 * Avaliação de uma área por uma unidade. Avaliar de novo não apaga a anterior: ela é substituída
 * ({@code supersededAt}) e fica no histórico. Autor, unidade e nota são sigilosos: nunca vão para
 * log, evento ou resposta da API (a única exceção é a própria avaliação, para quem a escreveu).
 */
@Entity
@Table(name = "nps_rating")
@Getter
@Setter(AccessLevel.PROTECTED)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id", callSuper = false)
@ToString(onlyExplicitlyIncluded = true)
@SQLDelete(sql = "UPDATE nps_rating SET deleted_at = now() WHERE id = ? AND version = ?")
@SQLRestriction("deleted_at IS NULL")
public class NpsRating {

  static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");
  static final int LOCK_MONTHS = 3;

  @Id @GeneratedValue private UUID id;

  @Version private Long version;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20, updatable = false)
  private NpsArea area;

  @Column(name = "unit_id", nullable = false, updatable = false)
  private UUID unitId;

  /** Só para a pessoa rever a própria avaliação; apagado quando a conta é anonimizada. */
  @Column(name = "author_user_id")
  private UUID authorUserId;

  @Column(nullable = false, updatable = false)
  private short score;

  @Column(length = 500, updatable = false)
  private String comment;

  @Column(name = "submitted_at", nullable = false, updatable = false)
  private Instant submittedAt;

  @Column(name = "superseded_at")
  private Instant supersededAt;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  public static NpsRating submit(
      NpsArea area, UUID unitId, UUID authorUserId, int score, String comment, Instant now) {
    if (score < 0 || score > 10) {
      throw new IllegalArgumentException("score must be between 0 and 10");
    }
    NpsRating r = new NpsRating();
    r.area = area;
    r.unitId = unitId;
    r.authorUserId = authorUserId;
    r.score = (short) score;
    r.comment = clean(comment);
    r.submittedAt = now;
    return r;
  }

  /** Primeiro dia em que a unidade pode avaliar a área de novo: 3 meses de calendário. */
  public LocalDate availableFrom() {
    return submittedAt.atZone(ZONE).toLocalDate().plusMonths(LOCK_MONTHS);
  }

  public boolean isLockedAt(Instant now) {
    return now.atZone(ZONE).toLocalDate().isBefore(availableFrom());
  }

  public boolean isWrittenBy(UUID userId) {
    return userId.equals(authorUserId);
  }

  /** Dá lugar a uma avaliação mais nova da mesma unidade. */
  public void supersede(Instant now) {
    if (isLockedAt(now)) {
      throw new IllegalStateException("rating is still locked");
    }
    this.supersededAt = now;
  }

  // O Postgres recusa o caractere nulo em texto; sem isto a gravação falharia com erro 500.
  private static String clean(String comment) {
    if (comment == null) {
      return null;
    }
    String text = comment.replace("\u0000", "").strip();
    return text.isEmpty() ? null : text;
  }
}
