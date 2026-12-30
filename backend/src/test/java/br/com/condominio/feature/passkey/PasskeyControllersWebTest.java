package br.com.condominio.feature.passkey;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.RefreshCookieWriter;
import br.com.condominio.feature.auth.dto.AuthenticatedUserView;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.passkey.dto.PasskeyView;
import br.com.condominio.shared.security.JwtAuthenticationConverter;
import br.com.condominio.shared.security.JwtService;
import br.com.condominio.shared.security.SecurityConfig;
import br.com.condominio.support.MockAuth;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Contrato HTTP da biometria: entrada pública e gestão dos aparelhos do usuário logado. */
@WebMvcTest(controllers = {PasskeyController.class, PasskeyLoginController.class})
@Import({SecurityConfig.class, JwtAuthenticationConverter.class, RefreshCookieWriter.class})
class PasskeyControllersWebTest {

  private static final UUID ME = UUID.randomUUID();
  private static final String LOGIN = "/api/auth/login/passkey";
  private static final String MINE = "/api/users/me/passkeys";

  @Autowired private MockMvc mvc;
  @MockBean private PasskeyService service;
  @MockBean private PasskeyLoginService loginService;
  @MockBean private JwtService jwtService;

  private static MockHttpServletRequestBuilder json(String url, String body) {
    return post(url).contentType(MediaType.APPLICATION_JSON).content(body);
  }

  private static AuthService.LoginResult session(Duration maxAge) {
    return new AuthService.LoginResult(
        "acc",
        "ref",
        maxAge,
        new AuthenticatedUserView(
            ME, "Ana", "Ana", "ana@x.com", null, false, List.of(), List.of(), false));
  }

  // ===== entrada =====

  @Test
  void opcoesDeEntrada_saoPublicas() throws Exception {
    when(loginService.start())
        .thenReturn(
            new PasskeyOptionsResponse(
                "req-1", new ObjectMapper().readTree("{\"challenge\":\"abc\"}")));

    mvc.perform(post(LOGIN + "/options"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.requestId").value("req-1"))
        .andExpect(jsonPath("$.publicKey.challenge").value("abc"));
  }

  @Test
  void entrada_devolveAMesmaRespostaECookieDoLoginComSenha() throws Exception {
    when(loginService.finish(eq("req-1"), any(), eq(true)))
        .thenReturn(session(Duration.ofDays(30)));
    when(loginService.finish(eq("req-1"), any(), eq(false))).thenReturn(session(null));

    mvc.perform(json(LOGIN, "{\"requestId\":\"req-1\",\"credential\":{},\"rememberMe\":true}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.accessToken").value("acc"))
        .andExpect(jsonPath("$.user.email").value("ana@x.com"))
        .andExpect(header().string("Set-Cookie", containsString("refresh_token=ref")))
        .andExpect(header().string("Set-Cookie", containsString("HttpOnly")))
        .andExpect(header().string("Set-Cookie", containsString("Max-Age=2592000")));
    mvc.perform(json(LOGIN, "{\"requestId\":\"req-1\",\"credential\":{}}"))
        .andExpect(status().isOk())
        .andExpect(header().string("Set-Cookie", not(containsString("Max-Age"))));
  }

  @Test
  void entradaRecusada_respondeIgualASenhaErrada() throws Exception {
    when(loginService.finish(any(), any(), anyBoolean()))
        .thenThrow(new BadCredentialsException("motivo interno"));

    mvc.perform(json(LOGIN, "{\"requestId\":\"x\",\"credential\":{}}"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
        .andExpect(jsonPath("$.message").value(not(containsString("motivo"))))
        .andExpect(header().doesNotExist("Set-Cookie"));
  }

  @Test
  void entrada_semConfiguracaoNoAmbiente_responde503() throws Exception {
    when(loginService.start()).thenThrow(new PasskeyException("PASSKEY_UNAVAILABLE", "Fora."));

    mvc.perform(post(LOGIN + "/options"))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("PASSKEY_UNAVAILABLE"));
  }

  @Test
  void entrada_corpoIncompleto_responde400() throws Exception {
    mvc.perform(json(LOGIN, "{\"requestId\":\"\"}")).andExpect(status().isBadRequest());
    verifyNoInteractions(loginService);
  }

  // ===== meus aparelhos =====

  @Test
  void gestao_exigeLogin() throws Exception {
    mvc.perform(get(MINE)).andExpect(status().isUnauthorized());
    mvc.perform(json(MINE + "/options", "{\"currentPassword\":\"x\"}"))
        .andExpect(status().isUnauthorized());
    mvc.perform(json(MINE, "{\"requestId\":\"x\",\"credential\":{}}"))
        .andExpect(status().isUnauthorized());
    mvc.perform(delete(MINE + "/" + UUID.randomUUID())).andExpect(status().isUnauthorized());
    verifyNoInteractions(service);
  }

  @Test
  void lista_soDoUsuarioLogado_semChaveNemIdentificadorDaCredencial() throws Exception {
    when(service.list(ME))
        .thenReturn(
            List.of(new PasskeyView(UUID.randomUUID(), "Celular", Instant.EPOCH, Instant.EPOCH)));

    mvc.perform(get(MINE).with(MockAuth.user(ME)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].deviceName").value("Celular"))
        .andExpect(jsonPath("$[0].lastUsedAt").exists())
        .andExpect(jsonPath("$[0].credentialId").doesNotExist())
        .andExpect(jsonPath("$[0].publicKeyCose").doesNotExist());
  }

  @Test
  void cadastro_senhaErrada_responde400ParaNaoDerrubarASessao() throws Exception {
    when(service.startRegistration(ME, "errada"))
        .thenThrow(new PasskeyException("INVALID_PASSWORD", "Senha atual incorreta."));

    mvc.perform(json(MINE + "/options", "{\"currentPassword\":\"errada\"}").with(MockAuth.user(ME)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("INVALID_PASSWORD"));
    mvc.perform(json(MINE + "/options", "{}").with(MockAuth.user(ME)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
  }

  @Test
  void cadastro_conclui_responde201() throws Exception {
    when(service.finishRegistration(eq(ME), eq("req-1"), any(), eq("Celular")))
        .thenReturn(new PasskeyView(UUID.randomUUID(), "Celular", Instant.EPOCH, null));

    mvc.perform(
            json(MINE, "{\"requestId\":\"req-1\",\"credential\":{},\"deviceName\":\"Celular\"}")
                .with(MockAuth.user(ME)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.deviceName").value("Celular"));
  }

  @Test
  void remocao_usaOUsuarioDaSessao_eAlheioResponde404() throws Exception {
    UUID mine = UUID.randomUUID();
    UUID foreign = UUID.randomUUID();
    doThrow(new PasskeyException("NOT_FOUND", "Aparelho não encontrado."))
        .when(service)
        .remove(ME, foreign);

    mvc.perform(delete(MINE + "/" + mine).with(MockAuth.user(ME)))
        .andExpect(status().isNoContent());
    verify(service).remove(ME, mine);
    mvc.perform(delete(MINE + "/" + foreign).with(MockAuth.user(ME)))
        .andExpect(status().isNotFound());
  }
}
