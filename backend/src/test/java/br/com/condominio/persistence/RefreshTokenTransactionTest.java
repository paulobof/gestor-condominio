package br.com.condominio.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.auth.RefreshTokenReusedException;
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
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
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
    return URL != null || PostgresAvailability.enabled();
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

  @Autowired private PlatformTransactionManager txManager;

  private final ExecutorService other = Executors.newSingleThreadExecutor();
  private UUID userId;
  private String email;

  @BeforeEach
  void setUp() {
    userId = jdbc.queryForObject("SELECT user_id FROM user_email LIMIT 1", UUID.class);
    email =
        jdbc.queryForObject(
            "SELECT email FROM user_email WHERE user_id = ? LIMIT 1", String.class, userId);
    // Sem último acesso, toda entrada/renovação também grava a linha do usuário.
    jdbc.update("UPDATE \"user\" SET status = 'ACTIVE', last_login_at = NULL WHERE id = ?", userId);
    when(passwordEncoder.matches(any(), any())).thenReturn(true);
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

  // ===== corridas com a ordem controlada: a segunda operação chega com a primeira em curso =====

  static Stream<Named<BiConsumer<RefreshTokenTransactionTest, String>>> encerramentosTotais() {
    return Stream.of(
        Named.of("logout", (t, raw) -> t.auth.logout(t.userId)),
        Named.of("logout pelo cookie", (t, raw) -> t.auth.logoutByRefreshToken(raw)),
        Named.of("revokeAllForUser", (t, raw) -> t.tokens.revokeAllForUser(t.userId, "teste")),
        Named.of(
            "outras sessões sem saber a atual",
            (t, raw) -> t.tokens.revokeOtherSessions(t.userId, null, "teste")));
  }

  @ParameterizedTest
  @MethodSource("encerramentosTotais")
  void encerrarTudo_comRenovacaoEmCurso(BiConsumer<RefreshTokenTransactionTest, String> revoke)
      throws Exception {
    String raw = tokens.issueNew(userId, true).rawToken();

    during(() -> auth.refresh(raw), () -> revoke.accept(this, raw)).get(10, TimeUnit.SECONDS);

    assertThat(activeTokens()).isZero();
  }

  @ParameterizedTest
  @MethodSource("encerramentosTotais")
  void encerrarTudo_comDuasRenovacoesEmSequenciaEmCurso(
      BiConsumer<RefreshTokenTransactionTest, String> revoke) throws Exception {
    String raw = tokens.issueNew(userId, true).rawToken();

    during(() -> tokens.rotate(tokens.rotate(raw).rawToken()), () -> revoke.accept(this, raw))
        .get(10, TimeUnit.SECONDS);

    assertThat(activeTokens()).isZero();
  }

  @Test
  void encerrarOutrasSessoes_comRenovacaoDeUmaDelasEmCurso_soMantemAAtual() throws Exception {
    UUID current = tokens.issueNew(userId, true).sessionId();
    String raw = tokens.issueNew(userId, true).rawToken();

    during(
            () -> tokens.rotate(tokens.rotate(raw).rawToken()),
            () -> tokens.revokeOtherSessions(userId, current, "password_change"))
        .get(10, TimeUnit.SECONDS);

    assertThat(
            jdbc.queryForList(
                "SELECT token_family FROM refresh_token WHERE user_id = ? AND NOT revoked",
                UUID.class,
                userId))
        .containsExactly(current);
  }

  @Test
  void reuso_comRenovacaoEmCurso_derrubaTambemOTokenNovo() throws Exception {
    String stolen = tokens.issueNew(userId, true).rawToken();
    String current = auth.refresh(stolen).refreshToken();
    ageRotations(11);

    Future<?> replay = during(() -> auth.refresh(current), () -> auth.refresh(stolen));

    assertThatThrownBy(() -> replay.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(RefreshTokenReusedException.class);
    assertThat(activeTokens()).isZero();
  }

  @Test
  void outraAba_comRenovacaoEmCurso_pedeParaRepetir_eASessaoContinua() throws Exception {
    String raw = tokens.issueNew(userId, true).rawToken();

    Future<?> secondTab = during(() -> auth.refresh(raw), () -> auth.refresh(raw));

    assertThatThrownBy(() -> secondTab.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(RefreshTokenRotatedException.class);
    assertThat(activeTokens()).isOne();
  }

  @Test
  void renovacao_comEncerramentoEmCurso_eRecusada() throws Exception {
    String raw = tokens.issueNew(userId, true).rawToken();

    Future<?> refresh = during(() -> auth.logout(userId), () -> auth.refresh(raw));

    assertThatThrownBy(() -> refresh.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(RefreshTokenReusedException.class);
    assertThat(activeTokens()).isZero();
  }

  @Test
  void encerrarTudo_comEntradaEmCurso_derrubaASessaoNova() throws Exception {
    during(() -> auth.login(email, "senha", true), () -> auth.logout(userId))
        .get(10, TimeUnit.SECONDS);
    assertThat(activeTokens()).isZero();

    during(() -> auth.loginVerified(userId, true), () -> auth.logout(userId))
        .get(10, TimeUnit.SECONDS);
    assertThat(activeTokens()).isZero();
  }

  @Test
  void entradaComSenhaAntiga_duranteATrocaDeSenha_eRecusada() throws Exception {
    Future<?> login =
        during(
            () -> {
              jdbc.update(
                  "UPDATE \"user\" SET password_hash = ? WHERE id = ?",
                  "nova-" + UUID.randomUUID(),
                  userId);
              tokens.revokeAllForUser(userId, "password_reset");
            },
            () -> auth.login(email, "antiga", true));

    assertThatThrownBy(() -> login.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(BadCredentialsException.class);
    assertThat(activeTokens()).isZero();
  }

  @Test
  void entradaPorBiometria_duranteARemocaoDaConta_eRecusada() throws Exception {
    Future<?> login =
        during(
            () -> {
              tokens.revokeAllForUser(userId, "user_deleted");
              jdbc.update("UPDATE \"user\" SET status = 'DISABLED' WHERE id = ?", userId);
            },
            () -> auth.loginVerified(userId, true));

    assertThatThrownBy(() -> login.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(BadCredentialsException.class);
    assertThat(activeTokens()).isZero();
  }

  /** A troca de senha grava o usuário e só depois revoga: não pode travar em cruz com renovação. */
  @Test
  void trocaDeSenhaERenovacao_naoEntramEmDeadlock_emNenhumaOrdem() throws Exception {
    Runnable changePassword =
        () ->
            new TransactionTemplate(txManager)
                .executeWithoutResult(
                    s -> {
                      jdbc.update("UPDATE \"user\" SET updated_at = now() WHERE id = ?", userId);
                      tokens.revokeAllForUser(userId, "password_change");
                    });
    String first = tokens.issueNew(userId, true).rawToken();
    during(() -> auth.refresh(first), changePassword).get(10, TimeUnit.SECONDS);
    assertThat(activeTokens()).isZero();

    jdbc.update("UPDATE \"user\" SET last_login_at = NULL WHERE id = ?", userId);
    String second = tokens.issueNew(userId, true).rawToken();
    Future<?> refresh = during(changePassword, () -> auth.refresh(second));
    assertThatThrownBy(() -> refresh.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(RefreshTokenReusedException.class);
    assertThat(activeTokens()).isZero();
  }

  @Test
  void sairNoMeioDeRenovacoesEncadeadas_encerraACadeia() throws Exception {
    for (int round = 0; round < 20; round++) {
      String raw = tokens.issueNew(userId, true).rawToken();
      CyclicBarrier warm = new CyclicBarrier(2);
      Future<?> chain =
          other.submit(
              () -> {
                String token = auth.refresh(raw).refreshToken();
                warm.await();
                try {
                  while (true) token = auth.refresh(token).refreshToken();
                } catch (SecurityException e) {
                  return null; // a saída encerrou a cadeia
                }
              });
      warm.await(10, TimeUnit.SECONDS);
      auth.logout(userId);
      chain.get(10, TimeUnit.SECONDS);
      assertThat(activeTokens()).isZero();
    }
  }

  @AfterEach
  void stopOther() {
    other.shutdownNow();
  }

  /**
   * Faz {@code first} numa transação e, com ela ainda aberta, dispara {@code second} em outra
   * conexão; só confirma {@code first} quando o Postgres mostra {@code second} parada numa trava.
   */
  private Future<?> during(Runnable first, Runnable second) {
    return new TransactionTemplate(txManager)
        .execute(
            s -> {
              first.run();
              Future<?> running = other.submit(second);
              long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
              while (jdbc.queryForObject(
                      "SELECT count(*) FROM pg_locks WHERE NOT granted", Integer.class)
                  == 0) {
                assertThat(running.isDone()).as("terminou sem esperar a outra operação").isFalse();
                assertThat(System.nanoTime()).as("prazo para esperar").isLessThan(deadline);
              }
              return running;
            });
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
