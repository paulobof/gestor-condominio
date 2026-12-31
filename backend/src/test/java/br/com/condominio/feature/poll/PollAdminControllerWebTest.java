package br.com.condominio.feature.poll;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.condominio.feature.poll.dto.PollAdminView;
import br.com.condominio.feature.poll.dto.PollOptionView;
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
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebMvcTest(controllers = PollAdminController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class PollAdminControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final UUID PID = UUID.randomUUID();
  private static final String BODY =
      """
      {"title":"Cor","options":["Azul","Verde"],"closesAt":"2099-01-01T12:00:00Z"}
      """;

  @Autowired private MockMvc mvc;
  @MockBean private PollAdminService service;
  @MockBean private JwtService jwtService;

  private static MockHttpServletRequestBuilder call(String method, String suffix) {
    return request(HttpMethod.valueOf(method), "/api/admin/polls" + suffix.replace("ID", "" + PID))
        .contentType(MediaType.APPLICATION_JSON)
        .content(BODY);
  }

  /** Todos os endpoints, sem exceção. Outras permissions de gestão não servem. */
  @ParameterizedTest
  @CsvSource({
    "GET,/",
    "GET,/ID",
    "POST,/",
    "PUT,/ID",
    "POST,/ID/open",
    "PUT,/ID/deadline",
    "POST,/ID/close",
    "DELETE,/ID"
  })
  void semPollManage_403_eVisitante_401(String method, String suffix) throws Exception {
    String path = suffix.equals("/") ? "" : suffix;
    mvc.perform(call(method, path).with(MockAuth.master(UID, "COMPLAINT_MANAGE", "ROLE_ASSIGN")))
        .andExpect(status().isForbidden());
    mvc.perform(call(method, path)).andExpect(status().isUnauthorized());
    verifyNoInteractions(service);
  }

  @Test
  void aberta_gestaoVeSoQuantasUnidadesVotaram() throws Exception {
    when(service.get(PID))
        .thenReturn(
            new PollAdminView(
                PID,
                "Cor",
                null,
                PollStatus.OPEN,
                Instant.now(),
                Instant.now(),
                Instant.now(),
                null,
                List.of(new PollOptionView(UUID.randomUUID(), "Azul", null, null)),
                7));
    String body =
        mvc.perform(get("/api/admin/polls/{id}", PID).with(MockAuth.user(UID, "POLL_MANAGE")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.participatingUnits").value(7))
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(body).doesNotContain("votes", "percent", "voter", "unitId", "myOption");
  }

  @Test
  void criar_201() throws Exception {
    mvc.perform(call("POST", "").with(MockAuth.user(UID, "POLL_MANAGE")))
        .andExpect(status().isCreated());
    verify(service).create(eq(UID), any());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"title\":\" \",\"options\":[\"A\",\"B\"],\"closesAt\":\"2099-01-01T12:00:00Z\"}",
        "{\"title\":\"T\",\"options\":[\"A\"],\"closesAt\":\"2099-01-01T12:00:00Z\"}",
        "{\"title\":\"T\",\"options\":[\"A\",\"\"],\"closesAt\":\"2099-01-01T12:00:00Z\"}",
        "{\"title\":\"T\",\"options\":[\"A\",\"B\"]}"
      })
  void criar_invalido_400(String json) throws Exception {
    mvc.perform(
            post("/api/admin/polls")
                .with(MockAuth.user(UID, "POLL_MANAGE"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    verifyNoInteractions(service);
  }
}
