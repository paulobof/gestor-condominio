package br.com.condominio.feature.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.condominio.persistence.PostgresAvailability;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Quem pode reenviar uma linha da outbox: nunca dois envios ao mesmo tempo da mesma linha. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIf(PostgresAvailability.ENABLED)
@Testcontainers
@Import({WhatsAppOutboxService.class, ObjectMapper.class})
class WhatsAppOutboxPostgresTest {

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

  @Autowired private WhatsAppOutboxService outbox;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private EntityManager em;

  private UUID enqueue(Duration age) {
    UUID id =
        outbox.enqueue("5511999990000", WhatsAppTemplate.COMPLAINT_ACCEPTED, Map.of()).getId();
    em.flush();
    jdbc.update(
        "UPDATE whatsapp_outbox SET created_at = now() - make_interval(secs => ?) WHERE id = ?",
        (double) age.toSeconds(),
        id);
    em.clear();
    return id;
  }

  private List<UUID> retryable(Instant now) {
    return outbox.listRetryable(5, 50, now).stream().map(WhatsAppOutboxEntry::getId).toList();
  }

  @Test
  void freshPending_isLeftToTheImmediateSend_andOnlyRetriedIfAbandoned() {
    UUID fresh = enqueue(Duration.ZERO);
    UUID abandoned = enqueue(Duration.ofMinutes(5));
    assertThat(retryable(Instant.now())).containsExactly(abandoned).doesNotContain(fresh);
  }

  @Test
  void claim_onlyOneInstanceWins_andAnAbandonedClaimExpires() {
    UUID id = enqueue(Duration.ofMinutes(5));
    Instant now = Instant.now();
    assertThat(outbox.claim(id, now)).isTrue();
    assertThat(outbox.claim(id, now)).isFalse();
    assertThat(retryable(now)).isEmpty();

    Instant later = now.plusSeconds(60);
    assertThat(retryable(later)).containsExactly(id);
    assertThat(outbox.claim(id, later)).isTrue();
  }

  @Test
  void failedEntry_isRetriedInTheNextCycle_andSentIsNeverClaimed() {
    UUID id = enqueue(Duration.ofMinutes(5));
    Instant now = Instant.now();
    outbox.markFailed(id, "timeout", now);
    em.flush();
    assertThat(retryable(now.plusSeconds(60))).containsExactly(id);

    outbox.markSent(id, now);
    em.flush();
    assertThat(outbox.claim(id, now.plusSeconds(600))).isFalse();
  }
}
