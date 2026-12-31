package br.com.condominio.feature.nps;

import br.com.condominio.feature.nps.dto.MyNpsView;
import br.com.condominio.feature.nps.dto.NpsAreaResultView;
import br.com.condominio.feature.nps.dto.NpsCommentView;
import br.com.condominio.feature.nps.dto.NpsRatingRequest;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Avaliação NPS das áreas do condomínio. Não registra log de propósito: a linha levaria o id de
 * quem está logado (MDC) para junto da avaliação.
 */
@Service
@RequiredArgsConstructor
public class NpsService {

  private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  private final NpsRatingRepository repo;
  private final UserRepository users;
  private final Clock clock;

  /**
   * Avalia várias áreas de uma vez: grava todas ou nenhuma. Confere tudo antes da primeira
   * gravação; se alguma área ainda está travada pela unidade, nada é enviado.
   */
  @Transactional
  public MyNpsView submitAll(UUID actorId, List<NpsRatingRequest> ratings) {
    List<NpsRatingRequest> sorted =
        ratings.stream().sorted(Comparator.comparing(NpsRatingRequest::area)).toList();
    if (sorted.stream().map(NpsRatingRequest::area).distinct().count() != sorted.size()) {
      throw new NpsException("DUPLICATE_AREA", "Cada área só pode aparecer uma vez no envio.");
    }
    UUID unitId =
        unitOf(actorId)
            .orElseThrow(
                () ->
                    new NpsException(
                        "NO_UNIT", "Só moradores com unidade aprovada podem avaliar."));
    // Sempre na ordem do enum: dois lotes nunca esperam um pelo outro em círculo.
    sorted.forEach(r -> repo.lockArea(r.area().ordinal()));
    // Depois do lock: a ordem das datas precisa ser a ordem de gravação (ver PublishedNps).
    Instant now = clock.now();
    Map<NpsArea, NpsRating> current = currentOf(unitId);
    rejectLocked(sorted, current, now);
    for (NpsRatingRequest r : sorted) {
      NpsRating previous = current.get(r.area());
      if (previous != null) {
        previous.supersede(now);
        // Antes do INSERT: o índice único só aceita uma avaliação em vigor.
        repo.saveAndFlush(previous);
      }
      current.put(
          r.area(),
          repo.saveAndFlush(
              NpsRating.submit(r.area(), unitId, actorId, r.score(), r.comment(), now)));
    }
    return view(current, actorId, now);
  }

  private static void rejectLocked(
      List<NpsRatingRequest> ratings, Map<NpsArea, NpsRating> current, Instant now) {
    String locked =
        ratings.stream()
            .map(r -> current.get(r.area()))
            .filter(previous -> previous != null && previous.isLockedAt(now))
            .map(
                previous ->
                    previous.getArea().label()
                        + " (pode alterar a partir de "
                        + previous.availableFrom().format(BR_DATE)
                        + ")")
            .collect(Collectors.joining(", "));
    if (!locked.isEmpty()) {
      throw new NpsException("LOCKED", "Nada foi enviado: sua unidade já avaliou " + locked + ".");
    }
  }

  @Transactional(readOnly = true)
  public MyNpsView mine(UUID actorId) {
    Optional<UUID> unitId = unitOf(actorId);
    if (unitId.isEmpty()) {
      return new MyNpsView(false, List.of());
    }
    return view(currentOf(unitId.get()), actorId, clock.now());
  }

  private Map<NpsArea, NpsRating> currentOf(UUID unitId) {
    Map<NpsArea, NpsRating> current = new EnumMap<>(NpsArea.class);
    repo.findByUnitIdAndSupersededAtIsNull(unitId).forEach(r -> current.put(r.getArea(), r));
    return current;
  }

  private static MyNpsView view(Map<NpsArea, NpsRating> current, UUID actorId, Instant now) {
    return new MyNpsView(
        true,
        Arrays.stream(NpsArea.values()).map(a -> status(a, current.get(a), actorId, now)).toList());
  }

  @Transactional(readOnly = true)
  public List<NpsAreaResultView> results() {
    return published().entrySet().stream().map(e -> toResult(e.getKey(), e.getValue())).toList();
  }

  /**
   * Comentários dos lotes já divulgados. Dentro do mês, a ordem é a alfabética do texto: não conta
   * quem enviou antes nem deixa casar as linhas de uma pessoa em áreas diferentes.
   */
  @Transactional(readOnly = true)
  public List<NpsCommentView> comments() {
    return published().values().stream()
        .flatMap(p -> p.ratings().stream())
        .filter(r -> r.getComment() != null)
        .map(
            r ->
                new NpsCommentView(
                    r.getArea(),
                    YearMonth.from(r.getSubmittedAt().atZone(NpsRating.ZONE)).toString(),
                    NpsGroup.of(r.getScore()),
                    r.getComment()))
        .sorted(
            Comparator.comparing(NpsCommentView::month, Comparator.reverseOrder())
                .thenComparing(NpsCommentView::area)
                .thenComparing(NpsCommentView::comment)
                .thenComparing(NpsCommentView::group))
        .toList();
  }

  private Map<NpsArea, PublishedNps> published() {
    Map<NpsArea, List<NpsRating>> byArea =
        repo.findAllByOrderBySubmittedAtAscIdAsc().stream()
            .collect(Collectors.groupingBy(NpsRating::getArea));
    Map<NpsArea, PublishedNps> result = new EnumMap<>(NpsArea.class);
    for (NpsArea area : NpsArea.values()) {
      result.put(area, new PublishedNps(byArea.getOrDefault(area, List.of())));
    }
    return result;
  }

  private static NpsAreaResultView toResult(NpsArea area, PublishedNps published) {
    return new NpsAreaResultView(
        area,
        published
            .current()
            .map(
                t ->
                    new NpsAreaResultView.Result(
                        t.nps(), t.total(), t.promoters(), t.passives(), t.detractors()))
            .orElse(null),
        published.byQuarter().entrySet().stream()
            .map(
                e ->
                    new NpsAreaResultView.QuarterResult(
                        e.getKey().year(),
                        e.getKey().quarter(),
                        e.getValue().nps(),
                        e.getValue().total()))
            .toList());
  }

  private static MyNpsView.AreaStatus status(
      NpsArea area, NpsRating current, UUID actorId, Instant now) {
    if (current == null) {
      return new MyNpsView.AreaStatus(area, true, null, null);
    }
    return new MyNpsView.AreaStatus(
        area,
        !current.isLockedAt(now),
        current.availableFrom(),
        current.isWrittenBy(actorId)
            ? new MyNpsView.OwnRating(current.getScore(), current.getComment())
            : null);
  }

  /** Do banco, e não do token: a unidade pode ter mudado depois do login. */
  private Optional<UUID> unitOf(UUID userId) {
    return users
        .findById(userId)
        .filter(u -> u.getStatus() == UserStatus.ACTIVE)
        .map(User::getUnitId);
  }
}
