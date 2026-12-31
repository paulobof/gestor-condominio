package br.com.condominio.feature.complaint.syndic;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class SyndicEmailServiceTest {

  private final Map<String, AppSetting> stored = new HashMap<>();
  private final UUID actor = UUID.randomUUID();
  private SyndicEmailService service;

  @BeforeEach
  void setUp() {
    AppSettingRepository settings = mock(AppSettingRepository.class);
    when(settings.findByKey(anyString()))
        .thenAnswer(i -> Optional.ofNullable(stored.get(i.<String>getArgument(0))));
    when(settings.save(any()))
        .thenAnswer(
            i -> {
              AppSetting s = i.getArgument(0);
              stored.put(s.getKey(), s);
              return s;
            });
    service = new SyndicEmailService(settings);
  }

  @Test
  void nothingConfigured_isEmpty_andRequireExplains() {
    assertThat(service.get()).isEqualTo(new SyndicEmailView(null, List.of()));
    assertThatThrownBy(() -> service.require()).extracting("code").isEqualTo("NO_SYNDIC_EMAIL");
  }

  @Test
  void save_normalizes_removesDuplicatesAndTheRecipientFromCopy() {
    service.save(
        "  Sindica@Example.com ",
        List.of("C1@example.com", "", "c1@EXAMPLE.com ", "sindica@example.com", "c2+x@ex.com.br"),
        actor);
    assertThat(service.get())
        .isEqualTo(
            new SyndicEmailView(
                "sindica@example.com", List.of("c1@example.com", "c2+x@ex.com.br")));
    assertThat(stored.get(SyndicEmailService.TO_KEY).getUpdatedByUserId()).isEqualTo(actor);
    service.require();
  }

  @Test
  void save_empty_clears() {
    service.save("a@example.com", List.of("b@example.com"), actor);
    service.save("", null, actor);
    assertThat(service.get()).isEqualTo(new SyndicEmailView(null, List.of()));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "sem-arroba",
        "a@b",
        "a b@example.com",
        "a@example.com,b@example.com",
        "a@example.com;b@example.com",
        "a@example.com\r\nBcc: x@example.com",
        "a@example.com?bcc=x@example.com",
        "Nome <a@example.com>",
        "a..b@example.com",
        "a@-example.com"
      })
  void save_invalid_isRejected_withoutEchoingTheAddress(String bad) {
    for (Runnable r :
        List.<Runnable>of(
            () -> service.save(bad, List.of(), actor),
            () -> service.save("ok@example.com", List.of(bad), actor))) {
      assertThatThrownBy(r::run)
          .hasMessageNotContaining(bad)
          .extracting("code")
          .isEqualTo("INVALID_INPUT");
    }
    assertThat(stored).isEmpty();
  }

  @Test
  void save_limits() {
    List<String> eleven = IntStream.range(0, 11).mapToObj(i -> "c" + i + "@example.com").toList();
    assertThatThrownBy(() -> service.save("a@example.com", eleven, actor))
        .hasMessageContaining("no máximo 10");
    List<String> longOnes =
        IntStream.range(0, 9).mapToObj(i -> "c".repeat(50) + i + "@example.com").toList();
    assertThatThrownBy(() -> service.save("a@example.com", longOnes, actor))
        .hasMessageContaining("longa demais");
    assertThatThrownBy(() -> service.save("", List.of("c@example.com"), actor))
        .hasMessageContaining("antes dos e-mails em cópia");
    assertThat(stored).isEmpty();
  }
}
