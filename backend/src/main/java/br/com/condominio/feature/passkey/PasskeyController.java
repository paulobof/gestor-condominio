package br.com.condominio.feature.passkey;

import br.com.condominio.feature.passkey.dto.FinishPasskeyRegistrationRequest;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.passkey.dto.PasskeyView;
import br.com.condominio.feature.passkey.dto.StartPasskeyRegistrationRequest;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** "Meu cadastro": aparelhos do usuário logado que entram com biometria. */
@RestController
@RequestMapping("/api/users/me/passkeys")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
public class PasskeyController {

  private final PasskeyService service;

  @GetMapping
  public List<PasskeyView> list(@AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.list(me.userId());
  }

  @PostMapping("/options")
  public PasskeyOptionsResponse start(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @Valid @RequestBody StartPasskeyRegistrationRequest body) {
    return service.startRegistration(me.userId(), body.currentPassword());
  }

  @PostMapping
  public ResponseEntity<PasskeyView> finish(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me,
      @Valid @RequestBody FinishPasskeyRegistrationRequest body) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            service.finishRegistration(
                me.userId(), body.requestId(), body.credential(), body.deviceName()));
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<Void> remove(
      @AuthenticationPrincipal AuthenticatedUserPrincipal me, @PathVariable UUID id) {
    service.remove(me.userId(), id);
    return ResponseEntity.noContent().build();
  }
}
