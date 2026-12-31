package br.com.condominio.feature.poll;

import br.com.condominio.feature.poll.dto.PollSummaryView;
import br.com.condominio.feature.poll.dto.PollView;
import br.com.condominio.feature.poll.dto.VoteRequest;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Enquetes para quem tem conta. Quem pode votar é decidido no service (unidade e conta ativa). */
@RestController
@RequestMapping("/api/polls")
@RequiredArgsConstructor
public class PollController {

  private final PollService service;

  @GetMapping
  @PreAuthorize("isAuthenticated()")
  public Page<PollSummaryView> list(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.list(
        me.userId(), PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100)));
  }

  @GetMapping("/{id}")
  @PreAuthorize("isAuthenticated()")
  public PollView get(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me, @PathVariable UUID id) {
    return service.get(me.userId(), id);
  }

  @PutMapping("/{id}/vote")
  @PreAuthorize("isAuthenticated()")
  public PollView vote(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @PathVariable UUID id,
      @Valid @RequestBody VoteRequest body) {
    return service.vote(me.userId(), id, body.optionId(), body.replace());
  }
}
