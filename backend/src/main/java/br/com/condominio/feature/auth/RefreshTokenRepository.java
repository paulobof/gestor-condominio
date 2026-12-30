package br.com.condominio.feature.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

  Optional<RefreshToken> findByTokenHash(String tokenHash);

  /**
   * O token foi trocado há no máximo {@code seconds} segundos? Consulta o banco (e o relógio dele)
   * porque, numa renovação simultânea, a entidade já carregada ainda parece ativa.
   */
  @Query(
      value =
          "SELECT count(*) > 0 FROM refresh_token WHERE id = :id AND revoked_reason = 'rotation' "
              + "AND revoked_at >= clock_timestamp() - make_interval(secs => :seconds)",
      nativeQuery = true)
  boolean wasRotatedWithin(@Param("id") UUID id, @Param("seconds") double seconds);

  @Modifying
  @Query(
      value =
          "UPDATE refresh_token SET revoked = true, revoked_at = now(), revoked_reason = :reason "
              + "WHERE id = :id AND revoked = false",
      nativeQuery = true)
  int revokeIfActive(@Param("id") UUID id, @Param("reason") String reason);

  @Modifying
  @Query(
      value =
          "UPDATE refresh_token SET revoked = true, revoked_at = now(), revoked_reason = :reason "
              + "WHERE token_family = :family AND revoked = false",
      nativeQuery = true)
  int revokeFamily(@Param("family") UUID family, @Param("reason") String reason);

  /** Revoga todos os refresh tokens ativos do usuário (logout, reset de senha, remoção). */
  @Modifying
  @Query(
      value =
          "UPDATE refresh_token SET revoked = true, revoked_at = now(), revoked_reason = :reason "
              + "WHERE user_id = :userId AND revoked = false",
      nativeQuery = true)
  int revokeAllByUserId(@Param("userId") UUID userId, @Param("reason") String reason);

  /** Revoga as demais sessões do usuário, mantendo a família informada (a sessão em uso). */
  @Modifying
  @Query(
      value =
          "UPDATE refresh_token SET revoked = true, revoked_at = now(), revoked_reason = :reason "
              + "WHERE user_id = :userId AND token_family <> :keepFamily AND revoked = false",
      nativeQuery = true)
  int revokeOthersByUserId(
      @Param("userId") UUID userId,
      @Param("keepFamily") UUID keepFamily,
      @Param("reason") String reason);
}
