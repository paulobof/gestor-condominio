package br.com.condominio.feature.poll;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PollRepository extends JpaRepository<Poll, UUID> {

  /** Trava compartilhada: vários votam ao mesmo tempo, mas ninguém encerra no meio de um voto. */
  @Lock(LockModeType.PESSIMISTIC_READ)
  @Query("select p from Poll p where p.id = :id")
  Optional<Poll> findForVoting(@Param("id") UUID id);

  /** Trava exclusiva: espera os votos em curso e barra os seguintes até terminar. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from Poll p where p.id = :id")
  Optional<Poll> findForManagement(@Param("id") UUID id);

  /**
   * Grava como encerradas as que venceram. O UPDATE espera os votos em curso de cada uma; por isso
   * roda antes de ler resultado, que assim já nasce definitivo.
   */
  @Modifying(flushAutomatically = true, clearAutomatically = true)
  @Query(
      """
      update Poll p
         set p.status = br.com.condominio.feature.poll.PollStatus.CLOSED,
             p.closedAt = p.closesAt,
             p.updatedAt = :now,
             p.version = p.version + 1
       where p.status = br.com.condominio.feature.poll.PollStatus.OPEN
         and p.closesAt <= :now
         and p.deletedAt is null
      """)
  int closeExpired(@Param("now") Instant now);

  /** Lista do morador: abertas (a que vence antes primeiro), depois encerradas recentes. */
  @Query(
      value =
          """
          select p from Poll p
           where p.status <> br.com.condominio.feature.poll.PollStatus.DRAFT
           order by case when p.status = br.com.condominio.feature.poll.PollStatus.OPEN
                         then 0 else 1 end,
                    case when p.status = br.com.condominio.feature.poll.PollStatus.OPEN
                         then p.closesAt end asc,
                    p.closedAt desc, p.id
          """,
      countQuery =
          """
          select count(p) from Poll p
           where p.status <> br.com.condominio.feature.poll.PollStatus.DRAFT
          """)
  Page<Poll> findPublished(Pageable pageable);

  Page<Poll> findAllByOrderByCreatedAtDescIdAsc(Pageable pageable);
}
