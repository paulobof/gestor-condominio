package br.com.condominio.feature.passkey;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.auth.RefreshTokenService;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.password.PasswordResetProperties;
import br.com.condominio.feature.password.PasswordResetService;
import br.com.condominio.feature.privacy.AccountAnonymizer;
import br.com.condominio.feature.user.SelfProfileService;
import br.com.condominio.feature.user.UserProvisioning;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.persistence.ConcurrentTransactions;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.security.JwtProperties;
import br.com.condominio.shared.security.ProvisionalPasswordGenerator;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.condition.EnabledIf;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Cadastro de biometria aberto com uma senha que deixou de valer, com commits de verdade: não pode
 * ser concluído depois, nem escapar da limpeza que acontece ao mesmo tempo.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({
  RefreshTokenService.class,
  PasskeyService.class,
  PasswordResetService.class,
  SelfProfileService.class,
  AccountAnonymizer.class,
  UserProvisioning.class,
  ProvisionalPasswordGenerator.class,
  ChallengeStore.class,
  WebAuthnCredentialAdapter.class,
  WebAuthnProperties.class,
  JwtProperties.class,
  Clock.class,
  ObjectMapper.class,
  PasskeyRegistrationPostgresTest.Config.class
})
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@EnabledIf(PostgresAvailability.ENABLED)
class PasskeyRegistrationPostgresTest {

  private static final String OLD_PASSWORD = "Antiga@123";
  private static final String NEW_PASSWORD = "Nova@12345";

  /** O que faz a senha confirmada no início do cadastro deixar de valer. */
  enum Event {
    RESET_DE_SENHA(false),
    TROCA_DE_SENHA(true),
    ANONIMIZACAO(false),
    EXCLUSAO(false);

    /** Aparelho cujo cadastro terminou antes continua valendo? */
    final boolean keepsDevices;

    Event(boolean keepsDevices) {
      this.keepsDevices = keepsDevices;
    }
  }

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
  @EnableJpaAuditing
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

    /** Rápido, e com sal como o de verdade: a mesma senha nunca gera o mesmo hash. */
    @Bean
    PasswordEncoder passwordEncoder() {
      return new PasswordEncoder() {
        @Override
        public String encode(CharSequence raw) {
          return UUID.randomUUID() + ":" + raw;
        }

        @Override
        public boolean matches(CharSequence raw, String encoded) {
          return encoded.endsWith(":" + raw);
        }
      };
    }
  }

  @Autowired private PasskeyService passkeys;
  @Autowired private PasswordResetService resets;
  @Autowired private SelfProfileService profile;
  @Autowired private AccountAnonymizer anonymizer;
  @Autowired private UserProvisioning provisioning;
  @Autowired private UserRepository users;
  @Autowired private PasswordEncoder encoder;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager txManager;
  @MockBean private LoginAttemptTracker attempts;

  private final ExecutorService other = Executors.newSingleThreadExecutor();
  private UUID userId;

  @BeforeEach
  void setUp() {
    userId =
        new TransactionTemplate(txManager)
            .execute(
                s ->
                    provisioning
                        .createActiveUser(
                            null, "Ana", "+5511999999999", UUID.randomUUID() + "@x.com")
                        .getId());
    jdbc.update(
        "UPDATE \"user\" SET password_hash = ? WHERE id = ?", encoder.encode(OLD_PASSWORD), userId);
  }

  @AfterEach
  void stopOther() {
    other.shutdownNow();
  }

  @ParameterizedTest
  @EnumSource(Event.class)
  void cadastroAberto_naoTerminaDepoisDoEvento(Event event) {
    Runnable finish = openRegistration();

    happen(event).run();

    assertThatThrownBy(finish::run)
        .isInstanceOf(PasskeyException.class)
        .extracting("code")
        .isEqualTo(expectedCode(event));
    assertThat(activeDevices()).isZero();
  }

  @ParameterizedTest
  @MethodSource("eachEventManyTimes")
  void concluirCadastro_comEventoEmCurso_eRecusado(Event event) throws Exception {
    Future<?> finish = during(happen(event), openRegistration());

    assertThatThrownBy(() -> finish.get(10, TimeUnit.SECONDS))
        .cause()
        .isInstanceOf(PasskeyException.class)
        .extracting("code")
        .isEqualTo(expectedCode(event));
    assertThat(activeDevices()).isZero();
  }

  @ParameterizedTest
  @MethodSource("eachEventManyTimes")
  void evento_comConclusaoEmCurso_alcancaOAparelhoNovo(Event event) throws Exception {
    during(openRegistration(), happen(event)).get(10, TimeUnit.SECONDS);

    assertThat(activeDevices()).isEqualTo(event.keepsDevices ? 1 : 0);
  }

  private static Stream<Event> eachEventManyTimes() {
    return Stream.of(Event.values()).flatMap(e -> Stream.generate(() -> e).limit(20));
  }

  /** Conta que deixou de existir responde como em qualquer outra operação do cadastro. */
  private static String expectedCode(Event event) {
    return switch (event) {
      case RESET_DE_SENHA, TROCA_DE_SENHA -> "REGISTRATION_EXPIRED";
      case ANONIMIZACAO, EXCLUSAO -> "NOT_FOUND";
    };
  }

  /** Confirma a senha, usa a digital e devolve o passo que falta: enviar a resposta. */
  private Runnable openRegistration() {
    PasskeyOptionsResponse o = passkeys.startRegistration(userId, OLD_PASSWORD);
    JsonNode answer = new SoftAuthenticator().create(o.publicKey());
    return () -> passkeys.finishRegistration(userId, o.requestId(), answer, "Celular");
  }

  private Runnable happen(Event event) {
    return switch (event) {
      case RESET_DE_SENHA -> {
        String token = UUID.randomUUID().toString();
        jdbc.update(
            "INSERT INTO password_reset_token (user_id, token_hash, expires_at)"
                + " VALUES (?, encode(sha256(?::bytea), 'hex'), now() + interval '1 hour')",
            userId,
            token);
        yield () -> resets.consumeReset(token, NEW_PASSWORD, null);
      }
      case TROCA_DE_SENHA ->
          () -> profile.changePassword(userId, UUID.randomUUID(), OLD_PASSWORD, NEW_PASSWORD);
      case ANONIMIZACAO ->
          inTransaction(() -> anonymizer.anonymize(users.findById(userId).orElseThrow(), "teste"));
      case EXCLUSAO ->
          inTransaction(
              () -> provisioning.softDelete(users.findById(userId).orElseThrow(), userId));
    };
  }

  private Runnable inTransaction(Runnable work) {
    return () -> new TransactionTemplate(txManager).executeWithoutResult(s -> work.run());
  }

  private Future<?> during(Runnable first, Runnable second) {
    return new ConcurrentTransactions(txManager, jdbc, other).during(first, second);
  }

  private int activeDevices() {
    return jdbc.queryForObject(
        "SELECT count(*) FROM passkey_credential WHERE user_id = ? AND deleted_at IS NULL",
        Integer.class,
        userId);
  }
}
