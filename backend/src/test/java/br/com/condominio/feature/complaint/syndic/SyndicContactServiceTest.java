package br.com.condominio.feature.complaint.syndic;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

class SyndicContactServiceTest {

  private JdbcTemplate jdbc;
  private AppSettingRepository settings;
  private SyndicContactService service;

  @BeforeEach
  void setUp() {
    jdbc = mock(JdbcTemplate.class);
    settings = mock(AppSettingRepository.class);
    service = new SyndicContactService(jdbc, settings);
    when(settings.findByKey(SyndicContactService.SETTING_KEY)).thenReturn(Optional.empty());
  }

  @Test
  void syndicUserWithPhone_wins() {
    when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of("11988887777"));
    when(settings.findByKey(SyndicContactService.SETTING_KEY))
        .thenReturn(Optional.of(AppSetting.of("k", "11900000000", null)));
    SyndicContact c = service.resolve();
    assertThat(c.source()).isEqualTo(SyndicContact.Source.USER);
    assertThat(c.phone()).isEqualTo("11988887777");
    assertThat(c.masked()).isEqualTo("••••7777");
  }

  @Test
  void userQuery_filtersActiveSyndicAndSoftDelete() {
    when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of());
    service.resolve();
    ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
    verify(jdbc).queryForList(sql.capture(), eq(String.class));
    assertThat(sql.getValue())
        .contains("r.name = 'SYNDIC'")
        .contains("u.status = 'ACTIVE'")
        .contains("u.deleted_at IS NULL");
  }

  @Test
  void noUser_fallsBackToConfiguredNumber_thenNone() {
    when(jdbc.queryForList(anyString(), eq(String.class))).thenReturn(List.of());
    assertThat(service.resolve().source()).isEqualTo(SyndicContact.Source.NONE);
    assertThatThrownBy(() -> service.require()).extracting("code").isEqualTo("NO_SYNDIC_CONTACT");
    when(settings.findByKey(SyndicContactService.SETTING_KEY))
        .thenReturn(Optional.of(AppSetting.of("k", "11977776666", null)));
    assertThat(service.resolve())
        .isEqualTo(new SyndicContact(SyndicContact.Source.SETTING, "11977776666"));
  }

  @Test
  void setConfiguredPhone_keepsDigits_validates_andClears() {
    UUID actor = UUID.randomUUID();
    service.setConfiguredPhone("(11) 98888-7777", actor);
    ArgumentCaptor<AppSetting> saved = ArgumentCaptor.forClass(AppSetting.class);
    verify(settings).save(saved.capture());
    assertThat(saved.getValue().getValue()).isEqualTo("11988887777");
    assertThat(saved.getValue().getUpdatedByUserId()).isEqualTo(actor);

    AppSetting existing = AppSetting.of(SyndicContactService.SETTING_KEY, "11988887777", null);
    when(settings.findByKey(SyndicContactService.SETTING_KEY)).thenReturn(Optional.of(existing));
    service.setConfiguredPhone("  ", actor);
    assertThat(existing.getValue()).isNull();

    assertThatThrownBy(() -> service.setConfiguredPhone("1234", actor))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    verify(settings, times(1)).save(any());
  }
}
