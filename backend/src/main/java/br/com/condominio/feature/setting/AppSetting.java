package br.com.condominio.feature.setting;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.annotations.UpdateTimestamp;

/**
 * Configuração simples editável pela gestão (chave/valor), para o que não deve depender de env —
 * ex.: o WhatsApp da síndica. Também guarda marcas de controle de jobs (ex.: último dia em que um
 * alerta diário rodou).
 */
@Entity
@Table(name = "app_setting")
@SQLDelete(sql = "UPDATE app_setting SET deleted_at = now() WHERE id = ? AND version = ?")
@SQLRestriction("deleted_at IS NULL")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id")
@ToString(onlyExplicitlyIncluded = true)
public class AppSetting {

  @Id @GeneratedValue @ToString.Include private UUID id;

  @Version private long version;

  @Column(name = "key", nullable = false, length = 80, updatable = false)
  @ToString.Include
  private String key;

  @Column(length = 500)
  private String value;

  @Column(name = "updated_by_user_id")
  private UUID updatedByUserId;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  public static AppSetting of(String key, String value, UUID actor) {
    AppSetting s = new AppSetting();
    s.key = key;
    s.value = value;
    s.updatedByUserId = actor;
    return s;
  }

  public void change(String newValue, UUID actor) {
    this.value = newValue;
    this.updatedByUserId = actor;
  }
}
