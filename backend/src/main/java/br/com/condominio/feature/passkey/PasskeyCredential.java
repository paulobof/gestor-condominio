package br.com.condominio.feature.passkey;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.annotations.UpdateTimestamp;

/** Aparelho cadastrado para entrar com biometria. Guarda só a chave pública. */
@Entity
@Table(name = "passkey_credential")
@SQLDelete(sql = "UPDATE passkey_credential SET deleted_at = now() WHERE id = ? AND version = ?")
@SQLRestriction("deleted_at IS NULL")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id")
@ToString(onlyExplicitlyIncluded = true)
public class PasskeyCredential {

  static final int DEVICE_NAME_MAX = 60;
  private static final String DEFAULT_DEVICE_NAME = "Aparelho";

  @Id @GeneratedValue @ToString.Include private UUID id;

  @Version private Long version;

  @Column(name = "user_id", nullable = false, updatable = false)
  private UUID userId;

  /** Base64url. */
  @Column(name = "credential_id", nullable = false, updatable = false, length = 1400)
  private String credentialId;

  @Column(name = "public_key_cose", nullable = false, updatable = false)
  private byte[] publicKeyCose;

  @Column(name = "signature_count", nullable = false)
  private long signatureCount;

  @Column(name = "backup_eligible", nullable = false, updatable = false)
  private boolean backupEligible;

  @Column(name = "backed_up", nullable = false)
  private boolean backedUp;

  @Column(name = "device_name", nullable = false, length = DEVICE_NAME_MAX)
  private String deviceName;

  @Column(name = "last_used_at")
  private Instant lastUsedAt;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  public static PasskeyCredential register(
      UUID userId,
      String credentialId,
      byte[] publicKeyCose,
      long signatureCount,
      boolean backupEligible,
      boolean backedUp,
      String deviceName) {
    PasskeyCredential c = new PasskeyCredential();
    c.userId = userId;
    c.credentialId = credentialId;
    c.publicKeyCose = publicKeyCose;
    c.signatureCount = signatureCount;
    c.backupEligible = backupEligible;
    c.backedUp = backedUp;
    c.deviceName = normalizeName(deviceName);
    return c;
  }

  /** Entrada bem-sucedida com este aparelho. */
  public void recordUse(long newSignatureCount, boolean backedUp, Instant now) {
    this.signatureCount = newSignatureCount;
    this.backedUp = backedUp;
    this.lastUsedAt = now;
  }

  private static String normalizeName(String name) {
    String trimmed = name == null ? "" : name.strip();
    if (trimmed.isEmpty()) return DEFAULT_DEVICE_NAME;
    return trimmed.length() > DEVICE_NAME_MAX ? trimmed.substring(0, DEVICE_NAME_MAX) : trimmed;
  }
}
