package br.com.condominio.feature.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.role.PermissionResolver;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.security.JwtService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

class AuthServiceTest {

  private final UUID userId = UUID.randomUUID();
  private final UUID sessionId = UUID.randomUUID();
  private UserEmailRepository emailRepo;
  private UserRepository userRepo;
  private PasswordEncoder encoder;
  private JwtService jwtService;
  private RefreshTokenService refreshTokens;
  private LoginAttemptTracker attempts;
  private AuthService service;
  private User user;

  @BeforeEach
  void setUp() {
    emailRepo = mock(UserEmailRepository.class);
    userRepo = mock(UserRepository.class);
    encoder = mock(PasswordEncoder.class);
    jwtService = mock(JwtService.class);
    refreshTokens = mock(RefreshTokenService.class);
    attempts = mock(LoginAttemptTracker.class);
    PermissionResolver permissions = mock(PermissionResolver.class);
    when(permissions.roles(userId)).thenReturn(List.of());
    when(permissions.effectivePermissions(userId)).thenReturn(Set.of());
    service =
        new AuthService(
            emailRepo, userRepo, encoder, jwtService, refreshTokens, attempts, permissions);

    user = User.newActiveByAdmin(null, "Ana", "+5511999999999", "HASH", (short) 1);
    ReflectionTestUtils.setField(user, "id", userId);
    UserEmail email = UserEmail.primary(userId, "ana@x.com");
    when(userRepo.findById(userId)).thenReturn(Optional.of(user));
    when(emailRepo.findActiveByEmailIgnoreCase("ana@x.com")).thenReturn(Optional.of(email));
    when(emailRepo.findByUserId(userId)).thenReturn(List.of(email));
    when(encoder.matches("certa", "HASH")).thenReturn(true);
    when(userRepo.existsByIdAndStatusAndPasswordHash(userId, UserStatus.ACTIVE, "HASH"))
        .thenReturn(true);
    when(refreshTokens.issueNew(eq(userId), anyBoolean()))
        .thenAnswer(i -> issued(i.getArgument(1, Boolean.class) ? Duration.ofDays(30) : null));
    when(jwtService.signAccessToken(any(), any(), any(), any(), anyBoolean(), eq(sessionId)))
        .thenReturn("access");
  }

  private RefreshTokenService.IssuedToken issued(Duration maxAge) {
    return new RefreshTokenService.IssuedToken(
        userId, "raw", Instant.now().plusSeconds(60), sessionId, maxAge);
  }

  @Test
  void login_repassaAEscolhaDePermanecerConectado() {
    assertThat(service.login("ana@x.com", "certa", true).refreshCookieMaxAge())
        .isEqualTo(Duration.ofDays(30));
    assertThat(service.login("ana@x.com", "certa", false).refreshCookieMaxAge()).isNull();
  }

  @Test
  void login_amarraOAccessTokenASessao() {
    assertThat(service.login("ana@x.com", "certa", false).accessToken()).isEqualTo("access");
  }

  @Test
  void login_senhaErrada_contaTentativa() {
    assertThatThrownBy(() -> service.login("ana@x.com", "errada", true))
        .isInstanceOf(BadCredentialsException.class);
    verify(attempts).recordFailure(userId);
    verifyNoInteractions(refreshTokens);
  }

  // ===== cadastro não ativo: só diz o motivo depois que a senha confere =====

  @Test
  void login_cadastroPendente_senhaCerta_avisaQueAguardaAprovacao() {
    ReflectionTestUtils.setField(user, "status", UserStatus.PENDING_APPROVAL);

    assertThatThrownBy(() -> service.login("ana@x.com", "certa", true))
        .isInstanceOfSatisfying(
            AccountNotActiveException.class,
            e -> {
              assertThat(e.getCode()).isEqualTo("ACCOUNT_PENDING");
              assertThat(e.getReason()).isNull();
            });
    verify(attempts, never()).recordFailure(userId);
    verifyNoInteractions(refreshTokens);
  }

