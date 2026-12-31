package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.catalog.ComplaintLocationRepository;
import br.com.condominio.feature.complaint.catalog.ComplaintSubtype;
import br.com.condominio.feature.complaint.catalog.ComplaintSubtypeRepository;
import br.com.condominio.feature.complaint.catalog.ComplaintType;
import br.com.condominio.feature.complaint.catalog.ComplaintTypeRepository;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.feature.unit.UnitRepository;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Mural contra Postgres real: quais situações um morador de outra unidade lista, em que ordem, e
 * que o tipo fora do mural não aparece. Os testes com mock não executam a consulta.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIf(PostgresAvailability.ENABLED)
@Testcontainers
@Import({
  ComplaintService.class,
  ComplaintViewAssembler.class,
  ComplaintCatalogService.class,
  ComplaintEventWriter.class,
  ComplaintProperties.class
})
class ComplaintBoardPostgresTest {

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
  @MockBean private ActivityNotifier activity;
  @MockBean private FrontendLinks links;
  @MockBean private ComplaintAuthorNotifier authorNotifier;

  @Autowired private ComplaintService service;
  @Autowired private ComplaintRepository repo;
  @Autowired private ComplaintTypeRepository types;
  @Autowired private ComplaintSubtypeRepository subtypes;
  @Autowired private ComplaintLocationRepository locations;
  @Autowired private UnitRepository units;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private EntityManager em;
  @Autowired private ComplaintEventWriter events;

  private final UUID stranger = UUID.randomUUID();
  private UUID author;
  private UUID authorUnit;
  private UUID otherUnit;

  @BeforeEach
  void setUp() {
    author = jdbc.queryForObject("SELECT id FROM \"user\" LIMIT 1", UUID.class);
    authorUnit = units.findAll().get(0).getId();
    otherUnit = units.findAll().get(1).getId();
  }

  private Complaint save(String typeName, ComplaintStatus status, Instant forwardedAt) {
    ComplaintType type =
        types.findAll().stream()
            .filter(t -> t.getName().equals(typeName))
            .findFirst()
            .orElseThrow();
    ComplaintSubtype sub = subtypes.findByTypeIdOrderBySortOrderAscNameAsc(type.getId()).get(0);
    Complaint c =
        Complaint.create(
            author,
            authorUnit,
            new ComplaintFields(
                type.getId(),
                sub.getId(),
                locations.findAll().get(0).getId(),
                null,
                "Descrição de teste"));
    ReflectionTestUtils.setField(c, "status", status);
    ReflectionTestUtils.setField(c, "forwardedAt", forwardedAt);
    return repo.saveAndFlush(c);
  }

  private Page<ComplaintView> board(ComplaintStatus status) {
    return service.board(stranger, otherUnit, false, null, null, status, 0, 20);
  }

  @Test
  void board_listsAcceptedForwardedAndResolved_inThatFlowOrder_withMatchingTotal() {
    for (ComplaintStatus s : ComplaintStatus.values()) {
      save("Manutenção", s, null);
      save("Convivência", s, null);
    }
    Page<ComplaintView> page = board(null);
    assertThat(page.getContent())
        .extracting(ComplaintView::status)
        .containsExactly(
            ComplaintStatus.FORWARDED, ComplaintStatus.READY, ComplaintStatus.RESOLVED);
    assertThat(page.getContent()).extracting(ComplaintView::typeName).containsOnly("Manutenção");
    assertThat(page.getTotalElements()).isEqualTo(3);
  }

  @Test
  void board_acceptedFilter_newestFirst_andDisappearsWhenBackToReview() throws Exception {
    Complaint older = save("Manutenção", ComplaintStatus.READY, null);
    Thread.sleep(5);
    Complaint newer = save("Manutenção", ComplaintStatus.READY, null);
    save("Manutenção", ComplaintStatus.FORWARDED, Instant.now());

    assertThat(board(ComplaintStatus.READY).getContent())
        .extracting(ComplaintView::id)
        .containsExactly(newer.getId(), older.getId());

    newer.reopenReview(author);
    repo.saveAndFlush(newer);
    assertThat(board(ComplaintStatus.READY).getContent())
        .extracting(ComplaintView::id)
        .isEqualTo(List.of(older.getId()));
    assertThatThrownBy(() -> service.get(newer.getId(), stranger, otherUnit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void simultaneousAccept_secondOneFailsOnVersion_soItNeverCommitsNorNotifies() {
    UUID id = save("Manutenção", ComplaintStatus.IN_REVIEW, null).getId();
    em.clear();
    Complaint first = repo.findById(id).orElseThrow();
    em.detach(first);
    Complaint second = repo.findById(id).orElseThrow();
    em.detach(second);
    first.markReady(author);
    second.markReady(author);

    repo.saveAndFlush(first);
    assertThatThrownBy(() -> repo.saveAndFlush(second))
        .isInstanceOf(ObjectOptimisticLockingFailureException.class);
  }

  /** As datas vêm do histórico real, e o número de consultas não cresce com a lista. */
  @Test
  void board_stageDates_comeFromHistory_withoutOneQueryPerComplaint() {
    for (int i = 0; i < 4; i++) {
      Complaint c = save("Manutenção", ComplaintStatus.OPEN, null);
      events.flush(c);
      c.startReview(author);
      events.flush(c);
      c.markReady(author);
      events.flush(c);
      repo.saveAndFlush(c);
    }
    em.flush();
    em.clear();
    Statistics stats = em.getEntityManagerFactory().unwrap(SessionFactory.class).getStatistics();
    stats.setStatisticsEnabled(true);
    stats.clear();
    Page<ComplaintView> page = board(ComplaintStatus.READY);
    long queries = stats.getPrepareStatementCount();
    stats.setStatisticsEnabled(false);

    assertThat(page.getContent()).hasSize(4);
    assertThat(page.getContent())
        .allSatisfy(
            v -> {
              assertThat(v.progress().receivedAt()).isNotNull();
              assertThat(v.progress().acceptedAt()).isAfterOrEqualTo(v.progress().receivedAt());
              assertThat(v.progress().forwardedAt()).isNull();
            });
    // reclamações, catálogo (tipo, subtipo, local), fotos e etapas; sem count (cabe numa página)
    assertThat(queries).isLessThanOrEqualTo(6);
  }
}
