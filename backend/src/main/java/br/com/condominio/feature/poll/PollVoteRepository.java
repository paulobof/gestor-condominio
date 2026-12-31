package br.com.condominio.feature.poll;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Acesso aos votos. Estende {@link Repository} (e não {@code JpaRepository}) para que não exista
 * {@code findAll}/{@code findById}: as únicas leituras possíveis são contagens, participação e a
 * própria escolha de quem votou.
 */
public interface PollVoteRepository extends Repository<PollVote, UUID> {

  /** Primeiro voto da unidade. Devolve 0 se ela já votou (inclusive num voto simultâneo). */
  @Modifying
  @Query(
      value =
          """
          INSERT INTO poll_vote (poll_id, unit_id, option_id, voter_user_id)
          VALUES (:pollId, :unitId, :optionId, :userId)
          ON CONFLICT (poll_id, unit_id) DO NOTHING
          """,
      nativeQuery = true)
  int insertIfAbsent(
      @Param("pollId") UUID pollId,
      @Param("unitId") UUID unitId,
      @Param("optionId") UUID optionId,
      @Param("userId") UUID userId);

  /** Troca o voto da unidade na própria linha: a escolha anterior deixa de existir. */
  @Modifying
  @Query(
      value =
          """
          UPDATE poll_vote SET option_id = :optionId, voter_user_id = :userId
           WHERE poll_id = :pollId AND unit_id = :unitId
          """,
      nativeQuery = true)
  int replace(
      @Param("pollId") UUID pollId,
      @Param("unitId") UUID unitId,
      @Param("optionId") UUID optionId,
      @Param("userId") UUID userId);

  /** Totais por opção. A própria consulta só responde por enquete encerrada. */
  @Query(
      """
      select v.optionId as optionId, count(v) as votes
        from PollVote v, Poll p
       where p.id = v.pollId
         and p.id = :pollId
         and p.status = br.com.condominio.feature.poll.PollStatus.CLOSED
       group by v.optionId
      """)
  List<OptionTally> tallyOfClosed(@Param("pollId") UUID pollId);

  /** Quantas unidades votaram em cada enquete, sem dizer quais. */
  @Query(
      """
      select v.pollId as pollId, count(v) as units
        from PollVote v where v.pollId in :pollIds group by v.pollId
      """)
  List<Turnout> turnout(@Param("pollIds") Collection<UUID> pollIds);

  /** Em quais enquetes a unidade já votou e por meio de quem. Não traz a escolha. */
  @Query(
      """
      select v.pollId as pollId, v.voterUserId as voterUserId
        from PollVote v where v.unitId = :unitId and v.pollId in :pollIds
      """)
  List<UnitParticipation> participation(
      @Param("unitId") UUID unitId, @Param("pollIds") Collection<UUID> pollIds);

  /** Escolha feita pela própria pessoa; vazio se quem votou pela unidade foi outra. */
  @Query(
      """
      select v.optionId from PollVote v
       where v.pollId = :pollId and v.unitId = :unitId and v.voterUserId = :userId
      """)
  Optional<UUID> ownChoice(
      @Param("pollId") UUID pollId, @Param("unitId") UUID unitId, @Param("userId") UUID userId);

  interface OptionTally {
    UUID getOptionId();

    long getVotes();
  }

  interface Turnout {
    UUID getPollId();

    long getUnits();
  }

  interface UnitParticipation {
    UUID getPollId();

    UUID getVoterUserId();
  }
}
