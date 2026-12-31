package br.com.condominio.feature.poll;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

/** Opção de uma enquete. Só muda enquanto a enquete é rascunho (regra em {@link Poll}). */
@Entity
@Table(name = "poll_option")
@Getter
@Setter(AccessLevel.PROTECTED)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id", callSuper = false)
@ToString(onlyExplicitlyIncluded = true)
@SQLDelete(sql = "UPDATE poll_option SET deleted_at = now() WHERE id = ?")
@SQLRestriction("deleted_at IS NULL")
public class PollOption {

  public static final int LABEL_MAX = 120;

  @Id @GeneratedValue @ToString.Include private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "poll_id", nullable = false, updatable = false)
  private Poll poll;

  @Column(nullable = false, updatable = false)
  private int position;

  @Column(nullable = false, length = LABEL_MAX)
  private String label;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  PollOption(Poll poll, int position, String label) {
    this.poll = poll;
    this.position = position;
    this.label = label;
  }

  void rename(String label) {
    this.label = label;
  }

  void remove(Instant now) {
    this.deletedAt = now;
  }

  boolean isRemoved() {
    return deletedAt != null;
  }
}
