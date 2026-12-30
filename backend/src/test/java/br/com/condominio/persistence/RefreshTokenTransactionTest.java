package br.com.condominio.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.auth.RefreshTokenRotatedException;
import br.com.condominio.feature.auth.RefreshTokenService;
import br.com.condominio.feature.role.PermissionResolver;
import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Renovação de sessão com commit e rollback de verdade: com repositório simulado não dá para ver se
 * a revogação sobrevive à exceção. Usa Testcontainers ou, onde ele não funciona, um Postgres
 * descartável informado em {@code TEST_POSTGRES_URL}.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({AuthService.class, RefreshTokenService.class, JwtProperties.class, Clock.class})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@EnabledIf("postgresAvailable")
class RefreshTokenTransactionTest {

  private static final String URL = System.getenv("TEST_POSTGRES_URL");

  static boolean postgresAvailable() {
    return URL != null || DockerClientFactory.instance().isDockerAvailable();
  }

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry r) {
    if (URL != null) {
      r.add("spring.datasource.url", () -> URL);
    } else {
      PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
      postgres.start();
      r.add("spring.datasource.url", postgres::getJdbcUrl);
      r.add("spring.datasource.username", postgres::getUsername);
      r.add("spring.datasource.password", postgres::getPassword);
    }
    r.add("spring.jpa.hibernate.ddl-auto", () -> "none");
  }

  @Autowired private AuthService auth;
  @Autowired private RefreshTokenService tokens;
  @Autowired private JdbcTemplate jdbc;
  @MockBean private PasswordEncoder passwordEncoder;
  @MockBean private JwtService jwtService;
  @MockBean private LoginAttemptTracker attempts;
  @MockBean private PermissionResolver permissions;

  private UUID userId;

  @BeforeEach
  void setUp() {
    userId = jdbc.queryForObject("SELECT user_id FROM user_email LIMIT 1", UUID.class);
    jdbc.update("UPDATE refresh_token SET revoked = true, revoked_reason = 'logout'");
  }

  @Test
  void reusoForaDaJanela_derrubaAFamiliaDeVerdade() {
    String stolen = tokens.issueNew(userId, true).rawToken();
    String current = auth.refresh(stolen).refreshToken();
    ageRotations(11);

    assertThatThrownBy(() -> auth.refresh(stolen))
        .isInstanceOf(SecurityException.class)
        .isNotInstanceOf(RefreshTokenRotatedException.class);

    assertThat(activeTokens()).isZero();
    assertThatThrownBy(() -> auth.refresh(current)).isInstanceOf(SecurityException.class);
  }

  @Test
  void reusoDentroDaJanela_eOutraAba_naoDerrubaAFamilia() {
    String old = tokens.issueNew(userId, true).rawToken();
    String current = auth.refresh(old).refreshToken();

    assertThatThrownBy(() -> auth.refresh(old)).isInstanceOf(RefreshTokenRotatedException.class);

    assertThat(activeTokens()).isOne();
    assertThat(auth.refresh(current).refreshToken()).isNotBlank();
  }

  @Test
  void tokenEncerradoPorLogout_naoGanhaTolerancia() {
    String raw = tokens.issueNew(userId, true).rawToken();
    tokens.revokeAllForUser(userId, "logout");

    assertThatThrownBy(() -> auth.refresh(raw))
        .isInstanceOf(SecurityException.class)
        .isNotInstanceOf(RefreshTokenRotatedException.class);
  }

  @Test
  void duasRenovacoesSimultaneas_umaVence_eASessaoContinua() throws Exception {
    ExecutorService pool = Executors.newFixedThreadPool(2);
    try {
      for (int round = 0; round < 20; round++) {
        String raw = tokens.issueNew(userId, true).rawToken();
        CyclicBarrier start = new CyclicBarrier(2);
        Callable<String> tab =
            () -> {
              start.await();
              try {
                return auth.refresh(raw).refreshToken();
              } catch (RefreshTokenRotatedException e) {
                return null;
              }
            };
        List<Future<String>> results = List.of(pool.submit(tab), pool.submit(tab));
        String a = results.get(0).get();
        String b = results.get(1).get();

        assertThat(a == null).as("exatamente uma aba renova").isNotEqualTo(b == null);
        assertThat(auth.refresh(a != null ? a : b).refreshToken()).isNotBlank();
        tokens.revokeAllForUser(userId, "logout");
      }
    } finally {
      pool.shutdownNow();
    }
  }

  @Test
  void sairDuranteUmaRenovacao_naoDeixaTokenVivo() throws Exception {
    ExecutorService pool = Executors.newFixedThreadPool(2);
    try {
      for (int round = 0; round < 40; round++) {
        String raw = tokens.issueNew(userId, true).rawToken();
        CyclicBarrier start = new CyclicBarrier(2);
        Future<?> refresh =
            pool.submit(
                () -> {
                  start.await();
                  try {
                    auth.refresh(raw);
                  } catch (SecurityException e) {
                    // o logout chegou antes
                  }
                  return null;
                });
        Future<?> logout =
            pool.submit(
                () -> {
                  start.await();
                  auth.logout(userId);
                  return null;
                });
        refresh.get();
        logout.get();
        assertThat(activeTokens()).isZero();
      }
    } finally {
      pool.shutdownNow();
    }
  }

  @Test
  void inicioDaSessao_sobreviveAsRotacoes_eSessaoAntigaPassaAContarDaRenovacao() {
    RefreshTokenService.IssuedToken first = tokens.issueNew(userId, true);
    jdbc.update(
        "UPDATE refresh_token SET session_started_at = now() - interval '80 days'"
            + " WHERE token_family = ?",
        first.sessionId());
    RefreshTokenService.IssuedToken second = tokens.rotate(first.rawToken());
    assertThat(second.cookieMaxAge()).isBetween(days(9), days(10));
    assertThat(tokens.rotate(second.rawToken()).cookieMaxAge()).isBetween(days(9), days(10));

    RefreshTokenService.IssuedToken legacy = tokens.issueNew(userId, true);
    jdbc.update(
        "UPDATE refresh_token SET session_started_at = NULL WHERE token_family = ?",
        legacy.sessionId());
    tokens.rotate(legacy.rawToken());
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM refresh_token WHERE token_family = ? AND NOT revoked"
                    + " AND session_started_at > now() - interval '1 minute'",
                Integer.class,
                legacy.sessionId()))
        .isOne();
  }

  @Test
  void logoutPeloCookie_encerraTodasAsSessoes_masTokenVelhoNaoServe() {
    String phone = tokens.issueNew(userId, true).rawToken();
    String current = auth.refresh(phone).refreshToken();
    tokens.issueNew(userId, false);
    ageRotations(11);

    auth.logoutByRefreshToken(phone);
    auth.logoutByRefreshToken("desconhecido");
    assertThat(activeTokens()).isEqualTo(2);

    auth.logoutByRefreshToken(current);
    assertThat(activeTokens()).isZero();
  }

  private static java.time.Duration days(int n) {
    return java.time.Duration.ofDays(n);
  }

  private void ageRotations(int seconds) {
    jdbc.update(
        "UPDATE refresh_token SET revoked_at = revoked_at - make_interval(secs => ?)"
            + " WHERE user_id = ? AND revoked_reason = 'rotation'",
        seconds,
        userId);
  }

  private int activeTokens() {
    return jdbc.queryForObject(
        "SELECT count(*) FROM refresh_token WHERE user_id = ? AND NOT revoked",
        Integer.class,
        userId);
  }
}
