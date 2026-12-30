package br.com.condominio.feature.access;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.withSettings;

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
import br.com.condominio.feature.user.Gender;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserProvisioning;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.security.ProvisionalPasswordGenerator;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AccessServiceTest {

  private static final UUID ACTOR = UUID.randomUUID();
  private static final UUID TARGET = UUID.randomUUID();

  @Mock private RoleRepository roleRepo;
  @Mock private UserRoleRepository userRoleRepo;
  @Mock private RoleAssignmentLogRepository logRepo;
  @Mock private AccessUserRepository userSearchRepo;
  @Mock private UserRepository userRepo;
  @Mock private UserEmailRepository emailRepo;
  @Mock private PasswordEncoder encoder;
  @Mock private ProvisionalPasswordGenerator passwordGenerator;
  @Mock private UnitRepository unitRepo;
  @Mock private UserProvisioning provisioning;
  @Mock private PasswordResetService passwordResetService;

  @InjectMocks private AccessService service;

  // lenient(): nem todo teste usa todos os getters (ex.: role não-assignable nunca chama getLabel),
  // e o MockitoExtension é strict por padrão (UnnecessaryStubbingException).
  // doReturn + withSettings().lenient() porque:
  // 1) Role.@EqualsAndHashCode(of="id") chama getId() internamente, e
  // 2) helpers (role/activeUser) devem ser chamados ANTES de when() — não como argumento de
  //    thenReturn() — para evitar "unfinished stubbing" de outro mock em progresso.
  private Role role(short id, String label, Short maxHolders, boolean assignable) {
    Role r = mock(Role.class, withSettings().lenient());
    doReturn(id).when(r).getId();
    doReturn(label).when(r).getLabel();
    doReturn(maxHolders).when(r).getMaxHolders();
    doReturn(assignable).when(r).isAssignable();
    return r;
  }

  private Role role(short id, String label, Short maxHolders, boolean assignable, RoleName name) {
    Role r = role(id, label, maxHolders, assignable);
    doReturn(name).when(r).getName();
    return r;
  }

  /** Ator é o admin: tem a role MANAGER (id 1, acesso total). */
  private void actorIsAdmin(boolean admin) {
    Role manager = role((short) 1, "Síndico", (short) 1, false, RoleName.MANAGER);
    when(roleRepo.findByName(RoleName.MANAGER)).thenReturn(Optional.of(manager));
    when(userRoleRepo.existsById(new UserRoleId(ACTOR, (short) 1))).thenReturn(admin);
  }

  /** Alvo é (ou não) o admin. Requer actorIsAdmin(...) antes (stub de findByName(MANAGER)). */
  private void targetIsAdmin(boolean admin) {
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 1))).thenReturn(admin);
  }

  private static UserRole held(UUID userId, int roleId) {
    return new UserRole(new UserRoleId(userId, (short) roleId), null, null);
  }

  private User activeUser() {
    User u = mock(User.class);
    when(u.getStatus()).thenReturn(UserStatus.ACTIVE);
    return u;
  }

  @Test
  void assign_happyPath_savesUserRoleAndLog() {
    Role r = role((short) 6, "Editor do Mural", null, true);
    actorIsAdmin(true);
    User target = activeUser();
    when(roleRepo.findById((short) 6)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 6))).thenReturn(false);

    service.assign(ACTOR, TARGET, (short) 6);

    verify(userRoleRepo).save(any(UserRole.class));
    verify(logRepo).save(any(RoleAssignmentLog.class));
  }

  @Test
  void assign_alreadyHasRole_isNoOp() {
    Role r = role((short) 6, "Editor do Mural", null, true);
    actorIsAdmin(true);
    User target = activeUser();
    when(roleRepo.findById((short) 6)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 6))).thenReturn(true);

    service.assign(ACTOR, TARGET, (short) 6);

    verify(userRoleRepo, never()).save(any());
    verify(logRepo, never()).save(any());
  }

  @Test
  void assign_atMaxHolders_throwsLimit() {
    Role r = role((short) 2, "Conselheiro", (short) 3, true);
    actorIsAdmin(true);
    User target = activeUser();
    when(roleRepo.findById((short) 2)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 2))).thenReturn(false);
    // só titulares ATIVOS contam (excluído/desativado não ocupa vaga)
    when(userRoleRepo.countActiveHolders((short) 2)).thenReturn(3L);

    assertThatThrownBy(() -> service.assign(ACTOR, TARGET, (short) 2))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ROLE_LIMIT_REACHED");
    verify(userRoleRepo, never()).save(any());
  }

  @Test
  void assign_belowMaxHolders_countingOnlyActiveHolders_saves() {
    Role r = role((short) 2, "Conselheiro", (short) 3, true);
    actorIsAdmin(true);
    User target = activeUser();
    when(roleRepo.findById((short) 2)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 2))).thenReturn(false);
    when(userRoleRepo.countActiveHolders((short) 2)).thenReturn(2L);

    service.assign(ACTOR, TARGET, (short) 2);

    verify(userRoleRepo).save(any(UserRole.class));
  }

  @Test
  void assign_administrativeRole_byDelegate_isAllowed() {
    // Gestor de Acessos (delegado, não-admin) pode dar perfis administrativos como Porteiro
    Role r = role((short) 5, "Porteiro", null, true, RoleName.DOORMAN);
    actorIsAdmin(false);
    targetIsAdmin(false);
    User target = activeUser();
    when(roleRepo.findById((short) 5)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 5))).thenReturn(false);

    service.assign(ACTOR, TARGET, (short) 5);

    verify(userRoleRepo).save(any(UserRole.class));
  }

  @Test
  void assign_accessManagerRole_byDelegate_isForbidden() {
    Role r = role((short) 11, "Gestor de Acessos", null, true, RoleName.ACCESS_MANAGER);
    actorIsAdmin(false);
    when(roleRepo.findById((short) 11)).thenReturn(Optional.of(r));

    assertThatThrownBy(() -> service.assign(ACTOR, TARGET, (short) 11))
        .isInstanceOf(AccessException.class)
        .hasMessage("Somente o administrador pode conceder ou remover o perfil Gestor de Acessos.")
        .extracting("code")
        .isEqualTo("ADMIN_ONLY");
    verify(userRoleRepo, never()).save(any());
  }

  @Test
  void remove_ownAccessManagerRole_byDelegate_isForbidden() {
    Role r = role((short) 11, "Gestor de Acessos", null, true, RoleName.ACCESS_MANAGER);
    actorIsAdmin(false);
    when(roleRepo.findById((short) 11)).thenReturn(Optional.of(r));

    assertThatThrownBy(() -> service.remove(ACTOR, ACTOR, (short) 11))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ADMIN_ONLY");
    verify(userRoleRepo, never()).deleteById(any());
  }

  @Test
  void assign_accessManagerRole_byAdmin_isAllowed() {
    Role r = role((short) 11, "Gestor de Acessos", null, true, RoleName.ACCESS_MANAGER);
    actorIsAdmin(true);
    User target = activeUser();
    when(roleRepo.findById((short) 11)).thenReturn(Optional.of(r));
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 11))).thenReturn(false);

    service.assign(ACTOR, TARGET, (short) 11);

    verify(userRoleRepo).save(any(UserRole.class));
  }

  @Test
  void assign_toAdminTarget_byDelegate_isForbidden() {
    Role r = role((short) 5, "Porteiro", null, true, RoleName.DOORMAN);
    actorIsAdmin(false);
    targetIsAdmin(true);
    when(roleRepo.findById((short) 5)).thenReturn(Optional.of(r));

    assertThatThrownBy(() -> service.assign(ACTOR, TARGET, (short) 5))
        .isInstanceOf(AccessException.class)
        .hasMessage("Somente o administrador pode alterar os perfis do administrador.")
        .extracting("code")
        .isEqualTo("ADMIN_ONLY");
    verify(userRoleRepo, never()).save(any());
  }

  @Test
  void remove_fromAdminTarget_byDelegate_isForbidden() {
    Role r = role((short) 5, "Porteiro", null, true, RoleName.DOORMAN);
    actorIsAdmin(false);
    targetIsAdmin(true);
    when(roleRepo.findById((short) 5)).thenReturn(Optional.of(r));

    assertThatThrownBy(() -> service.remove(ACTOR, TARGET, (short) 5))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ADMIN_ONLY");
    verify(userRoleRepo, never()).deleteById(any());
  }

  @Test
  void assign_roleNotAssignable_throws() {
    Role r = role((short) 1, "Síndico", (short) 1, false);
    when(roleRepo.findById((short) 1)).thenReturn(Optional.of(r));

    assertThatThrownBy(() -> service.assign(ACTOR, TARGET, (short) 1))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ROLE_NOT_ASSIGNABLE");
  }

  @Test
  void assign_userNotActive_throws() {
    Role r = role((short) 6, "Editor do Mural", null, true);
    actorIsAdmin(true);
    User pending = mock(User.class);
    when(roleRepo.findById((short) 6)).thenReturn(Optional.of(r));
    when(pending.getStatus()).thenReturn(UserStatus.PENDING_APPROVAL);
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(pending));

    assertThatThrownBy(() -> service.assign(ACTOR, TARGET, (short) 6))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("USER_NOT_ACTIVE");
  }

  @Test
  void remove_happyPath_deletesAndLogs() {
    Role r = role((short) 6, "Editor do Mural", null, true);
    actorIsAdmin(true);
    when(roleRepo.findById((short) 6)).thenReturn(Optional.of(r));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 6))).thenReturn(true);
    when(userRoleRepo.findById_UserId(TARGET))
        .thenReturn(List.of(held(TARGET, 4), held(TARGET, 6)));

    service.remove(ACTOR, TARGET, (short) 6);

    verify(userRoleRepo).deleteById(new UserRoleId(TARGET, (short) 6));
    verify(logRepo).save(any(RoleAssignmentLog.class));
  }

  @Test
  void remove_notHeld_isNoOp() {
    Role r = role((short) 6, "Editor do Mural", null, true);
    actorIsAdmin(true);
    when(roleRepo.findById((short) 6)).thenReturn(Optional.of(r));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 6))).thenReturn(false);

    service.remove(ACTOR, TARGET, (short) 6);

    verify(userRoleRepo, never()).deleteById(any());
    verify(logRepo, never()).save(any());
  }

  @Test
  void remove_lastRole_throwsLastRole() {
    Role r = role((short) 5, "Porteiro", null, true);
    actorIsAdmin(true);
    when(roleRepo.findById((short) 5)).thenReturn(Optional.of(r));
    when(userRoleRepo.existsById(new UserRoleId(TARGET, (short) 5))).thenReturn(true);
    when(userRoleRepo.findById_UserId(TARGET)).thenReturn(List.of(held(TARGET, 5)));

    assertThatThrownBy(() -> service.remove(ACTOR, TARGET, (short) 5))
        .isInstanceOf(AccessException.class)
        .hasMessage("O usuário precisa ter ao menos um perfil.")
        .extracting("code")
        .isEqualTo("LAST_ROLE");
    verify(userRoleRepo, never()).deleteById(any());
    verify(logRepo, never()).save(any());
  }

  @Test
  void roles_listsAllRolesWithAssignableAndMaxHolders_orderedById() {
    Role resident = role((short) 4, "Morador", null, false, RoleName.RESIDENT);
    Role council = role((short) 2, "Conselheiro", (short) 3, true, RoleName.COUNCIL);
    when(roleRepo.findAll()).thenReturn(List.of(resident, council));

    assertThat(service.roles())
        .containsExactly(
            new RoleView((short) 2, "COUNCIL", "Conselheiro", (short) 3, true),
            new RoleView((short) 4, "RESIDENT", "Morador", null, false));
  }

  @Test
  void listUsers_badgesIncludeNonAssignableRoles() {
    var u1 = new UserSearchResult(TARGET, "Ana Lima", "602C", null);
    Role resident = role((short) 4, "Morador", null, false);
    Role doorman = role((short) 5, "Porteiro", null, true);
    when(userSearchRepo.findActivePageAll(PageRequest.of(0, 20)))
        .thenReturn(new PageImpl<>(List.of(u1)));
    when(roleRepo.findAll()).thenReturn(List.of(resident, doorman));
    when(userRoleRepo.findById_UserIdIn(List.of(TARGET)))
        .thenReturn(List.of(held(TARGET, 5), held(TARGET, 4)));

    Page<UserAccessRow> page = service.listUsers("", PageRequest.of(0, 20));

    assertThat(page.getContent().get(0).roles())
        .containsExactly(new RoleBadge((short) 4, "Morador"), new RoleBadge((short) 5, "Porteiro"));
  }

  @Test
  void listUsers_mapsRolesIntoBadges_withPhone() {
    var u1 = new UserSearchResult(TARGET, "Ana Lima", "A-101", "+5511999999999");
    Role muralEditor = role((short) 6, "Editor do Mural", null, true);
    when(userSearchRepo.findActivePageAll(PageRequest.of(0, 20)))
        .thenReturn(new PageImpl<>(List.of(u1)));
    when(roleRepo.findAll()).thenReturn(List.of(muralEditor));
    when(userRoleRepo.findById_UserIdIn(List.of(TARGET)))
        .thenReturn(List.of(new UserRole(new UserRoleId(TARGET, (short) 6), null, ACTOR)));

    Page<UserAccessRow> page = service.listUsers("", PageRequest.of(0, 20));

    UserAccessRow row = page.getContent().get(0);
    assertThat(row.displayName()).isEqualTo("Ana Lima");
    assertThat(row.phone()).isEqualTo("+5511999999999");
    assertThat(row.roles()).containsExactly(new RoleBadge((short) 6, "Editor do Mural"));
  }

  @Test
  void listUsers_blankQuery_usesFindAll_andUserWithoutRoleHasEmptyBadges() {
    var u1 = new UserSearchResult(TARGET, "Bruno Sá", null, null);
    when(userSearchRepo.findActivePageAll(PageRequest.of(0, 20)))
        .thenReturn(new PageImpl<>(List.of(u1)));
    when(roleRepo.findAll()).thenReturn(List.of());
    when(userRoleRepo.findById_UserIdIn(List.of(TARGET))).thenReturn(List.of());

    Page<UserAccessRow> page = service.listUsers("   ", PageRequest.of(0, 20));

    assertThat(page.getContent().get(0).roles()).isEmpty();
  }

  @Test
  void listUsers_withTerm_trimsAndUsesByTerm() {
    when(userSearchRepo.findActivePageByTerm("ana", PageRequest.of(0, 20)))
        .thenReturn(new PageImpl<>(List.of()));
    when(roleRepo.findAll()).thenReturn(List.of());

    service.listUsers("  ana  ", PageRequest.of(0, 20));

    verify(userSearchRepo).findActivePageByTerm("ana", PageRequest.of(0, 20));
  }

  @Test
  void userRoleIds_returnsAllRolesOfUser_includingNonAssignable() {
    when(userRoleRepo.findById_UserId(TARGET))
        .thenReturn(List.of(held(TARGET, 4), held(TARGET, 6)));

    assertThat(service.userRoleIds(TARGET)).containsExactly((short) 4, (short) 6);
  }

  @Test
  void creatableRoles_areAssignablePlusResident() {
    Role council = role((short) 2, "Conselheiro", (short) 3, true);
    Role resident = role((short) 4, "Morador", null, false);
    doReturn(br.com.condominio.feature.role.RoleName.RESIDENT).when(resident).getName();
    doReturn(br.com.condominio.feature.role.RoleName.COUNCIL).when(council).getName();
    when(roleRepo.findByAssignableTrue()).thenReturn(List.of(council));
    when(roleRepo.findByName(RoleName.RESIDENT)).thenReturn(Optional.of(resident));

    List<AssignableRoleView> out = service.creatableRoles();

    assertThat(out)
        .extracting(AssignableRoleView::id)
        .containsExactlyInAnyOrder((short) 2, (short) 4);
  }

  @Test
  void createUser_happyPath_savesRolesAndSendsInviteInsteadOfPassword() {
    Role resident = role((short) 4, "Morador", null, false);
    doReturn(br.com.condominio.feature.role.RoleName.RESIDENT).when(resident).getName();
    when(roleRepo.findByAssignableTrue()).thenReturn(List.of());
    when(roleRepo.findByName(br.com.condominio.feature.role.RoleName.RESIDENT))
        .thenReturn(Optional.of(resident));
    when(emailRepo.findActiveByEmailIgnoreCase("ana@x.com")).thenReturn(Optional.empty());
    User saved = mock(User.class);
    when(saved.getId()).thenReturn(TARGET);
    when(saved.getFullName()).thenReturn("Ana Lima");
    when(saved.getPhone()).thenReturn("+5511999997777");
    when(provisioning.createActiveUser(null, "Ana Lima", "+5511999999999", "ana@x.com"))
        .thenReturn(saved);

    CreateUserRequest req =
        new CreateUserRequest("Ana Lima", "ana@x.com", "+5511999999999", null, List.of((short) 4));
    CreatedUserResponse out = service.createUser(ACTOR, req);

    assertThat(out.inviteSentTo()).isEqualTo("•••• 7777");
    assertThat(out.id()).isEqualTo(TARGET);
    verify(passwordResetService).issueInvite(saved);
    verify(userRoleRepo).save(any(UserRole.class));
    verify(logRepo).save(any(RoleAssignmentLog.class));
  }

  @Test
  void createUser_emailTaken_throwsConflict() {
    when(emailRepo.findActiveByEmailIgnoreCase("dup@x.com"))
        .thenReturn(Optional.of(mock(UserEmail.class)));

    CreateUserRequest req =
        new CreateUserRequest("Ana", "dup@x.com", "+5511999999999", null, List.of((short) 4));
    assertThatThrownBy(() -> service.createUser(ACTOR, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("EMAIL_TAKEN");
    verify(userRepo, never()).save(any());
    verify(passwordResetService, never()).issueInvite(any());
  }

  @Test
  void createUser_unitNotFound_throws() {
    UUID unitId = UUID.randomUUID();
    when(emailRepo.findActiveByEmailIgnoreCase("ana@x.com")).thenReturn(Optional.empty());
    when(unitRepo.findById(unitId)).thenReturn(Optional.empty());

    CreateUserRequest req =
        new CreateUserRequest("Ana", "ana@x.com", "+5511999999999", unitId, List.of((short) 4));
    assertThatThrownBy(() -> service.createUser(ACTOR, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("UNIT_NOT_FOUND");
    verify(userRepo, never()).save(any());
  }

  @Test
  void createUser_roleNotCreatable_throws() {
    Role resident = role((short) 4, "Morador", null, false);
    doReturn(br.com.condominio.feature.role.RoleName.RESIDENT).when(resident).getName();
    when(roleRepo.findByAssignableTrue()).thenReturn(List.of());
    when(roleRepo.findByName(br.com.condominio.feature.role.RoleName.RESIDENT))
        .thenReturn(Optional.of(resident));
    when(emailRepo.findActiveByEmailIgnoreCase("ana@x.com")).thenReturn(Optional.empty());

    CreateUserRequest req =
        new CreateUserRequest("Ana", "ana@x.com", "+5511999999999", null, List.of((short) 1));
    assertThatThrownBy(() -> service.createUser(ACTOR, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ROLE_NOT_CREATABLE");
    verify(userRepo, never()).save(any());
  }

  private void creatable(Role... assignable) {
    Role resident = role((short) 4, "Morador", null, false, RoleName.RESIDENT);
    when(roleRepo.findByAssignableTrue()).thenReturn(List.of(assignable));
    when(roleRepo.findByName(RoleName.RESIDENT)).thenReturn(Optional.of(resident));
    when(emailRepo.findActiveByEmailIgnoreCase("ana@x.com")).thenReturn(Optional.empty());
  }

  @Test
  void createUser_withAdministrativeRole_savesRoles() {
    Role doorman = role((short) 5, "Porteiro", null, true, RoleName.DOORMAN);
    creatable(doorman);
    User saved = mock(User.class);
    when(saved.getId()).thenReturn(TARGET);
    when(saved.getPhone()).thenReturn("+5511999997777");
    when(provisioning.createActiveUser(null, "Ana", "+5511999999999", "ana@x.com"))
        .thenReturn(saved);

    service.createUser(
        ACTOR,
        new CreateUserRequest(
            "Ana", "ana@x.com", "+5511999999999", null, List.of((short) 4, (short) 5)));

    verify(userRoleRepo, org.mockito.Mockito.times(2)).save(any(UserRole.class));
  }

  @Test
  void createUser_withAccessManagerRole_byNonAdmin_isForbidden() {
    Role accessManager = role((short) 11, "Gestor de Acessos", null, true, RoleName.ACCESS_MANAGER);
    creatable(accessManager);
    actorIsAdmin(false);

    CreateUserRequest req =
        new CreateUserRequest("Ana", "ana@x.com", "+5511999999999", null, List.of((short) 11));
    assertThatThrownBy(() -> service.createUser(ACTOR, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ADMIN_ONLY");
    verify(provisioning, never()).createActiveUser(any(), any(), any(), any());
  }

  @Test
  void createUser_roleAtMaxHolders_throwsLimit() {
    Role council = role((short) 2, "Conselheiro", (short) 3, true, RoleName.COUNCIL);
    creatable(council);
    when(userRoleRepo.countActiveHolders((short) 2)).thenReturn(3L);

    CreateUserRequest req =
        new CreateUserRequest("Ana", "ana@x.com", "+5511999999999", null, List.of((short) 2));
    assertThatThrownBy(() -> service.createUser(ACTOR, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("ROLE_LIMIT_REACHED");
    verify(provisioning, never()).createActiveUser(any(), any(), any(), any());
  }

  @Test
  void deleteUser_softDeletesViaProvisioning() {
    User target = mock(User.class);
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(target));

    service.deleteUser(ACTOR, TARGET);

    verify(provisioning).softDelete(target, TARGET);
  }

  @Test
  void deleteUser_self_throwsConflict() {
    assertThatThrownBy(() -> service.deleteUser(ACTOR, ACTOR))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("CANNOT_DELETE_SELF");
    verify(userRepo, never()).delete(any());
  }

  @Test
  void deleteUser_notFound_throws() {
    when(userRepo.findById(TARGET)).thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.deleteUser(ACTOR, TARGET))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("USER_NOT_FOUND");
  }

  @Test
  void updateUser_happyPath_delegatesEmailAndUpdatesProfile() {
    User u = activeUser();
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));

    UpdateUserRequest req =
        new UpdateUserRequest(
            "Ana Nova", "Ana", "+5511999999999", null, "new@x.com", Gender.FEMALE, null);
    service.updateUser(ACTOR, TARGET, req);

    verify(provisioning).changePrimaryEmail(TARGET, "new@x.com");
    verify(u)
        .updateProfile(
            eq("Ana Nova"), eq("Ana"), eq("+5511999999999"), eq(null), eq(Gender.FEMALE), eq(null));
  }

  @Test
  void updateUser_emailConflictBubblesUp() {
    User u = activeUser();
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));
    doThrow(new AccessException("EMAIL_TAKEN", "E-mail já cadastrado."))
        .when(provisioning)
        .changePrimaryEmail(TARGET, "dup@x.com");

    UpdateUserRequest req =
        new UpdateUserRequest("Ana", "Ana", "+5511999999999", null, "dup@x.com", null, null);
    assertThatThrownBy(() -> service.updateUser(ACTOR, TARGET, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("EMAIL_TAKEN");
    verify(u, never()).updateProfile(any(), any(), any(), any(), any(), any());
  }

  @Test
  void updateUser_userNotActive_throws() {
    User disabled = mock(User.class);
    when(disabled.getStatus()).thenReturn(UserStatus.DISABLED);
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(disabled));

    UpdateUserRequest req =
        new UpdateUserRequest("Ana", "Ana", "+5511999999999", null, "ana@x.com", null, null);
    assertThatThrownBy(() -> service.updateUser(ACTOR, TARGET, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("USER_NOT_ACTIVE");
    verify(disabled, never()).updateProfile(any(), any(), any(), any(), any(), any());
  }

  @Test
  void updateUser_unitNotFound_throws() {
    UUID unitId = UUID.randomUUID();
    User u = activeUser();
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));
    when(unitRepo.findById(unitId)).thenReturn(Optional.empty());

    UpdateUserRequest req =
        new UpdateUserRequest("Ana", "Ana", "+5511999999999", unitId, "ana@x.com", null, null);
    assertThatThrownBy(() -> service.updateUser(ACTOR, TARGET, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("UNIT_NOT_FOUND");
  }

  @Test
  void updateUser_notFound_throws() {
    when(userRepo.findById(TARGET)).thenReturn(Optional.empty());
    UpdateUserRequest req =
        new UpdateUserRequest("Ana", "Ana", "+5511999999999", null, "ana@x.com", null, null);
    assertThatThrownBy(() -> service.updateUser(ACTOR, TARGET, req))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("USER_NOT_FOUND");
  }

  @Test
  void getUserDetail_returnsFieldsAndEmailAndUnitCode() {
    UUID unitId = UUID.randomUUID();
    User u = mock(User.class);
    when(u.getId()).thenReturn(TARGET);
    when(u.getFullName()).thenReturn("Ana Lima");
    when(u.getGreetingName()).thenReturn("Ana");
    when(u.getPhone()).thenReturn("+5511999999999");
    when(u.getUnitId()).thenReturn(unitId);
    when(u.getGender()).thenReturn(Gender.FEMALE);
    when(u.getBirthDate()).thenReturn(LocalDate.of(1990, 1, 2));
    when(u.getStatus()).thenReturn(UserStatus.ACTIVE);
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));
    UserEmail e = mock(UserEmail.class);
    when(e.getEmail()).thenReturn("ana@x.com");
    when(emailRepo.findPrimaryByUserId(TARGET)).thenReturn(Optional.of(e));
    Unit unit = mock(Unit.class);
    when(unit.getCode()).thenReturn("101A");
    when(unitRepo.findById(unitId)).thenReturn(Optional.of(unit));

    when(u.isMustChangePassword()).thenReturn(true);
    UserDetail d = service.getUserDetail(TARGET);

    assertThat(d.pendingPassword()).isTrue();
    assertThat(d.fullName()).isEqualTo("Ana Lima");
    assertThat(d.email()).isEqualTo("ana@x.com");
    assertThat(d.unitCode()).isEqualTo("101A");
    assertThat(d.gender()).isEqualTo("FEMALE");
    assertThat(d.birthDate()).isEqualTo(LocalDate.of(1990, 1, 2));
  }

  // ===== reenviar convite =====

  @Test
  void resendInvite_pendingUser_issuesInviteAndReturnsMaskedPhone() {
    User u = activeUser();
    when(u.isMustChangePassword()).thenReturn(true);
    when(u.getPhone()).thenReturn("+5511999994321");
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));

    var out = service.resendInvite(ACTOR, TARGET);

    assertThat(out.inviteSentTo()).isEqualTo("•••• 4321");
    verify(passwordResetService).issueInvite(u);
  }

  @Test
  void resendInvite_userAlreadyCreatedPassword_throwsNotPending() {
    User u = activeUser();
    when(u.isMustChangePassword()).thenReturn(false);
    when(userRepo.findById(TARGET)).thenReturn(Optional.of(u));

    assertThatThrownBy(() -> service.resendInvite(ACTOR, TARGET))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("INVITE_NOT_PENDING");
    verify(passwordResetService, never()).issueInvite(any());
  }

  @Test
  void resendInvite_userNotFound_throws() {
    when(userRepo.findById(TARGET)).thenReturn(Optional.empty());

    assertThatThrownBy(() -> service.resendInvite(ACTOR, TARGET))
        .isInstanceOf(AccessException.class)
        .extracting("code")
        .isEqualTo("USER_NOT_FOUND");
    verify(passwordResetService, never()).issueInvite(any());
  }
}
