package br.com.condominio.feature.complaint.syndic;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.activity.ActivityAction;
import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.*;
import br.com.condominio.feature.complaint.batch.ComplaintBatchService;
import br.com.condominio.feature.complaint.batch.ComplaintBatchTextRenderer;
import br.com.condominio.feature.complaint.catalog.*;
import br.com.condominio.feature.complaint.email.ComplaintEmailRenderer;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.feature.unit.Unit;
import br.com.condominio.feature.unit.UnitRepository;
import br.com.condominio.persistence.PostgresAvailability;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Caminho inteiro sem ninguém com o papel de Síndico e sem WhatsApp dela, contra o schema real: a
 * gestão configura o e-mail, encaminha, cobra e registra prazo e desfecho em nome dela.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIf(PostgresAvailability.ENABLED)
@Testcontainers
@Import({
  SyndicDispatchService.class,
  SyndicEmailService.class,
  SyndicContactService.class,
  ComplaintBatchService.class,
  ComplaintBatchTextRenderer.class,
  ComplaintEmailRenderer.class,
  ComplaintAdminService.class,
  ComplaintViewAssembler.class,
  ComplaintCatalogService.class,
  ComplaintEventWriter.class
})
class SyndicEmailPostgresTest {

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

  @Autowired private SyndicDispatchService dispatch;
  @Autowired private SyndicEmailService emails;
  @Autowired private SyndicContactService contacts;
  @Autowired private ComplaintBatchService batches;
  @Autowired private ComplaintAdminService admin;
  @Autowired private ComplaintRepository repo;
  @Autowired private ComplaintTypeRepository types;
  @Autowired private ComplaintSubtypeRepository subtypes;
  @Autowired private ComplaintLocationRepository locations;
  @Autowired private UnitRepository units;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private EntityManager em;

  @Test
  void wholeFlowByEmail_withoutAnyoneAsSyndic() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-31T12:00:00Z"));
    UUID user = jdbc.queryForObject("SELECT id FROM \"user\" LIMIT 1", UUID.class);
    String userName =
        jdbc.queryForObject("SELECT full_name FROM \"user\" WHERE id = ?", String.class, user);
    Unit unit = units.findAll().get(0);
    ComplaintType type = types.findAll().get(0);
    Complaint c =
        Complaint.create(
            user,
            unit.getId(),
            new ComplaintFields(
                type.getId(),
                subtypes.findByTypeIdOrderBySortOrderAscNameAsc(type.getId()).get(0).getId(),
                locations.findAll().get(0).getId(),
                "hall",
                "Porta & fechadura: não fecha"));
    c.startReview(user);
    c.markReady(user);
    c.drainChanges();
    repo.saveAndFlush(c);
    em.refresh(c);
    List<UUID> ids = List.of(c.getId());

    assertThat(contacts.resolve().available()).isFalse();
    emails.save("sindica@example.com", List.of("conselho@example.com"), user);
    em.flush();
    em.clear();
    assertThat(emails.get())
        .isEqualTo(new SyndicEmailView("sindica@example.com", List.of("conselho@example.com")));

    var preview = batches.preview(ids);
    assertThat(preview.email().body())
        .contains("Porta & fechadura: não fecha")
        .doesNotContain(userName, unit.getCode());
    assertThat(admin.detail(c.getId(), true).complaint().status()).isEqualTo(ComplaintStatus.READY);

    dispatch.confirmBatchByEmail(ids, preview.text(), user);
    var charge = dispatch.previewChargeEmail(ids);
    assertThat(charge.body()).doesNotContain(userName, unit.getCode());
    dispatch.confirmChargeByEmail(ids, charge.body(), user);
    admin.setDueDate(c.getId(), user, LocalDate.of(2026, 12, 31), true);
    admin.setSyndicResponse(c.getId(), user, "Chaveiro agendado", true);
    em.flush();
    em.clear();

    var detail = admin.detail(c.getId(), true);
    assertThat(detail.complaint().status()).isEqualTo(ComplaintStatus.FORWARDED);
    assertThat(detail.complaint().lastChargedAt()).isNotNull();
    assertThat(detail.events())
        .filteredOn(e -> e.channel() != null)
        .extracting(e -> e.kind() + ":" + e.channel())
        .containsExactlyInAnyOrder("STATUS_CHANGED:EMAIL", "CHARGED:EMAIL");
    assertThat(batches.list().get(0).channel()).isEqualTo(DispatchChannel.EMAIL);

    // No dia seguinte o prazo venceu: o alerta sai só para o grupo da gestão.
    when(clock.now()).thenReturn(Instant.parse("2027-01-01T12:00:00Z"));
    assertThat(dispatch.alertOverdue()).isEqualTo(1);
    verify(activity).notify(eq(ActivityAction.ALERT), any(), any(), eq(null), any());

    admin.resolve(c.getId(), user, "Trocada", true);
    assertThat(admin.detail(c.getId(), true).complaint().status())
        .isEqualTo(ComplaintStatus.RESOLVED);
  }
}
