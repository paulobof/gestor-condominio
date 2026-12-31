package br.com.condominio.feature.complaint;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.storage.StoredPhoto;
import br.com.condominio.support.MockAuth;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = SyndicComplaintController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class SyndicComplaintControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final UUID CID = ComplaintControllerWebTest.CID;
  private static final String PERM = "COMPLAINT_RESPOND";

  @Autowired private MockMvc mvc;
  @MockBean private SyndicComplaintService service;
  @MockBean private ComplaintPhotoService photos;
  @MockBean private JwtService jwtService;

  @Test
  void withoutPermission_is403_evenWithComplaintManage() throws Exception {
    mvc.perform(get("/api/syndic/complaints").with(MockAuth.user(UID, "COMPLAINT_MANAGE")))
        .andExpect(status().isForbidden());
  }

  @Test
  void list_hasNoAuthorFields() throws Exception {
    when(service.forwarded(anyInt(), anyInt()))
        .thenReturn(
            new PageImpl<>(List.of(ComplaintControllerWebTest.view(ComplaintStatus.FORWARDED))));
    mvc.perform(get("/api/syndic/complaints").with(MockAuth.user(UID, PERM)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].status").value("FORWARDED"))
        .andExpect(jsonPath("$.content[0].authorName").doesNotExist())
        .andExpect(jsonPath("$.content[0].unitCode").doesNotExist())
        .andExpect(jsonPath("$.content[0].authorUserId").doesNotExist());
  }

  @Test
  void accept_passesDateAndActor() throws Exception {
    when(service.acceptWithDueDate(CID, UID, LocalDate.of(2027, 1, 10)))
        .thenReturn(ComplaintControllerWebTest.view(ComplaintStatus.FORWARDED));
    mvc.perform(
            put("/api/syndic/complaints/{id}/due-date", CID)
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"dueDate\":\"2027-01-10\"}"))
        .andExpect(status().isOk());
    verify(service).acceptWithDueDate(CID, UID, LocalDate.of(2027, 1, 10));
  }

  @Test
  void disapprove_blankReason_is400() throws Exception {
    mvc.perform(
            post("/api/syndic/complaints/{id}/disapprove", CID)
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\" \"}"))
        .andExpect(status().isBadRequest());
  }

  @Test
  void notForwarded_is404() throws Exception {
    when(service.detail(CID)).thenThrow(new ComplaintException("NOT_FOUND", "x"));
    mvc.perform(get("/api/syndic/complaints/{id}", CID).with(MockAuth.user(UID, PERM)))
        .andExpect(status().isNotFound());
  }

  @Test
  void photo_returnsImageBytes() throws Exception {
    UUID pid = UUID.randomUUID();
    when(photos.photoForSyndic(CID, pid))
        .thenReturn(new StoredPhoto(new byte[] {1, 2}, "image/jpeg"));
    mvc.perform(
            get("/api/syndic/complaints/{id}/photos/{pid}/file", CID, pid)
                .with(MockAuth.user(UID, PERM)))
        .andExpect(status().isOk())
        .andExpect(content().contentType("image/jpeg"))
        .andExpect(content().bytes(new byte[] {1, 2}));
  }

  @Test
  void photo_withoutPermission_is403() throws Exception {
    mvc.perform(
            get("/api/syndic/complaints/{id}/photos/{pid}/file", CID, UUID.randomUUID())
                .with(MockAuth.user(UID, "COMPLAINT_MANAGE")))
        .andExpect(status().isForbidden());
  }
}
