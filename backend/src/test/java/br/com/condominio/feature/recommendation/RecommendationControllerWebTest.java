package br.com.condominio.feature.recommendation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.condominio.feature.recommendation.dto.RecommendationPhotoView;
import br.com.condominio.feature.recommendation.dto.RecommendationView;
import br.com.condominio.feature.recommendation.dto.ReviewRequest;
import br.com.condominio.feature.recommendation.dto.ReviewView;
import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.storage.StoredPhoto;
import br.com.condominio.support.MockAuth;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Contrato HTTP do {@link RecommendationController} (equivalente automatizado do checklist e2e do
 * Plano 3B, Task 12 Step 3): matriz de autorização {@code @PreAuthorize}, propagação de {@code
 * canModerate} (proteção de PII), serialização e mapeamento exceção→status.
 */
@WebMvcTest(controllers = RecommendationController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class RecommendationControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final UUID UNIT_ID = UUID.randomUUID();
  private static final UUID RID = UUID.randomUUID();
  private static final UUID REVIEW_ID = UUID.randomUUID();
  private static final String MODERATE = "RECOMMENDATION_MODERATE";

  @Autowired private MockMvc mvc;
  @MockBean private RecommendationService service;
  @MockBean private RecommendationReviewService reviewService;
  @MockBean private JwtService jwtService; // dependência do JwtAuthenticationConverter

  private RecommendationView view(RecommendationStatus status) {
    return new RecommendationView(
        RID,
        "Encanador Zé",
        "Zé",
        "11999998888",
        false,
        null,
        null,
        null,
        UID,
        status,
        Instant.now(),
        List.of(),
        List.of(),
        List.of(),
        null,
        null,
        null,
        null,
        null,
        null,
        0,
        0,
        0,
        0);
  }

  private ReviewView reviewView() {
    return new ReviewView(
        REVIEW_ID, "LIKE", 5, "Serviço muito bom.", Instant.now(), true, null, null, true);
  }

  // ---- flag + autenticação básica -------------------------------------------------

  @Test
  void list_authenticated_returns200() throws Exception {
    when(service.list(any(), any(), any()))
        .thenReturn(
            new PageImpl<>(List.of(view(RecommendationStatus.ACTIVE)), PageRequest.of(0, 20), 1));

    mvc.perform(get("/api/recommendations").with(MockAuth.user(UID)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].serviceName").value("Encanador Zé"))
        .andExpect(jsonPath("$.content[0].status").value("ACTIVE"));
  }

  @Test
  void list_semSessao_ehPublico() throws Exception {
    // Leitura aberta a visitante (decisao do controlador dos dados, 2026-08-25).
    mvc.perform(get("/api/recommendations")).andExpect(status().isOk());
    verify(service).list(any(), any(), any());
  }

  // ---- proteção de PII: canModerate propagado ao service --------------------------

  @Test
  void get_passesCanModerateFalse_whenNotModerator() throws Exception {
    when(service.getById(eq(RID), eq(UID), eq(false)))
        .thenReturn(view(RecommendationStatus.ACTIVE));

    mvc.perform(get("/api/recommendations/{id}", RID).with(MockAuth.user(UID)))
        .andExpect(status().isOk());

    verify(service).getById(RID, UID, false);
  }

  @Test
  void get_passesCanModerateTrue_whenModerator() throws Exception {
    when(service.getById(eq(RID), eq(UID), eq(true))).thenReturn(view(RecommendationStatus.HIDDEN));

    mvc.perform(get("/api/recommendations/{id}", RID).with(MockAuth.user(UID, MODERATE)))
        .andExpect(status().isOk());

    verify(service).getById(RID, UID, true);
  }

  // ---- create + validação ---------------------------------------------------------

  @Test
  void create_returns201() throws Exception {
    when(service.create(eq(UID), any(), anyBoolean(), any()))
        .thenReturn(view(RecommendationStatus.ACTIVE));

    mvc.perform(
            post("/api/recommendations")
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"serviceName\":\"Encanador Zé\",\"isResident\":false}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.status").value("ACTIVE"));
  }

  @Test
  void create_blankServiceName_returns400Validation() throws Exception {
    mvc.perform(
            post("/api/recommendations")
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"serviceName\":\"\",\"isResident\":false}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    verify(service, never()).create(any(), any(), anyBoolean(), any());
  }

  @Test
  void create_passesUnitIdFromPrincipal() throws Exception {
    UUID unitId = UUID.randomUUID();
    when(service.create(eq(UID), eq(unitId), eq(true), any()))
        .thenReturn(view(RecommendationStatus.ACTIVE));

    mvc.perform(
            post("/api/recommendations")
                .with(MockAuth.userWithUnit(UID, unitId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"serviceName\":\"Test\",\"isResident\":true}"))
        .andExpect(status().isCreated());

    verify(service).create(eq(UID), eq(unitId), eq(true), any());
  }

  // ---- matriz de autorização: hide exige RECOMMENDATION_MODERATE ------------------

  @Test
  void hide_withoutModerate_returns403() throws Exception {
    mvc.perform(post("/api/recommendations/{id}/hide", RID).with(MockAuth.user(UID)))
        .andExpect(status().isForbidden());
    verify(service, never()).hide(any());
  }

  @Test
  void hide_withModerate_returns204() throws Exception {
    mvc.perform(post("/api/recommendations/{id}/hide", RID).with(MockAuth.user(UID, MODERATE)))
        .andExpect(status().isNoContent());
    verify(service).hide(RID);
  }

  // ---- mapeamento exceção→status --------------------------------------------------

  @Test
  void notFoundException_mapsTo404() throws Exception {
    when(service.getById(eq(RID), eq(UID), eq(false)))
        .thenThrow(new RecommendationException("NOT_FOUND", "não encontrada"));

    mvc.perform(get("/api/recommendations/{id}", RID).with(MockAuth.user(UID)))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("NOT_FOUND"));
  }

  @Test
  void forbiddenException_mapsTo403() throws Exception {
    when(service.getById(eq(RID), eq(UID), eq(false)))
        .thenThrow(new RecommendationException("FORBIDDEN", "sem acesso"));

    mvc.perform(get("/api/recommendations/{id}", RID).with(MockAuth.user(UID)))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("FORBIDDEN"));
  }

  // ---- upload de foto (multipart) -------------------------------------------------

  @Test
  void addPhoto_returns201() throws Exception {
    UUID photoId = UUID.randomUUID();
    when(service.addPhoto(eq(RID), eq(UID), eq(false), any()))
        .thenReturn(new RecommendationPhotoView(photoId, 0, "image/jpeg"));

    MockMultipartFile file =
        new MockMultipartFile("file", "foto.jpg", "image/jpeg", new byte[] {1, 2, 3});

    mvc.perform(
            multipart("/api/recommendations/{id}/photos", RID).file(file).with(MockAuth.user(UID)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.contentType").value("image/jpeg"));
  }

  @Test
  void addPhoto_rejectedByService_mapsTo400() throws Exception {
    when(service.addPhoto(eq(RID), eq(UID), eq(false), any()))
        .thenThrow(new RecommendationException("PHOTO_INVALID_TYPE", "PDF não permitido"));

    MockMultipartFile file =
        new MockMultipartFile("file", "doc.pdf", "application/pdf", new byte[] {1, 2, 3});

    mvc.perform(
            multipart("/api/recommendations/{id}/photos", RID).file(file).with(MockAuth.user(UID)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("PHOTO_INVALID_TYPE"));
  }

  // ---- avaliações -------------------------------------------------------------------

  @Test
  void createReview_semSessao_ehRejeitado() throws Exception {
    mvc.perform(
            post("/api/recommendations/{id}/reviews", RID)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().is4xxClientError());
    verifyNoInteractions(reviewService);
  }

  @Test
  void createReview_comentarioCurto_returns400() throws Exception {
    mvc.perform(
            post("/api/recommendations/{id}/reviews", RID)
                .with(MockAuth.userWithUnit(UID, UNIT_ID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"ok\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    verifyNoInteractions(reviewService);
  }

  @Test
  void createReview_notaForaDeEscala_returns400() throws Exception {
    mvc.perform(
            post("/api/recommendations/{id}/reviews", RID)
                .with(MockAuth.userWithUnit(UID, UNIT_ID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":9,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void listReviews_semSessao_ehPublico() throws Exception {
    when(reviewService.list(eq(RID), isNull(), isNull(), eq(false))).thenReturn(List.of());
    mvc.perform(get("/api/recommendations/{id}/reviews", RID)).andExpect(status().isOk());
  }

  @Test
  void editReview_semSessao_ehRejeitado() throws Exception {
    mvc.perform(
            put("/api/recommendations/{id}/reviews/{rev}", RID, REVIEW_ID)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().is4xxClientError());
    verifyNoInteractions(reviewService);
  }

  @Test
  void editReview_comSessao_delegaParaOServico() throws Exception {
    ReviewRequest req = new ReviewRequest(ReviewSentiment.LIKE, 5, "Serviço muito bom.");
    when(reviewService.edit(eq(RID), eq(REVIEW_ID), eq(UID), eq(false), eq(req)))
        .thenReturn(reviewView());

    mvc.perform(
            put("/api/recommendations/{id}/reviews/{rev}", RID, REVIEW_ID)
                .with(MockAuth.userWithUnit(UID, UNIT_ID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().isOk());

    verify(reviewService).edit(RID, REVIEW_ID, UID, false, req);
  }

  @Test
  void deleteReview_semSessao_ehRejeitado() throws Exception {
    mvc.perform(delete("/api/recommendations/{id}/reviews/{rev}", RID, REVIEW_ID))
        .andExpect(status().is4xxClientError());
    verifyNoInteractions(reviewService);
  }

  @Test
  void deleteReview_comSessao_delegaParaOServico() throws Exception {
    mvc.perform(
            delete("/api/recommendations/{id}/reviews/{rev}", RID, REVIEW_ID)
                .with(MockAuth.userWithUnit(UID, UNIT_ID)))
        .andExpect(status().isNoContent());

    verify(reviewService).delete(RID, REVIEW_ID, UID);
  }

  @Test
  void createReview_semUnidade_returns403() throws Exception {
    // Spec §5.1: "sem unidade -> 403 com código próprio". Nao e corpo invalido (400): e o ator que
    // nao tem direito de avaliar. A tela usa o code para explicar em vez de mostrar erro generico.
    when(reviewService.create(eq(RID), eq(UID), isNull(), eq(false), any()))
        .thenThrow(
            new RecommendationException(
                "REVIEW_REQUIRES_UNIT", "Só moradores com unidade podem avaliar indicações."));

    mvc.perform(
            post("/api/recommendations/{id}/reviews", RID)
                .with(MockAuth.user(UID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("REVIEW_REQUIRES_UNIT"));
  }

  @Test
  void createReview_comUnidade_propagaCanModerateFalse() throws Exception {
    when(reviewService.create(eq(RID), eq(UID), eq(UNIT_ID), eq(false), any()))
        .thenReturn(reviewView());

    mvc.perform(
            post("/api/recommendations/{id}/reviews", RID)
                .with(MockAuth.userWithUnit(UID, UNIT_ID))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sentiment\":\"LIKE\",\"rating\":5,\"text\":\"Serviço muito bom.\"}"))
        .andExpect(status().isCreated());

    verify(reviewService).create(eq(RID), eq(UID), eq(UNIT_ID), eq(false), any());
  }

  @Test
  void listReviews_comModerate_propagaCanModerateTrue() throws Exception {
    // canModerate carrega duas decisoes: revelar PII e enxergar avaliacao de indicacao oculta.
    when(reviewService.list(eq(RID), eq(UID), isNull(), eq(true))).thenReturn(List.of());

    mvc.perform(get("/api/recommendations/{id}/reviews", RID).with(MockAuth.user(UID, MODERATE)))
        .andExpect(status().isOk());

    verify(reviewService).list(RID, UID, null, true);
  }

  @Test
  void hideReview_semModerate_returns403() throws Exception {
    mvc.perform(
            post("/api/recommendations/{id}/reviews/{rev}/hide", RID, REVIEW_ID)
                .with(MockAuth.user(UID)))
        .andExpect(status().isForbidden());
    verifyNoInteractions(reviewService);
  }

  @Test
  void photo_visitor_getsImageBytes() throws Exception {
    UUID pid = UUID.randomUUID();
    when(service.photo(RID, pid)).thenReturn(new StoredPhoto(new byte[] {1, 2}, "image/png"));
    mvc.perform(get("/api/recommendations/{id}/photos/{pid}/file", RID, pid))
        .andExpect(status().isOk())
        .andExpect(content().contentType("image/png"))
        .andExpect(content().bytes(new byte[] {1, 2}));
  }
}
