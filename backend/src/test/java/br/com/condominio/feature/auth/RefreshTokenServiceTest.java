package br.com.condominio.feature.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

/** A escolha "Permanecer conectado" vive no servidor: define a validade e sobrevive à rotação. */
class RefreshTokenServiceTest {

  private static final Instant NOW = Instant.parse("2026-12-30T12:00:00Z");

  private final UUID userId = UUID.randomUUID();
  private RefreshTokenRepository repo;
  private RefreshTokenService service;

  @BeforeEach
  void setUp() {
    repo = mock(RefreshTokenRepository.class);
    Clock clock = mock(Clock.class);
    when(clock.now()).thenReturn(NOW);
    service = new RefreshTokenService(repo, new JwtProperties(), clock);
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

  private RefreshToken existing(Boolean rememberMe, Instant expiresAt) {
    String hash = RefreshTokenService.sha256("raw");
    RefreshToken t =
        RefreshToken.create(userId, hash, UUID.randomUUID(), expiresAt, rememberMe, null);
    ReflectionTestUtils.setField(t, "id", UUID.randomUUID());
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
