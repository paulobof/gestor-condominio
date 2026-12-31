package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.complaint.batch.dto.BatchRequest;
import br.com.condominio.feature.complaint.batch.dto.ComplaintBatchView;
import br.com.condominio.feature.complaint.email.EmailDraft;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Gestão → síndica: destinos (e-mail e WhatsApp), envio do lote e cobranças. */
@RestController
@RequestMapping("/api/admin/complaints/syndic")
@RequiredArgsConstructor
public class ComplaintSyndicDispatchController {

  private static final String CAN = "hasAuthority('COMPLAINT_MANAGE')";

  private final SyndicContactService contacts;
  private final SyndicDispatchService dispatch;
  private final SyndicEmailService emails;

  @GetMapping("/contact")
  @PreAuthorize(CAN)
  public SyndicContactView contact() {
    SyndicContact c = contacts.resolve();
    return new SyndicContactView(c.source(), c.available(), c.masked(), contacts.configuredPhone());
  }

  @PutMapping("/contact")
  @PreAuthorize(CAN)
  public SyndicContactView setPhone(
      @Valid @RequestBody SyndicPhoneRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    contacts.setConfiguredPhone(body.phone(), me.userId());
    return contact();
  }

  @PostMapping("/send-batch")
  @PreAuthorize(CAN)
  @ResponseStatus(HttpStatus.CREATED)
  public ComplaintBatchView sendBatch(
      @Valid @RequestBody BatchRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return dispatch.sendBatch(body.ids(), body.expectedText(), me.userId());
  }

  @PostMapping("/charge")
  @PreAuthorize(CAN)
  public SyndicDispatchService.ChargeResult charge(
      @Valid @RequestBody ChargeRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return dispatch.charge(body.ids(), me.userId());
  }

  @GetMapping("/email")
  @PreAuthorize(CAN)
  public SyndicEmailView email() {
    return emails.get();
  }

  @PutMapping("/email")
  @PreAuthorize(CAN)
  public SyndicEmailView setEmail(
      @Valid @RequestBody SyndicEmailRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return emails.save(body.to(), body.cc(), me.userId());
  }

  @PostMapping("/email/confirm-batch")
  @PreAuthorize(CAN)
  @ResponseStatus(HttpStatus.CREATED)
  public ComplaintBatchView confirmBatchByEmail(
      @Valid @RequestBody BatchRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return dispatch.confirmBatchByEmail(body.ids(), body.expectedText(), me.userId());
  }

  @PostMapping("/email/charge-preview")
  @PreAuthorize(CAN)
  public EmailDraft previewChargeEmail(@Valid @RequestBody ChargeRequest body) {
    return dispatch.previewChargeEmail(body.ids());
  }

  @PostMapping("/email/confirm-charge")
  @PreAuthorize(CAN)
  public SyndicDispatchService.ChargeResult confirmChargeByEmail(
      @Valid @RequestBody BatchRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return dispatch.confirmChargeByEmail(body.ids(), body.expectedText(), me.userId());
  }
}