  @Test
  void login_cadastroRecusado_senhaCerta_devolveOMotivo() {
    ReflectionTestUtils.setField(user, "status", UserStatus.REJECTED);
    ReflectionTestUtils.setField(user, "rejectionReason", "Não reconheço esta pessoa");

    assertThatThrownBy(() -> service.login("ana@x.com", "certa", true))
        .isInstanceOfSatisfying(
            AccountNotActiveException.class,
            e -> {
              assertThat(e.getCode()).isEqualTo("ACCOUNT_REJECTED");
              assertThat(e.getReason()).isEqualTo("Não reconheço esta pessoa");
            });
    verifyNoInteractions(refreshTokens);
  }

  @Test
  void login_cadastroNaoAtivo_senhaErrada_continuaGenerico() {
    for (UserStatus s : List.of(UserStatus.PENDING_APPROVAL, UserStatus.REJECTED)) {
      ReflectionTestUtils.setField(user, "status", s);
      assertThatThrownBy(() -> service.login("ana@x.com", "errada", true))
          .isExactlyInstanceOf(BadCredentialsException.class);
    }
    verify(attempts, times(2)).recordFailure(userId);
  }

  @Test
  void login_contaDesativadaOuRemovida_senhaCerta_continuaGenerico() {
    for (UserStatus s : List.of(UserStatus.DISABLED, UserStatus.ANONYMIZED)) {
      ReflectionTestUtils.setField(user, "status", s);
      assertThatThrownBy(() -> service.login("ana@x.com", "certa", true))
          .isExactlyInstanceOf(BadCredentialsException.class);
    }
    verifyNoInteractions(refreshTokens);
  }

  @Test
  void login_contaBloqueada_naoRevelaStatusNemComSenhaCerta() {
    ReflectionTestUtils.setField(user, "status", UserStatus.PENDING_APPROVAL);
    when(attempts.isLocked(userId)).thenReturn(true);

    assertThatThrownBy(() -> service.login("ana@x.com", "certa", true))
        .isExactlyInstanceOf(BadCredentialsException.class);
  }

  @Test
  void login_senhaTrocadaEnquantoConferia_eRecusado() {
    when(userRepo.existsByIdAndStatusAndPasswordHash(userId, UserStatus.ACTIVE, "HASH"))
        .thenReturn(false);

    assertThatThrownBy(() -> service.login("ana@x.com", "certa", true))
        .isInstanceOf(BadCredentialsException.class);
    verifyNoInteractions(refreshTokens);
  }

  @Test
  void refresh_usuarioRemovido_naoRenova() {
    when(refreshTokens.rotate("raw")).thenReturn(issued(null));
    when(userRepo.findById(userId)).thenReturn(Optional.empty());

    assertThatThrownBy(() -> service.refresh("raw")).isInstanceOf(SecurityException.class);
  }

  @Test
  void refresh_usuarioNaoAtivo_naoRenova() {
    when(refreshTokens.rotate("raw")).thenReturn(issued(null));
    ReflectionTestUtils.setField(user, "status", UserStatus.DISABLED);

    assertThatThrownBy(() -> service.refresh("raw")).isInstanceOf(SecurityException.class);
  }

  // ===== entrada já verificada (biometria): mesma sessão, mesmos bloqueios =====

  @Test
  void loginVerified_abreAMesmaSessaoDoLoginComSenha() {
    ReflectionTestUtils.setField(user, "mustChangePassword", true);

    AuthService.LoginResult byPassword = service.login("ana@x.com", "certa", true);
    AuthService.LoginResult byPasskey = service.loginVerified(userId, true);

    assertThat(byPasskey).isEqualTo(byPassword);
    assertThat(byPasskey.user().mustChangePassword()).isTrue();
    assertThat(user.getLastLoginAt()).isNotNull();
  }

  @Test
  void loginVerified_contaRemovidaInativaOuBloqueada_eRecusada() {
    when(attempts.isLocked(userId)).thenReturn(true);
    assertVerifiedLoginRejected();

    when(attempts.isLocked(userId)).thenReturn(false);
    for (UserStatus s : UserStatus.values()) {
      if (s == UserStatus.ACTIVE) continue;
      ReflectionTestUtils.setField(user, "status", s);
      assertVerifiedLoginRejected();
    }

    when(userRepo.findById(userId)).thenReturn(Optional.empty());
    assertVerifiedLoginRejected();
    verifyNoInteractions(refreshTokens);
  }

  private void assertVerifiedLoginRejected() {
    assertThatThrownBy(() -> service.loginVerified(userId, true))
        .isInstanceOf(BadCredentialsException.class);
  }
}
