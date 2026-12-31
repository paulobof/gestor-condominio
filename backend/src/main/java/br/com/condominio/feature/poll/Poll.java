package br.com.condominio.feature.poll;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;
import org.hibernate.annotations.UpdateTimestamp;

/**
 * Enquete de escolha única. Rascunho é editável; aberta, pergunta e opções não mudam (só dá para
 * prorrogar ou encerrar); encerrada é definitiva, porque o resultado já é público.
 */
@Entity
@Table(name = "poll")
@Getter
@Setter(AccessLevel.PROTECTED)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@EqualsAndHashCode(of = "id", callSuper = false)
@ToString(onlyExplicitlyIncluded = true)
@SQLDelete(sql = "UPDATE poll SET deleted_at = now() WHERE id = ? AND version = ?")
@SQLRestriction("deleted_at IS NULL")
public class Poll {

  public static final int TITLE_MAX = 140;
  public static final int DESCRIPTION_MAX = 2000;
  public static final int MIN_OPTIONS = 2;
  public static final int MAX_OPTIONS = 10;

  @Id @GeneratedValue @ToString.Include private UUID id;

  @Version private Long version;

  @Column(nullable = false, length = TITLE_MAX)
  private String title;

  @Column(length = DESCRIPTION_MAX)
  private String description;

  @ToString.Include
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 10)
  private PollStatus status;

  @Column(name = "closes_at", nullable = false)
  private Instant closesAt;

  @Column(name = "opened_at")
  private Instant openedAt;

  @Column(name = "closed_at")
  private Instant closedAt;

  @Column(name = "created_by_user_id", nullable = false, updatable = false)
  private UUID createdByUserId;

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "deleted_at")
  private Instant deletedAt;

  @OneToMany(mappedBy = "poll", cascade = CascadeType.PERSIST)
  @OrderBy("position")
  private List<PollOption> options = new ArrayList<>();

  public static Poll draft(
      UUID createdBy,
      String title,
      String description,
      List<String> optionLabels,
      Instant closesAt,
      Instant now) {
    Poll p = new Poll();
    p.createdByUserId = createdBy;
    p.status = PollStatus.DRAFT;
    p.edit(title, description, optionLabels, closesAt, now);
    return p;
  }

  public void edit(
      String title, String description, List<String> optionLabels, Instant closesAt, Instant now) {
    if (status != PollStatus.DRAFT) {
      throw PollException.invalidState("Só o rascunho pode ser editado.");
    }
    requireFuture(closesAt, now);
    List<String> labels = validLabels(optionLabels);
    this.title = title.strip();
    this.description = description == null || description.isBlank() ? null : description.strip();
    this.closesAt = closesAt;
    replaceOptions(labels, now);
  }

  /** Abre a votação. A partir daqui pergunta e opções ficam congeladas. */
  public void open(Instant now) {
    if (status != PollStatus.DRAFT) {
      throw PollException.invalidState("Esta enquete já foi aberta.");
    }
    requireFuture(closesAt, now);
    this.status = PollStatus.OPEN;
    this.openedAt = now;
  }

  /** Só adia. Encurtar o prazo é encerrar; e encerrada não volta (o resultado já apareceu). */
  public void extendUntil(Instant newClosesAt, Instant now) {
    requireOpen(now);
    if (!newClosesAt.isAfter(closesAt)) {
      throw new PollException(
          "INVALID_DEADLINE", "O novo encerramento precisa ser depois do atual.");
    }
    this.closesAt = newClosesAt;
  }

  public void close(Instant now) {
    requireOpen(now);
    this.status = PollStatus.CLOSED;
    this.closedAt = now;
  }

  /** Opção votável neste instante; recusa enquete não aberta, vencida ou opção de outra enquete. */
  public PollOption votableOption(UUID optionId, Instant now) {
    if (status == PollStatus.DRAFT) {
      throw PollException.notFound();
    }
    requireOpen(now);
    return getOptions().stream()
        .filter(o -> o.getId().equals(optionId))
        .findFirst()
        .orElseThrow(
            () -> new PollException("INVALID_OPTION", "Escolha uma das opções da enquete."));
  }

  public List<PollOption> getOptions() {
    return options.stream().filter(o -> !o.isRemoved()).toList();
  }

  /** Vencido o prazo, está encerrada mesmo antes de ser gravada assim. */
  private void requireOpen(Instant now) {
    if (status == PollStatus.DRAFT) {
      throw PollException.invalidState("Esta enquete ainda não foi aberta.");
    }
    if (status == PollStatus.CLOSED || !now.isBefore(closesAt)) {
      throw PollException.closed();
    }
  }

  private static void requireFuture(Instant closesAt, Instant now) {
    if (!closesAt.isAfter(now)) {
      throw new PollException("INVALID_DEADLINE", "O encerramento precisa ser no futuro.");
    }
  }

  private static List<String> validLabels(List<String> raw) {
    List<String> labels = raw.stream().map(String::strip).toList();
    if (labels.size() < MIN_OPTIONS || labels.size() > MAX_OPTIONS) {
      throw new PollException("INVALID_OPTIONS", "Informe de 2 a 10 opções.");
    }
    Set<String> seen = new HashSet<>();
    for (String label : labels) {
      if (label.isEmpty()) {
        throw new PollException("INVALID_OPTIONS", "Preencha todas as opções.");
      }
      if (!seen.add(label.toLowerCase(Locale.ROOT))) {
        throw new PollException("INVALID_OPTIONS", "Há opções repetidas.");
      }
    }
    return labels;
  }

  /** Reaproveita as linhas existentes por posição; as que sobram saem por soft delete. */
  private void replaceOptions(List<String> labels, Instant now) {
    List<PollOption> current = getOptions();
    for (int i = 0; i < labels.size(); i++) {
      if (i < current.size()) {
        current.get(i).rename(labels.get(i));
      } else {
        options.add(new PollOption(this, i, labels.get(i)));
      }
    }
    current.stream().skip(labels.size()).forEach(o -> o.remove(now));
  }
}
