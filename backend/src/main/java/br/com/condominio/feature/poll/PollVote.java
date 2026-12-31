package br.com.condominio.feature.poll;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/**
 * Voto secreto da unidade. De propósito não tem getters nem {@code toString}: a entidade só existe
 * para as consultas de {@link PollVoteRepository}, que devolvem contagens ou a participação, nunca
 * a escolha de outra pessoa. Gravado por SQL atômico; nunca apagado.
 */
@Entity
@Table(name = "poll_vote")
@Immutable
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PollVote {

  @Id private UUID id;

  @Column(name = "poll_id", nullable = false)
  private UUID pollId;

  @Column(name = "unit_id", nullable = false)
  private UUID unitId;

  @Column(name = "option_id", nullable = false)
  private UUID optionId;

  @Column(name = "voter_user_id", nullable = false)
  private UUID voterUserId;
}
