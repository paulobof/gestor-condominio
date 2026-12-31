package br.com.condominio.feature.poll;

import br.com.condominio.feature.poll.dto.DeadlineRequest;
import br.com.condominio.feature.poll.dto.PollAdminRow;
import br.com.condominio.feature.poll.dto.PollAdminView;
import br.com.condominio.feature.poll.dto.PollRequest;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Gestão das enquetes: tudo exige {@code POLL_MANAGE} (Administrador e Gestor de Enquetes). */
@RestController
@RequestMapping("/api/admin/polls")
@RequiredArgsConstructor
public class PollAdminController {

  private static final String CAN = "hasAuthority('POLL_MANAGE')";

  private final PollAdminService service;

  @GetMapping
  @PreAuthorize(CAN)
  public Page<PollAdminRow> list(
      @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    return service.list(PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100)));
  }

  @GetMapping("/{id}")
  @PreAuthorize(CAN)
  public PollAdminView get(@PathVariable UUID id) {
    return service.get(id);
  }

  @PostMapping
  @PreAuthorize(CAN)
  @ResponseStatus(HttpStatus.CREATED)
  public PollAdminView create(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @Valid @RequestBody PollRequest body) {
    return service.create(me.userId(), body);
  }

  @PutMapping("/{id}")
  @PreAuthorize(CAN)
  public PollAdminView update(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @PathVariable UUID id,
      @Valid @RequestBody PollRequest body) {
    return service.update(me.userId(), id, body);
  }

  @PostMapping("/{id}/open")
  @PreAuthorize(CAN)
  public PollAdminView open(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me, @PathVariable UUID id) {
    return service.open(me.userId(), id);
  }

  @PutMapping("/{id}/deadline")
  @PreAuthorize(CAN)
  public PollAdminView extend(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @PathVariable UUID id,
      @Valid @RequestBody DeadlineRequest body) {
    return service.extend(me.userId(), id, body.closesAt());
  }

  @PostMapping("/{id}/close")
  @PreAuthorize(CAN)
  public PollAdminView close(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me, @PathVariable UUID id) {
    return service.close(me.userId(), id);
  }

  @DeleteMapping("/{id}")
  @PreAuthorize(CAN)
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me, @PathVariable UUID id) {
    service.delete(me.userId(), id);
  }
}
