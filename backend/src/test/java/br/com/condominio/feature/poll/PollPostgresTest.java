package br.com.condominio.feature.poll;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.poll.dto.PollAdminRow;
import br.com.condominio.feature.poll.dto.PollAdminView;
import br.com.condominio.feature.poll.dto.PollOptionView;
import br.com.condominio.feature.poll.dto.PollRequest;
import br.com.condominio.feature.poll.dto.PollSummaryView;
import br.com.condominio.feature.poll.dto.PollView;
import br.com.condominio.persistence.ConcurrentTransactions;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Enquetes contra Postgres real, com transações de verdade (sem a do teste): voto único por
 * unidade, corridas entre votar e encerrar, e o que as respostas deixam ver.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIf(PostgresAvailability.ENABLED)
@Testcontainers
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@Import({PollService.class, PollAdminService.class, PollResults.class})
class PollPostgresTest {

  @Container
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", POSTGRES::getJdbcUrl);
    r.add("spring.datasource.username", POSTGRES::getUsername);
    r.add("spring.datasource.password", POSTGRES::getPassword);
    r.add("spring.flyway.enabled", () -> "true");
    r.add("spring.jpa.hibernate.ddl-auto", () -> "none");
  }

  @MockBean private Clock clock;
  @Autowired private PollService service;
  @Autowired private PollAdminService admin;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager txManager;

  private final ExecutorService pool = Executors.newFixedThreadPool(8);
  private final Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
  private UUID manager;
  private List<UUID> units;

  @BeforeEach
  void setUp() {
    when(clock.now()).thenReturn(now);
    manager =
        jdbc.queryForObject("SELECT id FROM \"user\" ORDER BY created_at LIMIT 1", UUID.class);
    units = jdbc.queryForList("SELECT id FROM unit ORDER BY code LIMIT 5", UUID.class);
  }

  @AfterEach
  void tearDown() {
    pool.shutdownNow();
  }

  private UUID resident(UUID unitId) {
    return jdbc.queryForObject(
        "INSERT INTO \"user\" (unit_id, full_name, password_hash, status)"
            + " VALUES (?, 'Morador Fictício', 'x', 'ACTIVE') RETURNING id",
        UUID.class,
        unitId);
  }

  private PollAdminView openPoll() {
    PollRequest r =
        new PollRequest("Cor", null, List.of("Azul", "Verde", "Branco"), now.plusSeconds(3600));
    return admin.open(manager, admin.create(manager, r).id());
  }

  private static UUID option(PollAdminView p, int i) {
    return p.options().get(i).id();
  }

  private int voteRows(UUID pollId) {
    return jdbc.queryForObject(
        "SELECT count(*) FROM poll_vote WHERE poll_id = ?", Integer.class, pollId);
  }

  private static List<Long> votes(List<PollOptionView> options) {
    return options.stream().map(PollOptionView::votes).toList();
  }

  private static String codeOf(Future<?> f) throws Exception {
    try {
      f.get(20, TimeUnit.SECONDS);
      return "OK";
    } catch (ExecutionException e) {
      assertThat(e.getCause()).isInstanceOf(PollException.class);
      return ((PollException) e.getCause()).getCode();
    }
  }

  @Test
  void votosSimultaneosDaMesmaUnidade_soUmEntra() throws Exception {
    PollAdminView p = openPoll();
    List<Future<?>> results = new ArrayList<>();
    CountDownLatch go = new CountDownLatch(1);
    for (int i = 0; i < 8; i++) {
      UUID who = resident(units.get(0));
      UUID choice = option(p, i % 3);
      results.add(
          pool.submit(
              () -> {
                go.await();
                return service.vote(who, p.id(), choice, false);
              }));
    }
    go.countDown();
    List<String> codes = new ArrayList<>();
    for (Future<?> f : results) {
      codes.add(codeOf(f));
    }
    assertThat(codes).containsOnlyOnce("OK");
    assertThat(codes.stream().filter("UNIT_ALREADY_VOTED"::equals)).hasSize(7);
    assertThat(voteRows(p.id())).isEqualTo(1);
  }

  @Test
  void segundoVotoComOPrimeiroAindaAberto_esperaEEhRecusado() throws Exception {
    PollAdminView p = openPoll();
    UUID first = resident(units.get(0));
    UUID second = resident(units.get(0));
    Future<?> late =
        new ConcurrentTransactions(txManager, jdbc, pool)
            .during(
                () -> service.vote(first, p.id(), option(p, 0), false),
                () -> service.vote(second, p.id(), option(p, 1), false));
    assertThat(codeOf(late)).isEqualTo("UNIT_ALREADY_VOTED");
    assertThat(service.get(first, p.id()).myOptionId()).isEqualTo(option(p, 0));
  }

  @Test
  void encerrarComVotoEmCurso_espera_eOResultadoJaContaOVoto() throws Exception {
    PollAdminView p = openPoll();
    UUID voter = resident(units.get(0));
    List<PollAdminView> closed = new ArrayList<>();
    new ConcurrentTransactions(txManager, jdbc, pool)
        .during(
            () -> service.vote(voter, p.id(), option(p, 1), false),
            () -> closed.add(admin.close(manager, p.id())))
        .get(20, TimeUnit.SECONDS);
    assertThat(votes(closed.get(0).options())).containsExactly(0L, 1L, 0L);
  }

  @Test
  void votarComEncerramentoEmCurso_espera_eEhRecusado() throws Exception {
    PollAdminView p = openPoll();
    UUID voter = resident(units.get(0));
    Future<?> vote =
        new ConcurrentTransactions(txManager, jdbc, pool)
            .during(
                () -> admin.close(manager, p.id()),
                () -> service.vote(voter, p.id(), option(p, 1), false));
    assertThat(codeOf(vote)).isEqualTo("POLL_CLOSED");
    assertThat(voteRows(p.id())).isZero();
  }

  /** O prazo vence com um voto ainda não confirmado: quem lê o resultado espera por ele. */
  @Test
  void lerResultadoNoVencimento_esperaOVotoEmCurso() throws Exception {
    PollAdminView p = openPoll();
    UUID voter = resident(units.get(0));
    UUID reader = resident(units.get(1));
    List<PollView> read = new ArrayList<>();
    new ConcurrentTransactions(txManager, jdbc, pool)
        .during(
            () -> {
              service.vote(voter, p.id(), option(p, 2), false);
              when(clock.now()).thenReturn(p.closesAt());
            },
            () -> read.add(service.get(reader, p.id())))
        .get(20, TimeUnit.SECONDS);
    assertThat(read.get(0).status()).isEqualTo(PollStatus.CLOSED);
    assertThat(votes(read.get(0).options())).containsExactly(0L, 0L, 1L);
  }

  @Test
  void troca_mudaAMesmaLinha_eAEscolhaSoApareceParaQuemVotouPorUltimo() {
    PollAdminView p = openPoll();
    UUID first = resident(units.get(0));
    UUID other = resident(units.get(0));
    service.vote(first, p.id(), option(p, 0), false);
    assertThat(service.get(other, p.id()).myOptionId()).isNull();
    assertThat(service.get(other, p.id()).participation().unitVoted()).isTrue();

    PollView changed = service.vote(other, p.id(), option(p, 1), true);
    assertThat(changed.myOptionId()).isEqualTo(option(p, 1));
    assertThat(service.get(first, p.id()).myOptionId()).isNull();
    assertThat(voteRows(p.id())).isEqualTo(1);
    assertThat(votes(admin.close(manager, p.id()).options())).containsExactly(0L, 1L, 0L);
  }

  @Test
  void aberta_ninguemVeParcial_encerrada_todosVeemOMesmo() {
    PollAdminView p = openPoll();
    UUID noUnit = resident(null);
    for (int i = 0; i < 3; i++) {
      service.vote(resident(units.get(i)), p.id(), option(p, i == 2 ? 1 : 0), false);
    }
    PollAdminView open = admin.get(p.id());
    assertThat(open.participatingUnits()).isEqualTo(3);
    assertThat(votes(open.options())).containsOnlyNulls();
    PollView forResident = service.get(noUnit, p.id());
    assertThat(votes(forResident.options())).containsOnlyNulls();
    assertThat(forResident.participatingUnits()).isNull();
    assertThat(forResident.participation().canVote()).isFalse();

    when(clock.now()).thenReturn(p.closesAt());
    PollView closed = service.get(noUnit, p.id());
    assertThat(closed.closedAt()).isEqualTo(p.closesAt());
    assertThat(closed.participatingUnits()).isEqualTo(3);
    assertThat(votes(closed.options())).containsExactly(2L, 1L, 0L);
    assertThat(closed.options())
        .extracting(PollOptionView::percent)
        .containsExactly(66.7, 33.3, 0.0);
    assertThat(admin.get(p.id()).options()).isEqualTo(closed.options());
  }

  @Test
  void aposOPrazo_naoVotaNemProrroga() {
    PollAdminView p = openPoll();
    UUID voter = resident(units.get(0));
    when(clock.now()).thenReturn(p.closesAt());
    assertThatThrownBy(() -> service.vote(voter, p.id(), option(p, 0), false))
        .hasFieldOrPropertyWithValue("code", "POLL_CLOSED");
    assertThatThrownBy(() -> admin.extend(manager, p.id(), p.closesAt().plus(Duration.ofDays(1))))
        .hasFieldOrPropertyWithValue("code", "POLL_CLOSED");
    assertThat(voteRows(p.id())).isZero();
  }

  @Test
  void semUnidade_eRecusadoNoVoto() {
    PollAdminView p = openPoll();
    UUID voter = resident(null);
    assertThatThrownBy(() -> service.vote(voter, p.id(), option(p, 0), false))
        .hasFieldOrPropertyWithValue("code", "NOT_ELIGIBLE");
  }

  @Test
  void opcaoDeOutraEnquete_eRecusada() {
    PollAdminView p = openPoll();
    PollAdminView other = openPoll();
    UUID voter = resident(units.get(0));
    assertThatThrownBy(() -> service.vote(voter, p.id(), option(other, 0), false))
        .hasFieldOrPropertyWithValue("code", "INVALID_OPTION");
  }

  @Test
  void rascunho_editaOpcoesSemApagarLinha_eSoAGestaoVe() {
    PollRequest three = new PollRequest("T", "D", List.of("A", "B", "C"), now.plusSeconds(3600));
    PollAdminView draft = admin.create(manager, three);
    PollAdminView edited =
        admin.update(
            manager,
            draft.id(),
            new PollRequest("T2", null, List.of("A2", "B2"), now.plusSeconds(7200)));
    assertThat(edited.options()).extracting(PollOptionView::label).containsExactly("A2", "B2");
    admin.update(manager, draft.id(), three);
    assertThat(admin.get(draft.id()).options())
        .extracting(PollOptionView::label)
        .containsExactly("A", "B", "C");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM poll_option WHERE poll_id = ?", Integer.class, draft.id()))
        .isEqualTo(4);

    UUID someone = resident(units.get(0));
    assertThatThrownBy(() -> service.get(someone, draft.id()))
        .hasFieldOrPropertyWithValue("code", "NOT_FOUND");
    assertThat(service.list(someone, PageRequest.of(0, 100)).getContent())
        .extracting(PollSummaryView::id)
        .doesNotContain(draft.id());
  }

  @Test
  void listas_abertasPrimeiro_comParticipacao_eExcluirSome() {
    PollAdminView closed = openPoll();
    admin.close(manager, closed.id());
    PollAdminView open = openPoll();
    UUID voter = resident(units.get(0));
    service.vote(voter, open.id(), option(open, 0), false);

    List<PollSummaryView> list = service.list(voter, PageRequest.of(0, 100)).getContent();
    List<UUID> ids = list.stream().map(PollSummaryView::id).toList();
    assertThat(ids.indexOf(open.id())).isLessThan(ids.indexOf(closed.id()));
    assertThat(list.get(ids.indexOf(open.id())).participation().votedByMe()).isTrue();
    assertThat(admin.list(PageRequest.of(0, 100)).getContent())
        .filteredOn(r -> r.id().equals(open.id()))
        .extracting(PollAdminRow::participatingUnits)
        .containsExactly(1L);

    admin.delete(manager, open.id());
    assertThatThrownBy(() -> service.get(voter, open.id()))
        .hasFieldOrPropertyWithValue("code", "NOT_FOUND");
    assertThatThrownBy(() -> admin.get(open.id())).hasFieldOrPropertyWithValue("code", "NOT_FOUND");
    assertThat(voteRows(open.id())).isEqualTo(1);
  }

  @Test
  void migration_soAdminEGestorDeEnquetesRecebemAPermissao_eOPapelEAtribuivel() {
    assertThat(
            jdbc.queryForList(
                "SELECT r.name FROM role r JOIN role_permission rp ON rp.role_id = r.id"
                    + " JOIN permission p ON p.id = rp.permission_id WHERE p.code = 'POLL_MANAGE'",
                String.class))
        .containsExactlyInAnyOrder("MANAGER", "POLL_MANAGER");
    assertThat(
            jdbc.queryForObject(
                "SELECT assignable FROM role WHERE name = 'POLL_MANAGER'", Boolean.class))
        .isTrue();
  }
}
