package br.com.condominio.feature.poll;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.condominio.feature.poll.dto.ParticipationView;
import br.com.condominio.feature.poll.dto.PollOptionView;
import br.com.condominio.feature.poll.dto.PollSummaryView;
import br.com.condominio.feature.poll.dto.PollView;
import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.support.MockAuth;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = PollController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class PollControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final UUID PID = UUID.randomUUID();
  private static final UUID OPTION = UUID.randomUUID();
  private static final String VOTE = "{\"optionId\":\"" + OPTION + "\"}";

  @Autowired private MockMvc mvc;
  @MockBean private PollService service;
  @MockBean private JwtService jwtService;

  private static PollView open(boolean votedByMe) {
    return new PollView(
        PID,
        "Cor da fachada",
        null,
        PollStatus.OPEN,
        Instant.now(),
        null,
        List.of(new PollOptionView(OPTION, "Azul", null, null)),
        null,
        new ParticipationView(true, true, votedByMe),
        votedByMe ? OPTION : null);
  }

  @Test
  void visitante_naoAcessaNada() throws Exception {
    mvc.perform(get("/api/polls")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/polls/{id}", PID)).andExpect(status().isUnauthorized());
    mvc.perform(
            put("/api/polls/{id}/vote", PID).contentType(MediaType.APPLICATION_JSON).content(VOTE))
        .andExpect(status().isUnauthorized());
    verifyNoInteractions(service);
  }

  @Test
  void lista_dizSituacaoDaUnidade_semNenhumaContagem() throws Exception {
    PollSummaryView row =
        new PollSummaryView(
            PID,
            "Cor",
            null,
            PollStatus.OPEN,
            Instant.now(),
            null,
            new ParticipationView(true, true, false));
    when(service.list(eq(UID), any()))
        .thenReturn(new PageImpl<>(List.of(row), PageRequest.of(0, 20), 1));
    mvc.perform(get("/api/polls").with(MockAuth.user(UID)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].participation.unitVoted").value(true))
        .andExpect(jsonPath("$.content[0].participation.length()").value(3))
        .andExpect(jsonPath("$.content[0].participatingUnits").doesNotExist())
        .andExpect(jsonPath("$.content[0].options").doesNotExist());
  }

  @Test
  void aberta_corpoNaoTemTotais_nemEscolhaDeOutroMorador() throws Exception {
    when(service.get(UID, PID)).thenReturn(open(false));
    String body =
        mvc.perform(get("/api/polls/{id}", PID).with(MockAuth.user(UID, "POLL_MANAGE")))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(body)
        .doesNotContain("votes", "percent", "participatingUnits", "myOptionId", "voter", "unitId");
  }

  @Test
  void votar_repassaQuemEstaLogado_ePadraoNaoTroca() throws Exception {
    when(service.vote(UID, PID, OPTION, false)).thenReturn(open(true));
    mvc.perform(
            put("/api/polls/{id}/vote", PID)
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content(VOTE))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.myOptionId").value(OPTION.toString()));
    verify(service).vote(UID, PID, OPTION, false);
  }

  @Test
  void votar_semOpcao_400() throws Exception {
    mvc.perform(
            put("/api/polls/{id}/vote", PID)
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(service);
  }

  @ParameterizedTest
  @CsvSource({
    "NOT_FOUND,404",
    "NOT_ELIGIBLE,403",
    "POLL_CLOSED,409",
    "UNIT_ALREADY_VOTED,409",
    "INVALID_OPTION,400"
  })
  void errosDoVoto_viramStatus_eNaoRepetemAOpcao(String code, int expected) throws Exception {
    when(service.vote(any(), any(), any(), anyBoolean()))
        .thenThrow(new PollException(code, "mensagem"));
    String body =
        mvc.perform(
                put("/api/polls/{id}/vote", PID)
                    .with(MockAuth.user(UID))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(VOTE))
            .andExpect(status().is(expected))
            .andExpect(jsonPath("$.code").value(code))
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(body).doesNotContain(OPTION.toString());
  }
}
