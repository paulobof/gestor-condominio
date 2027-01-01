package br.com.condominio.feature.auth;

import br.com.condominio.feature.auth.dto.AuthenticatedUserView;
import br.com.condominio.feature.role.PermissionResolver;
import br.com.condominio.feature.role.RoleName;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.security.JwtService;
import jakarta.transaction.Transactional;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

  private final UserEmailRepository emailRepo;
  private final UserRepository userRepo;
  private final PasswordEncoder passwordEncoder;
  private final JwtService jwtService;
  private final RefreshTokenService refreshTokenService;
  private final LoginAttemptTracker attemptTracker;
  private final PermissionResolver permissionResolver;

  @Transactional
  public LoginResult login(String email, String password, boolean rememberMe) {
    UserEmail userEmail = emailRepo.findActiveByEmailIgnoreCase(email).orElse(null);
    if (userEmail == null) {
      log.info("Login failure for email (not found)");
      throw new BadCredentialsException("Invalid credentials");
    }
    User user = userRepo.findById(userEmail.getUserId()).orElse(null);
    if (user == null) {
      throw new BadCredentialsException("Invalid credentials");
    }
    if (attemptTracker.isLocked(user.getId())) {
      log.warn("Login locked for userId={}", user.getId());
      throw new BadCredentialsException("Account temporarily locked");
    }
    // A senha é conferida antes do status: só quem prova que é o dono fica sabendo que o cadastro
    // está pendente ou foi recusado. Senha errada recebe sempre a mesma resposta genérica.
    if (!passwordEncoder.matches(password, user.getPasswordHash())) {
      attemptTracker.recordFailure(user.getId());
      throw new BadCredentialsException("Invalid credentials");
    }
    if (user.getStatus() != UserStatus.ACTIVE) {
      log.info("Login rejected for userId={} status={}", user.getId(), user.getStatus());
      throw switch (user.getStatus()) {
        case PENDING_APPROVAL -> AccountNotActiveException.pending();
        case REJECTED -> AccountNotActiveException.rejected(user.getRejectionReason());
        default -> new BadCredentialsException("Account not active");
      };
    }
    // A senha é conferida sem trava (é lento e aberto ao público). Se ela foi trocada ou a conta
    // removida nesse meio-tempo, as sessões já foram encerradas e esta não pode nascer.
    userRepo.lockSessions(user.getId());
    if (!userRepo.existsByIdAndStatusAndPasswordHash(
        user.getId(), UserStatus.ACTIVE, user.getPasswordHash())) {
      log.info("Login rejected for userId={} reason=changed_meanwhile", user.getId());
      throw new BadCredentialsException("Invalid credentials");
    }
    return openSession(user, userEmail, rememberMe);
  }

  /**
   * Abre a sessão de quem já provou a identidade por outro meio (biometria). Vale a mesma régua do
   * login com senha: conta existente, ativa e sem bloqueio por tentativas.
   */
  @Transactional
  public LoginResult loginVerified(UUID userId, boolean rememberMe) {
    userRepo.lockSessions(userId);
    User user = userRepo.findById(userId).orElse(null);
    if (user == null || user.getStatus() != UserStatus.ACTIVE || attemptTracker.isLocked(userId)) {
      log.info("Verified login rejected for userId={}", userId);
      throw new BadCredentialsException("Account not available");
    }
    return openSession(user, primaryEmail(userId), rememberMe);
  }

  @Transactional(dontRollbackOn = RefreshTokenReusedException.class)
  public LoginResult refresh(String rawRefreshToken) {
    RefreshTokenService.IssuedToken rotated = refreshTokenService.rotate(rawRefreshToken);
    // Conta removida ou desativada não renova, ainda que o refresh token esteja válido.
    User user =
        userRepo
            .findById(rotated.userId())
            .filter(u -> u.getStatus() == UserStatus.ACTIVE)
            .orElseThrow(() -> new SecurityException("User not active"));
    user.recordLogin(Instant.now());
    UserEmail primary = primaryEmail(user.getId());
    return buildLoginResult(user, primary, rotated);
  }

  public AuthenticatedUserView me(UUID userId) {
    User user = userRepo.findById(userId).orElseThrow();
    UserEmail primary = primaryEmail(userId);
    List<RoleName> roleNames = permissionResolver.roles(userId);
    return new AuthenticatedUserView(
        user.getId(),
        user.getFullName(),
        user.getGreetingName(),
        primary.getEmail(),
        user.getUnitId(),
        user.isUnitMaster(),
        roleNames.stream().map(Enum::name).toList(),
        permissionResolver.effectivePermissions(userId).stream().toList(),
        user.isMustChangePassword());
  }

  public void logout(UUID userId) {
    refreshTokenService.revokeAllForUser(userId, "logout");
  }

  /** Sair com o access token já vencido: quem identifica a pessoa é o cookie de refresh. */
  public void logoutByRefreshToken(String rawRefreshToken) {
    refreshTokenService.revokeAllByToken(rawRefreshToken, "logout");
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Internal helpers
  // ──────────────────────────────────────────────────────────────────────────

  private LoginResult openSession(User user, UserEmail email, boolean rememberMe) {
    attemptTracker.recordSuccess(user.getId());
    user.recordLogin(Instant.now());
    return buildLoginResult(user, email, refreshTokenService.issueNew(user.getId(), rememberMe));
  }

  private LoginResult buildLoginResult(
      User user, UserEmail primaryEmail, RefreshTokenService.IssuedToken issued) {
    List<RoleName> roleNames = permissionResolver.roles(user.getId());
    List<String> roles = roleNames.stream().map(Enum::name).toList();
    List<String> authorities =
        permissionResolver.effectivePermissions(user.getId()).stream().toList();
    String accessToken =
        jwtService.signAccessToken(
            user.getId(),
            roles,
            authorities,
            user.getUnitId(),
            user.isUnitMaster(),
            issued.sessionId());
    AuthenticatedUserView view =
        new AuthenticatedUserView(
            user.getId(),
            user.getFullName(),
            user.getGreetingName(),
            primaryEmail.getEmail(),
            user.getUnitId(),
            user.isUnitMaster(),
            roles,
            authorities,
            user.isMustChangePassword());
    return new LoginResult(accessToken, issued.rawToken(), issued.cookieMaxAge(), view);
  }

  private UserEmail primaryEmail(UUID userId) {
    return emailRepo.findByUserId(userId).stream()
        .filter(UserEmail::isPrimary)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("No primary email for userId=" + userId));
  }

  /**
   * @param refreshCookieMaxAge validade do cookie; {@code null} = cookie de sessão
   */
  public record LoginResult(
      String accessToken,
      String refreshToken,
      Duration refreshCookieMaxAge,
      AuthenticatedUserView user) {}
}
