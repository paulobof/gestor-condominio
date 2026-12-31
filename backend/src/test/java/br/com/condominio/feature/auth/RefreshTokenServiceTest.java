package br.com.condominio.feature.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.test.util.ReflectionTestUtils;

/** A escolha "Permanecer conectado" vive no servidor: define a validade e sobrevive à rotação. */
class RefreshTokenServiceTest {

  private static final Instant NOW = Instant.parse("2026-12-30T12:00:00Z");

  private final UUID userId = UUID.randomUUID();
  private RefreshTokenRepository repo;
  private UserRepository userRepo;
  private RefreshTokenService service;

  @BeforeEach
  void setUp() {
    repo = mock(RefreshTokenRepository.class);
    userRepo = mock(UserRepository.class);
    when(userRepo.lockSessions(userId)).thenReturn(Optional.of(userId));
    Clock clock = mock(Clock.class);
    when(clock.now()).thenReturn(NOW);
    service = new RefreshTokenService(repo, userRepo, new JwtProperties(), clock);
  }

  @Test
  void semPermanecerConectado_validadeCurta_eCookieDeSessao() {
    RefreshTokenService.IssuedToken issued = service.issueNew(userId, false);

    assertThat(issued.expiresAt()).isEqualTo(NOW.plus(Duration.ofHours(12)));
    assertThat(issued.cookieMaxAge()).isNull();
    assertThat(saved().getRememberMe()).isFalse();
  }

  @Test
  void permanecerConectado_trintaDias_eCookiePersistente() {
    RefreshTokenService.IssuedToken issued = service.issueNew(userId, true);

    assertThat(issued.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(30)));
    assertThat(issued.cookieMaxAge()).isEqualTo(Duration.ofDays(30));
    assertThat(saved().getRememberMe()).isTrue();
  }

  @Test
  void rotacao_preservaAEscolhaEAFamilia() {
    RefreshToken remembered = existing(true, NOW.plusSeconds(60));
    RefreshTokenService.IssuedToken a = service.rotate("raw");
    assertThat(a.cookieMaxAge()).isEqualTo(Duration.ofDays(30));
    assertThat(a.sessionId()).isEqualTo(remembered.getTokenFamily());

    existing(false, NOW.plusSeconds(60));
    RefreshTokenService.IssuedToken b = service.rotate("raw");
    assertThat(b.cookieMaxAge()).isNull();
    assertThat(b.expiresAt()).isEqualTo(NOW.plus(Duration.ofHours(12)));
  }

  @Test
  void sessaoAnteriorAoRecurso_continuaComoEra_seteDiasPersistente() {
    existing(null, NOW.plusSeconds(60));

    RefreshTokenService.IssuedToken issued = service.rotate("raw");

    assertThat(issued.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
    assertThat(issued.cookieMaxAge()).isEqualTo(Duration.ofDays(7));
    assertThat(saved().getRememberMe()).isNull();
  }

  @Test
  void servidorRecusaTokenVencido_mesmoQueOCookieExista() {
    existing(false, NOW.minusSeconds(1));

    assertThatThrownBy(() -> service.rotate("raw")).isInstanceOf(SecurityException.class);
    verify(repo, never()).save(any());
  }

  @Test
  void tokenReutilizado_eRecusado() {
    RefreshToken t = existing(true, NOW.plusSeconds(60));
    when(repo.revokeIfActive(t.getId(), "rotation")).thenReturn(0);

    assertThatThrownBy(() -> service.rotate("raw")).isInstanceOf(SecurityException.class);
    verify(repo).revokeFamily(t.getTokenFamily(), "replay-detected");
    verify(repo, never()).save(any());
  }

  @Test
  void tetoAbsoluto_limitaValidadeECookie_eDepoisDeleExigeLogin() {
    RefreshToken t = existing(true, NOW.plusSeconds(60));
    ReflectionTestUtils.setField(t, "sessionStartedAt", NOW.minus(Duration.ofDays(85)));
    RefreshTokenService.IssuedToken issued = service.rotate("raw");
    assertThat(issued.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(5)));
    assertThat(issued.cookieMaxAge()).isEqualTo(Duration.ofDays(5));
    assertThat(saved().getSessionStartedAt()).isEqualTo(NOW.minus(Duration.ofDays(85)));

    ReflectionTestUtils.setField(t, "sessionStartedAt", NOW.minus(Duration.ofDays(90)));
    assertThatThrownBy(() -> service.rotate("raw")).hasMessageContaining("expired");
  }

  @Test
  void todaOperacao_travaOUsuarioAntesDeLerOuRevogar() {
    RefreshToken t = existing(true, NOW.plusSeconds(60));
    UUID other = UUID.randomUUID();

    service.rotate("raw");
    service.revokeAllByToken("raw", "logout");
    service.revokeAllForUser(userId, "logout");
    service.revokeOtherSessions(userId, other, "password_change");

    InOrder order = inOrder(userRepo, repo);
    order.verify(userRepo).lockSessions(userId);
    order.verify(repo).findByTokenHash(t.getTokenHash());
    order.verify(repo).revokeIfActive(t.getId(), "rotation");
    order.verify(userRepo).lockSessions(userId);
    order.verify(repo).findByTokenHash(t.getTokenHash());
    order.verify(repo).revokeAllByUserId(userId, "logout");
    order.verify(userRepo).lockSessions(userId);
    order.verify(repo).revokeAllByUserId(userId, "logout");
    order.verify(userRepo).lockSessions(userId);
    order.verify(repo).revokeOthersByUserId(userId, other, "password_change");
  }

  private RefreshToken existing(Boolean rememberMe, Instant expiresAt) {
    String hash = RefreshTokenService.sha256("raw");
    RefreshToken t =
        RefreshToken.create(userId, hash, UUID.randomUUID(), expiresAt, rememberMe, null);
    ReflectionTestUtils.setField(t, "id", UUID.randomUUID());
    when(repo.findUserIdByTokenHash(hash)).thenReturn(Optional.of(userId));
    when(repo.findByTokenHash(hash)).thenReturn(Optional.of(t));
    when(repo.revokeIfActive(t.getId(), "rotation")).thenReturn(1);
    return t;
  }

  private RefreshToken saved() {
    ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
    verify(repo, atLeastOnce()).save(captor.capture());
    return captor.getValue();
  }
}
