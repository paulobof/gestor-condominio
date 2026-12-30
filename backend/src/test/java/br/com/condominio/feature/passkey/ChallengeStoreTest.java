package br.com.condominio.feature.passkey;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class ChallengeStoreTest {

  @Test
  void cheio_descartaOMaisAntigo_eNaoCresceSemLimite() {
    Clock clock = mock(Clock.class);
    when(clock.now()).thenReturn(Instant.parse("2026-12-30T12:00:00Z"));
    ChallengeStore store = new ChallengeStore(new WebAuthnProperties(), clock);

    String first = store.save("a", null);
    String second = store.save("b", null);
    for (int i = 0; i < ChallengeStore.MAX_PENDING - 1; i++) store.save("x", null);

    assertThat(store.take(first, String.class, null)).isEmpty();
    assertThat(store.take(second, String.class, null)).contains("b");
  }
}
