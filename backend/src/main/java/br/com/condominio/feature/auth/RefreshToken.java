package br.com.condominio.feature.auth;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.DynamicInsert;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;

@Entity
@Table(name = "refresh_token")
@DynamicInsert
@Getter
@Setter(AccessLevel.PROTECTED)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id", callSuper = false)
@ToString(of = {"id"})
@SQLDelete(sql = "UPDATE refresh_token SET deleted_at = now() WHERE id = ? AND version = ?")
@SQLRestriction("deleted_at IS NULL")
public class RefreshToken {

  @Id @GeneratedValue private UUID id;
  @Version private Long version;

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "token_hash", nullable = false)
  private String tokenHash;

  @Column(name = "token_family", nullable = false)
  private UUID tokenFamily;

  @Column(name = "expires_at", nullable = false)
  private Instant expiresAt;

  /**
   * Escolha "Permanecer conectado". {@code null} = sessão aberta antes do recurso existir, que
   * segue com a validade antiga.
   */
  @Column(name = "remember_me", updatable = false)
  private Boolean rememberMe;

  /**
   * Início da sessão, igual em todas as rotações: base do teto absoluto. {@code null} só em sessão
   * aberta antes de o teto existir.
   */
  @Column(name = "session_started_at", updatable = false)
  private Instant sessionStartedAt;

  @Column(name = "revoked", nullable = false)
  private boolean revoked;

  @Column(name = "revoked_at")
  private Instant revokedAt;

  @Column(name = "revoked_reason", length = 80)
  private String revokedReason;

  @Column(name = "created_at", updatable = false, insertable = false)
  private Instant createdAt;

  @Column(name = "updated_at", insertable = false)
  private Instant updatedAt;

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }

  @Column(name = "deleted_at")
  private Instant deletedAt;

  public static RefreshToken create(
      UUID userId,
      String tokenHash,
      UUID family,
      Instant expiresAt,
      Boolean rememberMe,
      Instant sessionStartedAt) {
    RefreshToken t = new RefreshToken();
    t.userId = userId;
    t.tokenHash = tokenHash;
    t.tokenFamily = family;
    t.expiresAt = expiresAt;
    t.rememberMe = rememberMe;
    t.sessionStartedAt = sessionStartedAt;
    t.revoked = false;
    return t;
  }

  public void revoke(String reason) {
    this.revoked = true;
    this.revokedAt = Instant.now();
    this.revokedReason = reason;
  }
}
