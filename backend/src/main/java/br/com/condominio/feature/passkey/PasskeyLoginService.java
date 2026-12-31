package br.com.condominio.feature.passkey;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.shared.time.Clock;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yubico.webauthn.AssertionRequest;
import com.yubico.webauthn.AssertionResult;
import com.yubico.webauthn.FinishAssertionOptions;
import com.yubico.webauthn.StartAssertionOptions;
import com.yubico.webauthn.data.AuthenticatorAssertionResponse;
import com.yubico.webauthn.data.ClientAssertionExtensionOutputs;
import com.yubico.webauthn.data.PublicKeyCredential;
import com.yubico.webauthn.data.UserVerificationRequirement;
import com.yubico.webauthn.exception.AssertionFailedException;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Entrada com biometria, sem digitar e-mail (credencial descoberta). Provada a posse do aparelho, a
 * sessão é aberta pelo {@link AuthService} — a mesma do login com senha, com os mesmos bloqueios.
 * Qualquer falha responde igual à senha errada: quem está de fora não descobre se a conta ou o
 * aparelho existem.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PasskeyLoginService {

  private final PasskeyCredentialRepository credentials;
  private final RelyingPartyProvider relyingParty;
  private final ChallengeStore challenges;
  private final AuthService authService;
  private final ObjectMapper objectMapper;
  private final Clock clock;

  public PasskeyOptionsResponse start() {
    AssertionRequest request =
        relyingParty
            .require()
            .startAssertion(
                StartAssertionOptions.builder()
                    .userVerification(UserVerificationRequirement.REQUIRED)
                    .build());
    try {
      JsonNode publicKey = objectMapper.readTree(request.toCredentialsGetJson()).get("publicKey");
      return new PasskeyOptionsResponse(challenges.save(request, null), publicKey);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Falha ao serializar opcoes WebAuthn", e);
    }
  }

  @Transactional
  public AuthService.LoginResult finish(String requestId, JsonNode credential, boolean rememberMe) {
    AssertionRequest request =
        challenges
            .take(requestId, AssertionRequest.class, null)
            .orElseThrow(PasskeyLoginService::rejected);
    PublicKeyCredential<AuthenticatorAssertionResponse, ClientAssertionExtensionOutputs> response =
        parse(credential);
    AssertionResult result;
    try {
      result =
          relyingParty
              .require()
              .finishAssertion(
                  FinishAssertionOptions.builder().request(request).response(response).build());
    } catch (AssertionFailedException | IllegalArgumentException e) {
      log.warn("passkey.login rejected cause={}", e.getClass().getSimpleName());
      throw rejected();
    }
    if (!result.isSuccess() || !result.isUserVerified()) throw rejected();

    PasskeyCredential used =
        credentials
            .findByCredentialId(result.getCredential().getCredentialId().getBase64Url())
            .orElseThrow(PasskeyLoginService::rejected);
    AuthService.LoginResult session = authService.loginVerified(used.getUserId(), rememberMe);
    // Já com a trava do usuário: um reset de senha pode ter removido o aparelho depois da
    // leitura, e gravar o uso o traria de volta.
    if (!credentials.existsByCredentialId(used.getCredentialId())) throw rejected();
    used.recordUse(result.getSignatureCount(), result.isBackedUp(), clock.now());
    log.info("passkey.login userId={} passkeyId={}", used.getUserId(), used.getId());
    return session;
  }

  /** Corpo malformado é recusa, não erro interno. */
  private static PublicKeyCredential<
          AuthenticatorAssertionResponse, ClientAssertionExtensionOutputs>
      parse(JsonNode credential) {
    if (!credential.isObject()) throw rejected();
    try {
      return PublicKeyCredential.parseAssertionResponseJson(credential.toString());
    } catch (IOException | RuntimeException e) {
      throw rejected();
    }
  }

  private static BadCredentialsException rejected() {
    return new BadCredentialsException("Passkey rejected");
  }
}
