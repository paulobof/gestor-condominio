package br.com.condominio.feature.nps;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NpsRatingRepository extends JpaRepository<NpsRating, UUID> {

  /** Primeira metade da chave do lock consultivo: identifica esta feature no banco. */
  int LOCK_NAMESPACE = 5801;

  /**
   * Enfileira os envios de uma mesma área até o fim da transação. Garante que dois moradores da
   * unidade não passem juntos pela trava e que a ordem de envio nunca mude depois de divulgada.
   */
  @Query(
      value = "SELECT 1 FROM pg_advisory_xact_lock(" + LOCK_NAMESPACE + ", :area)",
      nativeQuery = true)
  Integer lockArea(@Param("area") int area);

  Optional<NpsRating> findByUnitIdAndAreaAndSupersededAtIsNull(UUID unitId, NpsArea area);

  List<NpsRating> findByUnitIdAndSupersededAtIsNull(UUID unitId);

  List<NpsRating> findAllByOrderBySubmittedAtAscIdAsc();

  /** A avaliação continua valendo pela unidade, mas deixa de apontar para a pessoa. */
  @Modifying(flushAutomatically = true, clearAutomatically = false)
  @Query("UPDATE NpsRating r SET r.authorUserId = null WHERE r.authorUserId = :userId")
  void forgetAuthor(@Param("userId") UUID userId);
}
