package br.com.condominio.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Corridas entre duas transações com a ordem controlada, sem depender de sorte de tempo. */
public record ConcurrentTransactions(
    PlatformTransactionManager txManager, JdbcTemplate jdbc, ExecutorService other) {

  /**
   * Faz {@code first} numa transação e, com ela ainda aberta, dispara {@code second} em outra
   * conexão; só confirma {@code first} quando o Postgres mostra {@code second} parada numa trava.
   */
  public Future<?> during(Runnable first, Runnable second) {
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
}
