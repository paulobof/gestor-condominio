package br.com.condominio.feature.auth;

import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.time.Clock;
import jakarta.transaction.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Sessões (famílias de refresh token). Toda renovação e todo encerramento começam pela trava do
 * usuário ({@link UserRepository#lockSessions}); sem ela, um encerramento simultâneo a uma
 * renovação não enxerga o token recém-criado e a sessão sobrevive.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RefreshTokenService {

  private final RefreshTokenRepository repo;
  private final UserRepository userRepo;
  private final JwtProperties jwtProps;
  private final Clock clock;
  private final SecureRandom secureRandom = new SecureRandom();

  /**
   * Issue a new refresh token for the user (new family), recording the "remember me" choice. Quem
   * chama já deve ter a trava do usuário e ter conferido a conta depois dela.
   */
  @Transactional
  public IssuedToken issueNew(UUID userId, boolean rememberMe) {
    return issueIntoFamily(userId, UUID.randomUUID(), rememberMe, clock.now());
  }

  /**
   * Rotate the given token, returning a new one that keeps the original "remember me" choice.
   * Detects replay → revoke family. A token rotated moments ago is just another tab renewing at the
   * same time: refused, but the family stays.
   */
  @Transactional(dontRollbackOn = RefreshTokenReusedException.class)
  public IssuedToken rotate(String rawToken) {
    RefreshToken existing =
        findLocked(rawToken).orElseThrow(() -> new SecurityException("Unknown refresh token"));
    Instant now = clock.now();
    // Sessão anterior ao teto absoluto: passa a contar desta renovação.
    Instant startedAt =
        existing.getSessionStartedAt() == null ? now : existing.getSessionStartedAt();
    if (existing.getExpiresAt().isBefore(now) || !sessionLimit(startedAt).isAfter(now)) {
      throw new SecurityException("Refresh token expired");
    }
    int revoked = repo.revokeIfActive(existing.getId(), "rotation");
    if (revoked == 0) {
      if (wasJustRotated(existing)) throw new RefreshTokenRotatedException();
      // Token already used → replay attack. Revoke entire family.
      int familyCount = repo.revokeFamily(existing.getTokenFamily(), "replay-detected");
      log.warn(
          "Refresh token replay detected for user {}, revoked {} tokens in family {}",
          existing.getUserId(),
          familyCount,
          existing.getTokenFamily());
      throw new RefreshTokenReusedException();
    }
    return issueIntoFamily(
        existing.getUserId(), existing.getTokenFamily(), existing.getRememberMe(), startedAt);
  }

  /**
   * Encerra todas as sessões do dono do cookie. Só vale token em uso (ou trocado neste instante):
   * um token antigo, vazado, não pode servir para derrubar a pessoa.
   */
  @Transactional
  public void revokeAllByToken(String rawToken, String reason) {
    findLocked(rawToken)
        .filter(t -> !t.getExpiresAt().isBefore(clock.now()))
        .filter(t -> !t.isRevoked() || wasJustRotated(t))
        .ifPresent(t -> revokeAllForUser(t.getUserId(), reason));
  }

  @Transactional
  public void revokeAllForUser(UUID userId, String reason) {
    userRepo.lockSessions(userId);
    repo.revokeAllByUserId(userId, reason);
  }

  /** Encerra as outras sessões; sem saber qual é a atual, encerra todas (lado seguro). */
  @Transactional
  public void revokeOtherSessions(UUID userId, UUID currentSessionId, String reason) {
    if (currentSessionId == null) {
      revokeAllForUser(userId, reason);
    } else {
      userRepo.lockSessions(userId);
      repo.revokeOthersByUserId(userId, currentSessionId, reason);
    }
  }

  /** Trava o dono do token e só então o lê: o estado devolvido não muda até o fim da transação. */
  private Optional<RefreshToken> findLocked(String rawToken) {
    String hash = sha256(rawToken);
    return repo.findUserIdByTokenHash(hash)
        .flatMap(userRepo::lockSessions)
        .flatMap(owner -> repo.findByTokenHash(hash));
  }

  private boolean wasJustRotated(RefreshToken token) {
    return repo.wasRotatedWithin(
        token.getId(), jwtProps.getRefreshRotationGrace().toMillis() / 1000.0);
  }

  private Instant sessionLimit(Instant startedAt) {
    return startedAt.plus(jwtProps.getSessionMaxLifetime());
  }

  private IssuedToken issueIntoFamily(
      UUID userId, UUID family, Boolean rememberMe, Instant startedAt) {
    byte[] bytes = new byte[32];
    secureRandom.nextBytes(bytes);
    String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    String hash = sha256(rawToken);
    Instant now = clock.now();
    Instant expiresAt = now.plus(ttlFor(rememberMe));
    if (expiresAt.isAfter(sessionLimit(startedAt))) expiresAt = sessionLimit(startedAt);
    repo.save(RefreshToken.create(userId, hash, family, expiresAt, rememberMe, startedAt));
    boolean sessionCookie = Boolean.FALSE.equals(rememberMe);
    return new IssuedToken(
        userId,
        rawToken,
        expiresAt,
        family,
        sessionCookie ? null : Duration.between(now, expiresAt));
  }

  private Duration ttlFor(Boolean rememberMe) {
    if (rememberMe == null) return jwtProps.getRefreshTtl();
    return rememberMe ? jwtProps.getRememberRefreshTtl() : jwtProps.getSessionRefreshTtl();
  }

  static String sha256(String input) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] out = md.digest(input.getBytes(StandardCharsets.UTF_8));
      return Base64.getEncoder().encodeToString(out);
    } catch (Exception e) {
      throw new IllegalStateException("SHA-256 unavailable", e);
    }
  }

  /**
   * @param sessionId família do token: identifica a sessão ao longo das rotações
   * @param cookieMaxAge validade do cookie; {@code null} = cookie de sessão
   */
  public record IssuedToken(
      UUID userId, String rawToken, Instant expiresAt, UUID sessionId, Duration cookieMaxAge) {}
}
