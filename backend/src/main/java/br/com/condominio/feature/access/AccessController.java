package br.com.condominio.feature.access;

import br.com.condominio.feature.access.dto.AssignableRoleView;
import br.com.condominio.feature.access.dto.CreateUserRequest;
import br.com.condominio.feature.access.dto.CreatedUserResponse;
import br.com.condominio.feature.access.dto.RoleView;
import br.com.condominio.feature.access.dto.UpdateUserRequest;
import br.com.condominio.feature.access.dto.UserAccessRow;
import br.com.condominio.feature.access.dto.UserDetail;
import br.com.condominio.feature.user.dto.InviteSentResponse;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * Gestão de acessos. Roles exigem {@code ROLE_ASSIGN} (admin ou Gestor de Acessos); dados do
 * usuário exigem {@code USER_MANAGE}. A regra anti-escalada fica no {@link AccessService}.
 */
@RestController
@RequestMapping("/api/access")
@RequiredArgsConstructor
public class AccessController {

  private final AccessService service;

  @GetMapping("/roles")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public List<RoleView> roles() {
    return service.roles();
  }

  @GetMapping("/creatable-roles")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public List<AssignableRoleView> creatableRoles() {
    return service.creatableRoles();
  }

  @GetMapping("/users")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public Page<UserAccessRow> users(
      @RequestParam(name = "q", defaultValue = "") String q,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "20") int size) {
    return service.listUsers(q, PageRequest.of(page, Math.min(size, 100)));
  }

  @GetMapping("/users/{id}")
  @PreAuthorize("hasAuthority('USER_MANAGE')")
  public UserDetail userDetail(@PathVariable UUID id) {
    return service.getUserDetail(id);
  }

  @GetMapping("/users/{id}/roles")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public List<Short> userRoles(@PathVariable UUID id) {
    return service.userRoleIds(id);
  }

  @PostMapping("/users/{id}/roles/{roleId}")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public ResponseEntity<Void> assign(
      @PathVariable UUID id,
      @PathVariable short roleId,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    service.assign(me.userId(), id, roleId);
    return ResponseEntity.noContent().build();
  }

  @DeleteMapping("/users/{id}/roles/{roleId}")
  @PreAuthorize("hasAuthority('ROLE_ASSIGN')")
  public ResponseEntity<Void> remove(
      @PathVariable UUID id,
      @PathVariable short roleId,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    service.remove(me.userId(), id, roleId);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/users")
  @PreAuthorize("hasAuthority('USER_MANAGE')")
  public ResponseEntity<CreatedUserResponse> createUser(
      @Valid @RequestBody CreateUserRequest req,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return ResponseEntity.status(HttpStatus.CREATED).body(service.createUser(me.userId(), req));
  }

  /** Reenvia pelo WhatsApp o link para o usuário criar a senha (só se ainda não criou). */
  @PostMapping("/users/{id}/invite")
  @PreAuthorize("hasAuthority('USER_MANAGE')")
  public InviteSentResponse resendInvite(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.resendInvite(me.userId(), id);
  }

  @PutMapping("/users/{id}")
  @PreAuthorize("hasAuthority('USER_MANAGE')")
  public ResponseEntity<Void> updateUser(
      @PathVariable UUID id,
      @Valid @RequestBody UpdateUserRequest req,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    service.updateUser(me.userId(), id, req);
    return ResponseEntity.noContent().build();
  }

  @DeleteMapping("/users/{id}")
  @PreAuthorize("hasAuthority('USER_MANAGE')")
  public ResponseEntity<Void> deleteUser(
      @PathVariable UUID id, @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    service.deleteUser(me.userId(), id);
    return ResponseEntity.noContent().build();
  }
}
