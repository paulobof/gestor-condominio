package br.com.condominio.feature.complaint.syndic;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import br.com.condominio.feature.complaint.ComplaintException;
import br.com.condominio.feature.complaint.DispatchChannel;
import br.com.condominio.feature.complaint.batch.dto.ComplaintBatchView;
import br.com.condominio.feature.complaint.email.EmailDraft;
import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.support.MockAuth;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = ComplaintSyndicDispatchController.class)
@Import({SecurityConfig.class, JwtAuthenticationConverter.class})
class ComplaintSyndicDispatchControllerWebTest {

  private static final UUID UID = UUID.randomUUID();
  private static final String PERM = "COMPLAINT_MANAGE";

  @Autowired private MockMvc mvc;
  @MockBean private SyndicContactService contacts;
  @MockBean private SyndicDispatchService dispatch;
  @MockBean private SyndicEmailService emails;
  @MockBean private JwtService jwtService;

  @Test
  void contact_showsMaskedDestinationAndConfiguredNumber() throws Exception {
    when(contacts.resolve())
        .thenReturn(new SyndicContact(SyndicContact.Source.USER, "11988887777"));
    when(contacts.configuredPhone()).thenReturn("11977776666");
    mvc.perform(get("/api/admin/complaints/syndic/contact").with(MockAuth.user(UID, PERM)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.source").value("USER"))
        .andExpect(jsonPath("$.available").value(true))
        .andExpect(jsonPath("$.maskedPhone").value("••••7777"))
        .andExpect(jsonPath("$.configuredPhone").value("11977776666"));
  }

  @Test
  void withoutPermission_is403() throws Exception {
    mvc.perform(get("/api/admin/complaints/syndic/contact").with(MockAuth.user(UID)))
        .andExpect(status().isForbidden());
    mvc.perform(
            post("/api/admin/complaints/syndic/charge")
                .with(MockAuth.user(UID, "COMPLAINT_RESPOND"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"ids\":[\"" + UUID.randomUUID() + "\"]}"))
        .andExpect(status().isForbidden());
  }

  @Test
  void setPhone_passesActor() throws Exception {
    when(contacts.resolve()).thenReturn(SyndicContact.none());
    mvc.perform(
            put("/api/admin/complaints/syndic/contact")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"phone\":\"11 97777-6666\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.available").value(false));
    verify(contacts).setConfiguredPhone("11 97777-6666", UID);
  }

  @Test
  void sendBatch_201_andStaleIs409() throws Exception {
    UUID id = UUID.randomUUID();
    String body = "{\"ids\":[\"" + id + "\"],\"expectedText\":\"T\"}";
    when(dispatch.sendBatch(List.of(id), "T", UID))
        .thenReturn(
            new ComplaintBatchView(
                UUID.randomUUID(), Instant.now(), "G", 1, "T", DispatchChannel.WHATSAPP));
    mvc.perform(
            post("/api/admin/complaints/syndic/send-batch")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isCreated());
    when(dispatch.sendBatch(any(), eq("T"), any()))
        .thenThrow(new ComplaintException("BATCH_STALE", "mudou"));
    mvc.perform(
            post("/api/admin/complaints/syndic/send-batch")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("BATCH_STALE"));
  }

  @Test
  void charge_noContactIs422() throws Exception {
    when(dispatch.charge(any(), any()))
        .thenThrow(new ComplaintException("NO_SYNDIC_CONTACT", "sem destino"));
    mvc.perform(
            post("/api/admin/complaints/syndic/charge")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"ids\":[\"" + UUID.randomUUID() + "\"]}"))
        .andExpect(status().isUnprocessableEntity());
  }

  @Test
  void email_onlyForWhoManagesComplaints() throws Exception {
    String ids = "\"ids\":[\"" + UUID.randomUUID() + "\"]";
    var other = MockAuth.user(UID, "COMPLAINT_RESPOND", "COMPLAINT_CATALOG_MANAGE", "USER_MANAGE");
    String base = "/api/admin/complaints/syndic/email";
    mvc.perform(get(base).with(other)).andExpect(status().isForbidden());
    mvc.perform(get(base)).andExpect(status().isUnauthorized());
    mvc.perform(
            put(base)
                .with(other)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"to\":\"a@b.com\",\"cc\":[]}"))
        .andExpect(status().isForbidden());
    for (String action : List.of("confirm-batch", "charge-preview", "confirm-charge")) {
      mvc.perform(
              post(base + "/" + action)
                  .with(other)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{" + ids + ",\"expectedText\":\"T\"}"))
          .andExpect(status().isForbidden());
    }
    verifyNoInteractions(emails, dispatch);
  }

  @Test
  void email_getAndPut() throws Exception {
    var view = new SyndicEmailView("sindica@example.com", List.of("c1@example.com"));
    when(emails.get()).thenReturn(view);
    when(emails.save("sindica@example.com", List.of("c1@example.com"), UID)).thenReturn(view);
    mvc.perform(get("/api/admin/complaints/syndic/email").with(MockAuth.user(UID, PERM)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.to").value("sindica@example.com"))
        .andExpect(jsonPath("$.cc[0]").value("c1@example.com"));
    mvc.perform(
            put("/api/admin/complaints/syndic/email")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"to\":\"sindica@example.com\",\"cc\":[\"c1@example.com\"]}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.to").value("sindica@example.com"));
  }

  @Test
  void email_confirmations_passActor_andMapErrors() throws Exception {
    UUID id = UUID.randomUUID();
    String body = "{\"ids\":[\"" + id + "\"],\"expectedText\":\"T\"}";
    when(dispatch.confirmBatchByEmail(List.of(id), "T", UID))
        .thenReturn(
            new ComplaintBatchView(
                UUID.randomUUID(), Instant.now(), "G", 1, "T", DispatchChannel.EMAIL));
    when(dispatch.previewChargeEmail(List.of(id))).thenReturn(new EmailDraft("A", "C"));
    when(dispatch.confirmChargeByEmail(List.of(id), "T", UID))
        .thenThrow(new ComplaintException("CHARGE_STALE", "mudou"));
    String base = "/api/admin/complaints/syndic/email/";
    mvc.perform(
            post(base + "confirm-batch")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.channel").value("EMAIL"));
    mvc.perform(
            post(base + "charge-preview")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.subject").value("A"))
        .andExpect(jsonPath("$.body").value("C"));
    mvc.perform(
            post(base + "confirm-charge")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("CHARGE_STALE"));
    when(dispatch.confirmBatchByEmail(any(), any(), any()))
        .thenThrow(new ComplaintException("NO_SYNDIC_EMAIL", "sem destino"));
    mvc.perform(
            post(base + "confirm-batch")
                .with(MockAuth.user(UID, PERM))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
        .andExpect(status().isUnprocessableEntity());
  }
}
