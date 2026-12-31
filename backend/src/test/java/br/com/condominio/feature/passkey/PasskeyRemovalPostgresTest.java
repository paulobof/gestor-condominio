package br.com.condominio.feature.passkey;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.auth.RefreshTokenService;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.password.PasswordResetProperties;
import br.com.condominio.feature.role.PermissionResolver;
import br.com.condominio.persistence.ConcurrentTransactions;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Remover um aparelho enquanto ele está entrando, com commits de verdade: gravar o último uso não
 * pode trazer de volta o aparelho removido.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({
  AuthService.class,
  RefreshTokenService.class,
  PasskeyService.class,
  PasskeyLoginService.class,
  ChallengeStore.class,
  WebAuthnCredentialAdapter.class,
  WebAuthnProperties.class,
  JwtProperties.class,
  Clock.class,
  ObjectMapper.class,
  PasskeyRemovalPostgresTest.Config.class
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@EnabledIf(PostgresAvailability.ENABLED)
class PasskeyRemovalPostgresTest {

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry r) {
    PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
    postgres.start();
    r.add("spring.datasource.url", postgres::getJdbcUrl);
    r.add("spring.datasource.username", postgres::getUsername);
    r.add("spring.datasource.password", postgres::getPassword);
    r.add("spring.jpa.hibernate.ddl-auto", () -> "none");
  }

  @TestConfiguration
  static class Config {
    @Bean
    RelyingPartyProvider relyingParty(WebAuthnProperties props, WebAuthnCredentialAdapter adapter) {
      return new RelyingPartyProvider(
          props,
          new FrontendLinks("http://localhost:5173", new PasswordResetProperties()),
          adapter,
          "",
          "http://localhost:5173");
    }
  }

  @Autowired private PasskeyService passkeys;
  @Autowired private PasskeyLoginService login;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager txManager;
  @MockBean private PasswordEncoder passwordEncoder;
  @MockBean private JwtService jwtService;
  @MockBean private LoginAttemptTracker attempts;
  @MockBean private PermissionResolver permissions;

  private final ExecutorService other = Executors.newSingleThreadExecutor();
  private final SoftAuthenticator device = new SoftAuthenticator();
  private UUID userId;
  private UUID passkeyId;

  @BeforeEach
  void setUp() {
    when(passwordEncoder.matches(any(), any())).thenReturn(true);
    userId = jdbc.queryForObject("SELECT user_id FROM user_email LIMIT 1", UUID.class);
    jdbc.update("UPDATE passkey_credential SET deleted_at = now()");
    jdbc.update("UPDATE refresh_token SET revoked = true");
    PasskeyOptionsResponse o = passkeys.startRegistration(userId, "senha");
    passkeyId =
        passkeys
            .finishRegistration(userId, o.requestId(), device.create(o.publicKey()), "Celular")
            .id();
  }

  @AfterEach
  void stopOther() {
    other.shutdownNow();
  }

  @RepeatedTest(20)
  void remover_comEntradaEmCurso_naoVoltaAtras() throws Exception {
    during(signIn(), () -> passkeys.remove(userId, passkeyId)).get(10, TimeUnit.SECONDS);

    assertThat(removed()).isTrue();
  }

  @RepeatedTest(20)
  void entrar_comRemocaoEmCurso_eRecusado_eOAparelhoSegueRemovido() throws Exception {
    Future<?> signIn = during(() -> passkeys.remove(userId, passkeyId), signIn());

    assertThatThrownBy(() -> signIn.get(10, TimeUnit.SECONDS))
        .hasCauseInstanceOf(BadCredentialsException.class);
    assertThat(removed()).isTrue();
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM refresh_token WHERE NOT revoked", Integer.class))
        .isZero();
  }

  private Runnable signIn() {
    PasskeyOptionsResponse o = login.start();
    JsonNode answer = device.get(o.publicKey());
    return () -> login.finish(o.requestId(), answer, true);
  }

  private Future<?> during(Runnable first, Runnable second) {
    return new ConcurrentTransactions(txManager, jdbc, other).during(first, second);
  }

  private boolean removed() {
    return jdbc.queryForObject(
        "SELECT deleted_at IS NOT NULL FROM passkey_credential WHERE id = ?",
        Boolean.class,
        passkeyId);
  }
}
