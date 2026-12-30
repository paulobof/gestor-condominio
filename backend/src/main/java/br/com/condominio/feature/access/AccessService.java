package br.com.condominio.feature.access;

import br.com.condominio.feature.access.dto.AssignableRoleView;
import br.com.condominio.feature.access.dto.CreateUserRequest;
import br.com.condominio.feature.access.dto.CreatedUserResponse;
import br.com.condominio.feature.access.dto.RoleBadge;
import br.com.condominio.feature.access.dto.RoleView;
import br.com.condominio.feature.access.dto.UpdateUserRequest;
import br.com.condominio.feature.access.dto.UserAccessRow;
import br.com.condominio.feature.access.dto.UserDetail;
import br.com.condominio.feature.access.dto.UserSearchResult;
import br.com.condominio.feature.password.PasswordResetService;
import br.com.condominio.feature.role.Role;
import br.com.condominio.feature.role.RoleName;
import br.com.condominio.feature.role.RoleRepository;
import br.com.condominio.feature.role.UserRole;
import br.com.condominio.feature.role.UserRoleId;
import br.com.condominio.feature.role.UserRoleRepository;
import br.com.condominio.feature.unit.Unit;
import br.com.condominio.feature.unit.UnitRepository;
import br.com.condominio.feature.user.PhoneMask;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserProvisioning;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.feature.user.dto.InviteSentResponse;
import br.com.condominio.shared.security.ProvisionalPasswordGenerator;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Gestão de acessos: atribuir/remover roles geríveis (assignable) a usuários, com validação de
 * {@code max_holders} (só titulares ativos contam), auditoria imutável e a regra de que o usuário
 * fica com ao menos um perfil. A permission {@code ROLE_ASSIGN} é checada no controller; aqui fica
 * a regra anti-escalada: o admin (role {@code MANAGER}) pode tudo; quem recebeu a delegação ({@code
 * ACCESS_MANAGER}) gere as demais roles, mas não concede/remove {@code ACCESS_MANAGER} (nem a
 * própria) e não altera os perfis do admin. A role de admin não é gerível por aqui.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AccessService {

  private final RoleRepository roleRepo;
  private final UserRoleRepository userRoleRepo;
  private final RoleAssignmentLogRepository logRepo;
  private final AccessUserRepository userSearchRepo;
  private final UserRepository userRepo;
  private final UserEmailRepository emailRepo;
  private final PasswordEncoder encoder;
  private final ProvisionalPasswordGenerator passwordGenerator;
  private final UnitRepository unitRepo;
  private final UserProvisioning provisioning;
  private final PasswordResetService passwordResetService;

  /** Todas as roles; as não-geríveis (Administrador, Morador) a tela mostra só como leitura. */
  @Transactional(readOnly = true)
  public List<RoleView> roles() {
    return roleRepo.findAll().stream()
        .sorted(Comparator.comparing(Role::getId))
        .map(
            r ->
                new RoleView(
                    r.getId(),
                    r.getName() == null ? null : r.getName().name(),
                    r.getLabel(),
                    r.getMaxHolders(),
                    r.isAssignable()))
        .toList();
  }

  @Transactional(readOnly = true)
  public List<AssignableRoleView> creatableRoles() {
    List<Role> roles = new ArrayList<>(roleRepo.findByAssignableTrue());
    roleRepo.findByName(RoleName.RESIDENT).ifPresent(roles::add);
    return roles.stream()
        .sorted(Comparator.comparing(Role::getId))
        .map(r -> new AssignableRoleView(r.getId(), r.getName().name(), r.getLabel()))
        .toList();
  }

  private Map<Short, Role> creatableRolesById() {
    Map<Short, Role> byId = new HashMap<>();
    roleRepo.findByAssignableTrue().forEach(r -> byId.put(r.getId(), r));
    roleRepo.findByName(RoleName.RESIDENT).ifPresent(r -> byId.put(r.getId(), r));
    return byId;
  }

  @Transactional(readOnly = true)
  public Page<UserAccessRow> listUsers(String q, Pageable pageable) {
    String term = (q == null || q.isBlank()) ? null : q.trim();
    Page<UserSearchResult> page =
        (term == null)
            ? userSearchRepo.findActivePageAll(pageable)
            : userSearchRepo.findActivePageByTerm(term, pageable);
    List<UUID> ids = page.getContent().stream().map(UserSearchResult::id).toList();

    Map<Short, String> labelById =
        roleRepo.findAll().stream().collect(Collectors.toMap(Role::getId, Role::getLabel));

    Map<UUID, List<RoleBadge>> rolesByUser = new HashMap<>();
    if (!ids.isEmpty()) {
      for (UserRole ur : userRoleRepo.findById_UserIdIn(ids)) {
        String label = labelById.get(ur.getId().getRoleId());
        if (label == null) {
          continue; // role inexistente (defensivo)
        }
        rolesByUser
            .computeIfAbsent(ur.getId().getUserId(), k -> new ArrayList<>())
            .add(new RoleBadge(ur.getId().getRoleId(), label));
      }
    }
    rolesByUser.values().forEach(list -> list.sort(Comparator.comparing(RoleBadge::label)));

    return page.map(
        u ->
            new UserAccessRow(
                u.id(),
                u.displayName(),
                u.unitLabel(),
                u.phone(),
                rolesByUser.getOrDefault(u.id(), List.of())));
  }

  /** Todas as roles do usuário (inclusive as não-geríveis, exibidas como leitura). */
  @Transactional(readOnly = true)
  public List<Short> userRoleIds(UUID userId) {
    return userRoleRepo.findById_UserId(userId).stream().map(ur -> ur.getId().getRoleId()).toList();
  }

  @Transactional
  public void assign(UUID actorId, UUID targetUserId, short roleId) {
    Role role = requireAssignableRole(roleId);
    authorizeRoleChange(actorId, targetUserId, role);
    requireActiveUser(targetUserId);
    UserRoleId id = new UserRoleId(targetUserId, roleId);
    if (userRoleRepo.existsById(id)) {
      return; // idempotente: já tem a role
    }
    // NOTE: check-then-act sob max_holders tem corrida teórica entre count e save. Aceitável:
    // app single-instance, operação rara do síndico; a PK de user_role impede duplicar o mesmo par.
    requireBelowMaxHolders(role);
    userRoleRepo.save(new UserRole(id, Instant.now(), actorId));
    logRepo.save(RoleAssignmentLog.assign(targetUserId, roleId, actorId));
  }

  @Transactional
  public void remove(UUID actorId, UUID targetUserId, short roleId) {
    Role role = requireAssignableRole(roleId);
    authorizeRoleChange(actorId, targetUserId, role);
    UserRoleId id = new UserRoleId(targetUserId, roleId);
    if (!userRoleRepo.existsById(id)) {
      return; // idempotente: não tinha a role
    }
    if (userRoleRepo.findById_UserId(targetUserId).size() <= 1) {
      throw new AccessException("LAST_ROLE", "O usuário precisa ter ao menos um perfil.");
    }
    userRoleRepo.deleteById(id);
    logRepo.save(RoleAssignmentLog.remove(targetUserId, roleId, actorId));
  }

  @Transactional
  public CreatedUserResponse createUser(UUID actorId, CreateUserRequest req) {
    if (emailRepo.findActiveByEmailIgnoreCase(req.email()).isPresent()) {
      throw new AccessException("EMAIL_TAKEN", "E-mail já cadastrado.");
    }
    requireUnitExists(req.unitId());
    Map<Short, Role> creatable = creatableRolesById();
    for (Short rid : req.roleIds()) {
      Role role = creatable.get(rid);
      if (role == null) {
        throw new AccessException(
            "ROLE_NOT_CREATABLE", "Perfil não pode ser atribuído no cadastro.");
      }
      if (role.getName() == RoleName.ACCESS_MANAGER) {
        requireAdmin(actorId, ACCESS_MANAGER_ADMIN_ONLY);
      }
      requireBelowMaxHolders(role);
    }
    User user =
        provisioning.createActiveUser(req.unitId(), req.fullName(), req.phone(), req.email());
    Instant now = Instant.now();
    for (Short rid : req.roleIds()) {
      userRoleRepo.save(new UserRole(new UserRoleId(user.getId(), rid), now, actorId));
      logRepo.save(RoleAssignmentLog.assign(user.getId(), rid, actorId));
    }
    passwordResetService.issueInvite(user);
    log.info("Admin {} criou usuário {}", actorId, user.getId());
    return new CreatedUserResponse(
        user.getId(), user.getFullName(), PhoneMask.lastFour(user.getPhone()));
  }

  @Transactional
  public void deleteUser(UUID actorId, UUID targetUserId) {
    if (actorId.equals(targetUserId)) {
      throw new AccessException("CANNOT_DELETE_SELF", "Você não pode excluir a si mesmo.");
    }
    User user =
        userRepo
            .findById(targetUserId)
            .orElseThrow(() -> new AccessException("USER_NOT_FOUND", "Usuário não encontrado."));
    provisioning.softDelete(user, targetUserId);
    log.info("Admin {} excluiu (soft) usuário {}", actorId, targetUserId);
  }

  @Transactional(readOnly = true)
  public UserDetail getUserDetail(UUID id) {
    User u = requireActiveUser(id);
    String email = emailRepo.findPrimaryByUserId(id).map(UserEmail::getEmail).orElse(null);
    String unitCode =
        u.getUnitId() == null
            ? null
            : unitRepo.findById(u.getUnitId()).map(Unit::getCode).orElse(null);
    return new UserDetail(
        u.getId(),
        u.getFullName(),
        u.getGreetingName(),
        u.getPhone(),
        unitCode,
        email,
        u.getGender() == null ? null : u.getGender().name(),
        u.getBirthDate(),
        u.isMustChangePassword());
  }

  /**
   * Reenvia o convite de primeiro acesso a um usuário ativo que ainda não criou a senha. O token
   * anterior é invalidado em {@code issueInvite}.
   */
  @Transactional
  public InviteSentResponse resendInvite(UUID actorId, UUID targetUserId) {
    User user = requireActiveUser(targetUserId);
    if (!user.isMustChangePassword()) {
      throw new AccessException(
          "INVITE_NOT_PENDING", "Este usuário já criou a senha. Não há convite para reenviar.");
    }
    passwordResetService.issueInvite(user);
    log.info("Admin {} reenviou convite ao usuário {}", actorId, targetUserId);
    return new InviteSentResponse(PhoneMask.lastFour(user.getPhone()));
  }

  @Transactional
  public void updateUser(UUID actorId, UUID targetUserId, UpdateUserRequest req) {
    User user = requireActiveUser(targetUserId);
    requireUnitExists(req.unitId());

    provisioning.changePrimaryEmail(targetUserId, req.email());

    user.updateProfile(
        req.fullName().trim(),
        trimToNull(req.greetingName()),
        req.phone().trim(),
        req.unitId(),
        req.gender(),
        req.birthDate());
    log.info("Admin {} atualizou usuário {}", actorId, targetUserId);
  }

  private static String trimToNull(String s) {
    return (s == null || s.isBlank()) ? null : s.trim();
  }

  /** Carrega o usuário garantindo que existe e está ACTIVE (não editar DISABLED/ANONYMIZED). */
  private User requireActiveUser(UUID id) {
    User u =
        userRepo
            .findById(id)
            .orElseThrow(() -> new AccessException("USER_NOT_FOUND", "Usuário não encontrado."));
    if (u.getStatus() != UserStatus.ACTIVE) {
      throw new AccessException("USER_NOT_ACTIVE", "Usuário não está ativo.");
    }
    return u;
  }

  /** Valida que a unidade informada existe (quando não-nula); evita unitId órfão. */
  private void requireUnitExists(UUID unitId) {
    if (unitId != null && unitRepo.findById(unitId).isEmpty()) {
      throw new AccessException("UNIT_NOT_FOUND", "Unidade não encontrada.");
    }
  }

  static final String ACCESS_MANAGER_ADMIN_ONLY =
      "Somente o administrador pode conceder ou remover o perfil Gestor de Acessos.";
  static final String ADMIN_TARGET_ADMIN_ONLY =
      "Somente o administrador pode alterar os perfis do administrador.";

  /**
   * Anti-escalada de privilégio. O admin pode tudo. O delegado (ROLE_ASSIGN via Gestor de Acessos)
   * não concede/remove Gestor de Acessos (inclusive a própria) e não altera os perfis do admin.
   */
  private void authorizeRoleChange(UUID actorId, UUID targetUserId, Role role) {
    if (isAdmin(actorId)) {
      return;
    }
    if (role.getName() == RoleName.ACCESS_MANAGER) {
      throw new AccessException("ADMIN_ONLY", ACCESS_MANAGER_ADMIN_ONLY);
    }
    if (isAdmin(targetUserId)) {
      throw new AccessException("ADMIN_ONLY", ADMIN_TARGET_ADMIN_ONLY);
    }
  }

  private void requireAdmin(UUID actorId, String message) {
    if (!isAdmin(actorId)) {
      throw new AccessException("ADMIN_ONLY", message);
    }
  }

  /** Admin = quem tem a role MANAGER (id 1, "Administrador", todas as permissions). */
  private boolean isAdmin(UUID userId) {
    return roleRepo
        .findByName(RoleName.MANAGER)
        .map(m -> userRoleRepo.existsById(new UserRoleId(userId, m.getId())))
        .orElse(false);
  }

  private void requireBelowMaxHolders(Role role) {
    if (role.getMaxHolders() != null
        && userRoleRepo.countActiveHolders(role.getId()) >= role.getMaxHolders()) {
      throw new AccessException(
          "ROLE_LIMIT_REACHED",
          "Limite de " + role.getMaxHolders() + " atingido para " + role.getLabel() + ".");
    }
  }

  private Role requireAssignableRole(short roleId) {
    Role role =
        roleRepo
            .findById(roleId)
            .orElseThrow(() -> new AccessException("ROLE_NOT_FOUND", "Role não encontrada."));
    if (!role.isAssignable()) {
      throw new AccessException("ROLE_NOT_ASSIGNABLE", "Esta role não pode ser gerida por aqui.");
    }
    return role;
  }
}
