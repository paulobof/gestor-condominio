package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.dto.*;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Tela da síndica: só encaminhadas, sem autor. */
@RestController
@RequestMapping("/api/syndic/complaints")
@RequiredArgsConstructor
public class SyndicComplaintController {

  private static final String CAN = "hasAuthority('COMPLAINT_RESPOND')";

  private final SyndicComplaintService service;
  private final ComplaintPhotoService photos;

  @GetMapping
  @PreAuthorize(CAN)
  public Page<ComplaintView> list(
      @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    return service.forwarded(page, size);
  }

  @GetMapping("/{id}")
  @PreAuthorize(CAN)
  public ComplaintView detail(@PathVariable UUID id) {
    return service.detail(id);
  }

  @GetMapping("/{id}/photos/{photoId}/file")
  @PreAuthorize(CAN)
  public ResponseEntity<byte[]> photo(@PathVariable UUID id, @PathVariable UUID photoId) {
    return photos.photoForSyndic(id, photoId).toResponse();
  }

  @PutMapping("/{id}/due-date")
  @PreAuthorize(CAN)
  public ComplaintView accept(
      @PathVariable UUID id,
      @Valid @RequestBody DueDateRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.acceptWithDueDate(id, me.userId(), body.dueDate());
  }

  @PostMapping("/{id}/disapprove")
  @PreAuthorize(CAN)
  public ComplaintView disapprove(
      @PathVariable UUID id,
      @Valid @RequestBody RejectRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.disapprove(id, me.userId(), body.reason());
  }

  @PutMapping("/{id}/response")
  @PreAuthorize(CAN)
  public ComplaintView respond(
      @PathVariable UUID id,
      @Valid @RequestBody SyndicResponseRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.respond(id, me.userId(), body.text());
  }

  @PostMapping("/{id}/resolve")
  @PreAuthorize(CAN)
  public ComplaintView resolve(
      @PathVariable UUID id,
      @Valid @RequestBody(required = false) ResolveRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.resolve(id, me.userId(), body == null ? null : body.note());
  }
}
