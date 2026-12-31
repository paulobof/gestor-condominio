package br.com.condominio.feature.passkey;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PasskeyCredentialRepository extends JpaRepository<PasskeyCredential, UUID> {

  List<PasskeyCredential> findByUserIdOrderByCreatedAtDesc(UUID userId);

  Optional<PasskeyCredential> findByIdAndUserId(UUID id, UUID userId);

  Optional<PasskeyCredential> findByCredentialId(String credentialId);

  boolean existsByCredentialId(String credentialId);

  long countByUserId(UUID userId);

  /** Soft delete de todos os aparelhos do usuário (reset de senha, exclusão da conta). */
  @Modifying
  @Query(
      value =
          "UPDATE passkey_credential SET deleted_at = now() "
              + "WHERE user_id = :userId AND deleted_at IS NULL",
      nativeQuery = true)
  int softDeleteAllByUserId(@Param("userId") UUID userId);

  /**
   * Anonimização (LGPD): além do soft delete, apaga o nome do aparelho — inclusive dos já removidos
   * —, que é texto livre e costuma ter o nome da pessoa.
   */
  @Modifying
  @Query(
      value =
          "UPDATE passkey_credential SET device_name = 'Removido', "
              + "deleted_at = COALESCE(deleted_at, now()) WHERE user_id = :userId",
      nativeQuery = true)
  int anonymizeAllByUserId(@Param("userId") UUID userId);
}
