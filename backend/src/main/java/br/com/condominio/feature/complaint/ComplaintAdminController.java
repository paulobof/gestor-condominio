package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.dto.*;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/complaints")
@RequiredArgsConstructor
public class ComplaintAdminController {

  private static final String CAN = "hasAuthority('COMPLAINT_MANAGE')";
  static final String AUTHOR_VIEW = "COMPLAINT_AUTHOR_VIEW";

  private final ComplaintAdminService service;

  /** Quem trata reclamação não vê automaticamente quem reclamou (ex.: a síndica). */
  static boolean canSeeAuthor(AuthenticatedUserPrincipal me) {
    return me.authorities().contains(AUTHOR_VIEW);
  }

  @GetMapping
  @PreAuthorize(CAN)
  public Page<ComplaintAdminView> queue(
      @RequestParam(name = "status", required = false) Set<ComplaintStatus> status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.queue(status == null ? Set.of() : status, page, size, canSeeAuthor(me));
  }

  @GetMapping("/{id}")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView detail(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.detail(id, canSeeAuthor(me));
  }

  @PostMapping("/{id}/start-review")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView startReview(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.startReview(id, me.userId(), canSeeAuthor(me));
  }

  @PostMapping("/{id}/ready")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView ready(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.markReady(id, me.userId(), canSeeAuthor(me));
  }

  @PostMapping("/{id}/reopen-review")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView reopenReview(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.reopenReview(id, me.userId(), canSeeAuthor(me));
  }

  @PostMapping("/{id}/reject")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView reject(
      @PathVariable UUID id,
      @Valid @RequestBody RejectRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.reject(id, me.userId(), body.reason(), canSeeAuthor(me));
  }

  @PostMapping("/{id}/disapprove")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView disapprove(
      @PathVariable UUID id,
      @Valid @RequestBody RejectRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.disapprove(id, me.userId(), body.reason(), canSeeAuthor(me));
  }

  @PutMapping("/{id}")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView edit(
      @PathVariable UUID id,
      @Valid @RequestBody ComplaintFields body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.edit(id, me.userId(), body, canSeeAuthor(me));
  }

  @PutMapping("/{id}/due-date")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView dueDate(
      @PathVariable UUID id,
      @Valid @RequestBody DueDateRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.setDueDate(id, me.userId(), body.dueDate(), canSeeAuthor(me));
  }

  @PutMapping("/{id}/response")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView response(
      @PathVariable UUID id,
      @Valid @RequestBody SyndicResponseRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.setSyndicResponse(id, me.userId(), body.text(), canSeeAuthor(me));
  }

  @PostMapping("/{id}/resolve")
  @PreAuthorize(CAN)
  public ComplaintAdminDetailView resolve(
      @PathVariable UUID id,
      @Valid @RequestBody(required = false) ResolveRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.resolve(id, me.userId(), body == null ? null : body.note(), canSeeAuthor(me));
  }
}
