package br.com.condominio.feature.nps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.condominio.feature.nps.dto.MyNpsView;
import br.com.condominio.feature.nps.dto.NpsAreaResultView;
import br.com.condominio.feature.nps.dto.NpsBatchRequest;
import br.com.condominio.feature.nps.dto.NpsCommentView;
import br.com.condominio.feature.nps.dto.NpsRatingRequest;
import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.support.MockAuth;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@WebMvcTest(controllers = NpsController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class NpsControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final String VOTE =
      "{\"ratings\":[{\"area\":\"CONCIERGE\",\"score\":9,\"comment\":\"Bom\"}]}";

  @Autowired private MockMvc mvc;
  @MockBean private NpsService service;
  @MockBean private JwtService jwtService;

  private ResultActions submit(String body) throws Exception {
    return mvc.perform(
        put("/api/nps/ratings")
            .with(MockAuth.user(UID))
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  @ParameterizedTest
  @ValueSource(strings = {"/api/nps/results", "/api/nps/mine", "/api/nps/comments"})
  void visitante_naoLeNada(String path) throws Exception {
    mvc.perform(get(path)).andExpect(status().isUnauthorized());
    verifyNoInteractions(service);
  }

  @Test
  void visitante_naoAvalia() throws Exception {
    mvc.perform(put("/api/nps/ratings").contentType(MediaType.APPLICATION_JSON).content(VOTE))
        .andExpect(status().isUnauthorized());
    verifyNoInteractions(service);
  }

  @Test
  void morador_veOsResultados_semOsComentarios() throws Exception {
    when(service.results())
        .thenReturn(
            List.of(
                new NpsAreaResultView(
                    NpsArea.CONCIERGE,
                    new NpsAreaResultView.Result(33, 3, 2, 0, 1),
                    List.of(new NpsAreaResultView.QuarterResult(2026, 1, 33, 3))),
                new NpsAreaResultView(NpsArea.SYNDIC, null, List.of())));

    mvc.perform(get("/api/nps/results").with(MockAuth.user(UID)))
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    """
                    [{"area":"CONCIERGE",
                      "result":{"nps":33,"total":3,"promoters":2,"passives":0,"detractors":1},
                      "quarters":[{"year":2026,"quarter":1,"nps":33,"total":3}]},
                     {"area":"SYNDIC","result":null,"quarters":[]}]
                    """,
                    true));
    mvc.perform(get("/api/nps/comments").with(MockAuth.user(UID)))
        .andExpect(status().isForbidden());
  }

  /** As permissions do Síndico (V49/V52), os papéis avaliados e outras gestões: nada abre. */
  @Test
  void sindicoConselhoEOutrosGestores_naoLeemComentarios() throws Exception {
    mvc.perform(
            get("/api/nps/comments")
                .with(
                    MockAuth.user(
                        UID,
                        "USER_VIEW",
                        "REGISTRATION_VIEW",
                        "ANNOUNCEMENT_MANAGE",
                        "COMPLAINT_RESPOND",
                        "COMPLAINT_MANAGE",
                        "ROLE_ASSIGN",
                        "ROLE_SYNDIC",
                        "ROLE_COUNCIL")))
        .andExpect(status().isForbidden());
    verifyNoInteractions(service);
  }

  @Test
  void gestor_leComentarios_soComAreaMesGrupoETexto() throws Exception {
    when(service.comments())
        .thenReturn(
            List.of(
                new NpsCommentView(NpsArea.CLEANING, "2026-03", NpsGroup.DETRACTOR, "Hall sujo")));
    mvc.perform(get("/api/nps/comments").with(MockAuth.user(UID, "NPS_COMMENT_VIEW")))
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    """
                    [{"area":"CLEANING","month":"2026-03","group":"DETRACTOR","comment":"Hall sujo"}]
                    """,
                    true));
  }

  @Test
  void mine_naoRevelaANotaDeOutroMoradorDaUnidade() throws Exception {
    when(service.mine(UID))
        .thenReturn(
            new MyNpsView(
                true,
                List.of(
                    new MyNpsView.AreaStatus(
                        NpsArea.COUNCIL, false, LocalDate.of(2026, 4, 15), null))));
    mvc.perform(get("/api/nps/mine").with(MockAuth.user(UID)))
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    """
                    {"hasUnit":true,"areas":[{"area":"COUNCIL","canRate":false,
                      "availableFrom":"2026-04-15","mine":null}]}
                    """,
                    true));
  }

  @Test
  void avaliarTudoDeUmaVez_usaQuemEstaLogado_eIgnoraUnidadeNoCorpo() throws Exception {
    when(service.submitAll(any(), any()))
        .thenReturn(
            new MyNpsView(
                true,
                List.of(
                    new MyNpsView.AreaStatus(
                        NpsArea.CONCIERGE,
                        false,
                        LocalDate.of(2026, 4, 15),
                        new MyNpsView.OwnRating(9, "Bom")))));
    submit(
            """
            {"unitId":"%s","ratings":[
              {"area":"CONCIERGE","score":9,"comment":"Bom","unitId":"%s"},
              {"area":"SYNDIC","score":0}]}
            """
                .formatted(UUID.randomUUID(), UUID.randomUUID()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.hasUnit").value(true))
        .andExpect(jsonPath("$.areas[0].availableFrom").value("2026-04-15"));
    verify(service)
        .submitAll(
            UID,
            List.of(
                new NpsRatingRequest(NpsArea.CONCIERGE, 9, "Bom"),
                new NpsRatingRequest(NpsArea.SYNDIC, 0, null)));
  }

  @Test
  void viaAntigaDeUmaAreaPorVez_naoExisteMais() throws Exception {
    mvc.perform(
            post("/api/nps/ratings")
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"area\":\"CONCIERGE\",\"score\":9}"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));
    verifyNoInteractions(service);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{}",
        "{\"ratings\":[]}",
        "{\"ratings\":[null]}",
        "{\"ratings\":[{\"area\":\"CONCIERGE\"}]}",
        "{\"ratings\":[{\"area\":\"CONCIERGE\",\"score\":11}]}",
        "{\"ratings\":[{\"area\":\"CONCIERGE\",\"score\":-1}]}",
        "{\"ratings\":[{\"score\":5}]}",
        "{\"ratings\":[{\"area\":\"POOL\",\"score\":5}]}",
        "{\"ratings\":[{\"area\":\"CONCIERGE\",\"score\":5},{\"area\":\"SYNDIC\",\"score\":12}]}"
      })
  void corpoInvalido_e400(String body) throws Exception {
    submit(body).andExpect(status().isBadRequest());
    verifyNoInteractions(service);
  }

  @Test
  void maisAreasQueAsExistentes_e400() throws Exception {
    String one = "{\"area\":\"SYNDIC\",\"score\":5}";
    submit("{\"ratings\":[%s]}".formatted(String.join(",", Collections.nCopies(7, one))))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(service);
  }

  @Test
  void comentarioTemLimiteDe500() throws Exception {
    submit(
            "{\"ratings\":[{\"area\":\"SYNDIC\",\"score\":5,\"comment\":\"%s\"}]}"
                .formatted("a".repeat(501)))
        .andExpect(status().isBadRequest());
    verifyNoInteractions(service);
  }

  @Test
  void travaE409_semUnidadeE403_eAreaRepetidaE400() throws Exception {
    when(service.submitAll(any(), any()))
        .thenThrow(new NpsException("LOCKED", "a partir de 15/04/2026"))
        .thenThrow(new NpsException("NO_UNIT", "sem unidade"))
        .thenThrow(new NpsException("DUPLICATE_AREA", "repetida"));
    submit(VOTE).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("LOCKED"));
    submit(VOTE).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NO_UNIT"));
    submit(VOTE)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("DUPLICATE_AREA"));
  }

  @Test
  void pedidoNaoMostraNotaNemComentarioSeForParaOLog() {
    NpsRatingRequest one = new NpsRatingRequest(NpsArea.SYNDIC, 3, "segredo");
    assertThat(one.toString()).isEqualTo("NpsRatingRequest");
    assertThat(new NpsBatchRequest(List.of(one)).toString()).isEqualTo("NpsBatchRequest");
  }
}
