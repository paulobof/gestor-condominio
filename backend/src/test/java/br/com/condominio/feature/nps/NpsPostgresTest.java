package br.com.condominio.feature.nps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.nps.dto.MyNpsView;
import br.com.condominio.feature.nps.dto.NpsAreaResultView;
import br.com.condominio.feature.nps.dto.NpsRatingRequest;
import br.com.condominio.persistence.ConcurrentTransactions;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.time.Clock;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/** Avaliação NPS contra Postgres de verdade, com commits: trava, concorrência, papéis e sigilo. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(NpsService.class)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@EnabledIf(PostgresAvailability.ENABLED)
class NpsPostgresTest {

  private static final Instant JAN = Instant.parse("2026-01-15T15:00:00Z");
  private static final Instant LAST_LOCKED = Instant.parse("2026-04-15T02:59:59Z");
  private static final Instant OPENS = Instant.parse("2026-04-15T03:00:00Z");

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry r) {
    PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
    postgres.start();
    r.add("spring.datasource.url", postgres::getJdbcUrl);
    r.add("spring.datasource.username", postgres::getUsername);
    r.add("spring.datasource.password", postgres::getPassword);
    r.add("spring.jpa.hibernate.ddl-auto", () -> "none");
  }

  @Autowired private NpsService service;
  @Autowired private NpsRatingRepository repo;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager txManager;
  @MockBean private Clock clock;

  private final ExecutorService pool = Executors.newFixedThreadPool(8);
  private List<UUID> units;

  @BeforeEach
  void setUp() {
    jdbc.update("DELETE FROM nps_rating");
    units = jdbc.queryForList("SELECT id FROM unit ORDER BY code LIMIT 3", UUID.class);
    when(clock.now()).thenReturn(JAN);
  }

  @AfterEach
  void stopPool() {
    pool.shutdownNow();
  }

  private UUID resident(UUID unit) {
    return jdbc.queryForObject(
        "INSERT INTO \"user\" (unit_id, full_name, password_hash, status)"
            + " VALUES (?, 'Morador Secreto', 'x', 'ACTIVE') RETURNING id",
        UUID.class,
        unit);
  }

  private static NpsRatingRequest vote(int score) {
    return vote(NpsArea.SYNDIC, score);
  }

  private static NpsRatingRequest vote(NpsArea area, int score) {
    return new NpsRatingRequest(area, score, "Comentario");
  }

  private MyNpsView submit(UUID who, NpsRatingRequest... votes) {
    return service.submitAll(who, List.of(votes));
  }

  private int count(String where) {
    return jdbc.queryForObject("SELECT count(*) FROM nps_rating WHERE " + where, Integer.class);
  }

  private static void assertLocked(Future<?> f) {
    assertThatThrownBy(() -> f.get(10, TimeUnit.SECONDS))
        .cause()
        .isInstanceOf(NpsException.class)
        .extracting("code")
        .isEqualTo("LOCKED");
  }

  @Test
  void doisMoradoresDaUnidadeJuntos_soUmEntra() {
    UUID ana = resident(units.get(0));
    UUID bia = resident(units.get(0));

    Future<?> second =
        new ConcurrentTransactions(txManager, jdbc, pool)
            .during(() -> submit(ana, vote(9)), () -> submit(bia, vote(1)));

    assertLocked(second);
    assertThat(count("true")).isOne();
    assertThat(count("superseded_at IS NULL AND score = 9")).isOne();
  }

  @Test
  void doisMoradoresJuntosDepoisDosTresMeses_soUmSubstitui() {
    UUID ana = resident(units.get(0));
    UUID bia = resident(units.get(0));
    submit(ana, vote(5));
    when(clock.now()).thenReturn(OPENS);

    Future<?> second =
        new ConcurrentTransactions(txManager, jdbc, pool)
            .during(() -> submit(ana, vote(9)), () -> submit(bia, vote(1)));

    assertLocked(second);
    assertThat(count("superseded_at IS NULL AND score = 9")).isOne();
    assertThat(count("superseded_at IS NOT NULL AND score = 5")).isOne();
    assertThat(count("true")).isEqualTo(2);
  }

  @Test
  void oitoEnviosSimultaneosDaMesmaUnidade_gravamUmSo() throws Exception {
    CountDownLatch start = new CountDownLatch(1);
    List<Future<?>> all = new ArrayList<>();
    for (int i = 0; i < 8; i++) {
      UUID who = resident(units.get(0));
      int score = i;
      all.add(
          pool.submit(
              () -> {
                start.await();
                return submit(who, vote(score));
              }));
    }
    start.countDown();

    int accepted = 0;
    for (Future<?> f : all) {
      try {
        f.get(20, TimeUnit.SECONDS);
        accepted++;
      } catch (ExecutionException e) {
        assertThat(e.getCause()).isInstanceOf(NpsException.class);
      }
    }
    assertThat(accepted).isOne();
    assertThat(count("true")).isOne();
  }

  @Test
  void trava_noLimiteExato() {
    UUID ana = resident(units.get(0));
    submit(ana, vote(5));

    when(clock.now()).thenReturn(LAST_LOCKED);
    assertThatThrownBy(() -> submit(ana, vote(10))).isInstanceOf(NpsException.class);
    assertThat(count("score = 10")).isZero();

    when(clock.now()).thenReturn(OPENS);
    submit(ana, vote(10));
    assertThat(count("superseded_at IS NULL AND score = 10")).isOne();
    assertThat(count("true")).as("a anterior continua no histórico").isEqualTo(2);
  }

  @Test
  void loteComUmaAreaTravada_naoGravaNenhuma() {
    UUID ana = resident(units.get(0));
    submit(ana, vote(5));

    assertThatThrownBy(() -> submit(ana, vote(NpsArea.CONCIERGE, 9), vote(NpsArea.SYNDIC, 9)))
        .isInstanceOf(NpsException.class)
        .extracting("code")
        .isEqualTo("LOCKED");
    assertThat(count("area = 'CONCIERGE'")).isZero();
    assertThat(count("true")).isOne();
  }

  @Test
  void lotesSimultaneosEmOrdemContraria_naoTravamUmAoOutro() throws Exception {
    UUID ana = resident(units.get(0));
    UUID caio = resident(units.get(1));
    CountDownLatch start = new CountDownLatch(1);
    Future<?> a =
        pool.submit(
            () -> {
              start.await();
              return submit(ana, vote(NpsArea.SYNDIC, 9), vote(NpsArea.CONCIERGE, 9));
            });
    Future<?> b =
        pool.submit(
            () -> {
              start.await();
              return submit(caio, vote(NpsArea.CONCIERGE, 1), vote(NpsArea.SYNDIC, 1));
            });
    start.countDown();

    a.get(20, TimeUnit.SECONDS);
    b.get(20, TimeUnit.SECONDS);
    assertThat(count("superseded_at IS NULL")).isEqualTo(4);
  }

  @Test
  void indiceUnico_barraSegundaAvaliacaoEmVigor() {
    String insert =
        "INSERT INTO nps_rating (area, unit_id, score, submitted_at) VALUES ('SYNDIC', ?, 5, now())";
    jdbc.update(insert, units.get(0));
    assertThatThrownBy(() -> jdbc.update(insert, units.get(0)))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @Test
  void respostas_naoTrazemAutorUnidadeNemNotaIndividual() throws Exception {
    int[] scores = {10, 8, 3};
    for (int i = 0; i < 3; i++) {
      submit(resident(units.get(i)), vote(scores[i]));
    }

    assertThat(service.results())
        .filteredOn(r -> r.area() == NpsArea.SYNDIC)
        .singleElement()
        .satisfies(
            r -> {
              assertThat(r.result()).isEqualTo(new NpsAreaResultView.Result(0, 3, 1, 1, 1));
              assertThat(r.quarters()).hasSize(1);
            });
    assertThat(service.comments()).hasSize(3);

    String json =
        new ObjectMapper().writeValueAsString(List.of(service.results(), service.comments()));
    assertThat(json)
        .doesNotContain("Morador Secreto", "score", "author", "unit", "submitted", "\"id\"");
    for (UUID id :
        jdbc.queryForList(
            "SELECT unnest(ARRAY[id, unit_id, author_user_id]) FROM nps_rating", UUID.class)) {
      assertThat(json).doesNotContain(id.toString());
    }
  }

  @Test
  void contaAnonimizada_deixaDeSerAutora_masAAvaliacaoDaUnidadeFica() {
    UUID ana = resident(units.get(0));
    submit(ana, vote(4));

    new TransactionTemplate(txManager).executeWithoutResult(s -> repo.forgetAuthor(ana));

    assertThat(count("author_user_id IS NOT NULL")).isZero();
    assertThat(count("superseded_at IS NULL")).isOne();
    assertThat(service.mine(ana).areas()).allSatisfy(a -> assertThat(a.mine()).isNull());
  }

  @Test
  void soAdministradorEGestorDeAvaliacoesRecebemAPermission() {
    assertThat(
            jdbc.queryForList(
                """
                SELECT r.name FROM role r
                  JOIN role_permission rp ON rp.role_id = r.id
                  JOIN permission p ON p.id = rp.permission_id
                 WHERE p.code = 'NPS_COMMENT_VIEW'
                """,
                String.class))
        .containsExactlyInAnyOrder("MANAGER", "NPS_MANAGER");
    assertThat(
            jdbc.queryForObject(
                "SELECT assignable FROM role WHERE name = 'NPS_MANAGER'", Boolean.class))
        .isTrue();
  }
}
