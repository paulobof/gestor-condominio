package br.com.condominio.feature.passkey;

import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.passkey.dto.PasskeyView;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.yubico.webauthn.FinishRegistrationOptions;
import com.yubico.webauthn.RegistrationResult;
import com.yubico.webauthn.StartRegistrationOptions;
import com.yubico.webauthn.data.AuthenticatorAttachment;
import com.yubico.webauthn.data.AuthenticatorAttestationResponse;
import com.yubico.webauthn.data.AuthenticatorSelectionCriteria;
import com.yubico.webauthn.data.ClientRegistrationExtensionOutputs;
import com.yubico.webauthn.data.PublicKeyCredential;
import com.yubico.webauthn.data.PublicKeyCredentialCreationOptions;
import com.yubico.webauthn.data.ResidentKeyRequirement;
import com.yubico.webauthn.data.UserIdentity;
import com.yubico.webauthn.data.UserVerificationRequirement;
import com.yubico.webauthn.exception.RegistrationFailedException;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Aparelhos que entram com biometria, do ponto de vista do dono da conta: cadastrar (com a senha
 * atual), listar e remover. Toda consulta é filtrada pelo usuário logado.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PasskeyService {

  static final int MAX_PER_USER = 10;

  private final PasskeyCredentialRepository credentials;
  private final UserRepository users;
  private final UserEmailRepository emails;
  private final PasswordEncoder passwordEncoder;
  private final LoginAttemptTracker attemptTracker;
  private final RelyingPartyProvider relyingParty;
  private final ChallengeStore challenges;
  private final ObjectMapper objectMapper;

  @Transactional(readOnly = true)
  public List<PasskeyView> list(UUID userId) {
    return credentials.findByUserIdOrderByCreatedAtDesc(userId).stream()
        .map(PasskeyView::from)
        .toList();
  }

  /**
   * Confirma a senha atual e abre o desafio, que fica preso a este usuário: concluir o cadastro sem
   * ter passado por aqui não é possível. Senha errada conta para o mesmo bloqueio do login, para a
   * confirmação não virar atalho de força bruta com uma sessão esquecida aberta.
   */
  @Transactional(readOnly = true)
  public PasskeyOptionsResponse startRegistration(UUID userId, String currentPassword) {
    User user = requireActive(userId);
    if (attemptTracker.isLocked(userId)) {
      throw new PasskeyException(
          "TOO_MANY_ATTEMPTS", "Muitas tentativas. Tente novamente mais tarde.");
    }
    if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
      attemptTracker.recordFailure(userId);
      throw new PasskeyException("INVALID_PASSWORD", "Senha atual incorreta.");
    }
    attemptTracker.recordSuccess(userId);
    requireRoom(userId);

    String email =
        emails
            .findPrimaryByUserId(userId)
            .map(UserEmail::getEmail)
            .orElseThrow(PasskeyService::userNotFound);
    PublicKeyCredentialCreationOptions options =
        relyingParty
            .require()
            .startRegistration(
                StartRegistrationOptions.builder()
                    .user(
                        UserIdentity.builder()
                            .name(email)
                            .displayName(user.getFullName())
                            .id(WebAuthnCredentialAdapter.toHandle(userId))
                            .build())
                    .authenticatorSelection(
                        AuthenticatorSelectionCriteria.builder()
                            .authenticatorAttachment(AuthenticatorAttachment.PLATFORM)
                            .residentKey(ResidentKeyRequirement.REQUIRED)
                            .userVerification(UserVerificationRequirement.REQUIRED)
                            .build())
                    .build());
    try {
      JsonNode publicKey =
          objectMapper.readTree(options.toCredentialsCreateJson()).get("publicKey");
      PendingRegistration pending = new PendingRegistration(options, user.getPasswordHash());
      return new PasskeyOptionsResponse(challenges.save(pending, userId), publicKey);
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("Falha ao serializar opcoes WebAuthn", e);
    }
  }

  /**
   * Conclui o cadastro, com a mesma trava por usuário da entrada e do encerramento de sessões. Só
   * vale se a senha confirmada no início ainda for a da conta: reset e troca de senha derrubam o
   * cadastro que ficou aberto, e conta removida ou desativada não ganha aparelho novo.
   */
  @Transactional
  public PasskeyView finishRegistration(
      UUID userId, String requestId, JsonNode credential, String deviceName) {
    users.lockSessions(userId);
    User user = requireActive(userId);
    requireRoom(userId);
    PublicKeyCredentialCreationOptions options =
        challenges
            .take(requestId, PendingRegistration.class, userId)
            .filter(p -> p.passwordHash().equals(user.getPasswordHash()))
            .map(PendingRegistration::options)
            .orElseThrow(PasskeyService::registrationExpired);
    PublicKeyCredential<AuthenticatorAttestationResponse, ClientRegistrationExtensionOutputs>
        response = parse(credential);
    RegistrationResult result;
    try {
      result =
          relyingParty
              .require()
              .finishRegistration(
                  FinishRegistrationOptions.builder().request(options).response(response).build());
    } catch (RegistrationFailedException | IllegalArgumentException e) {
      log.warn(
          "passkey.register rejected userId={} cause={}", userId, e.getClass().getSimpleName());
      throw registrationFailed();
    }
    try {
      PasskeyCredential saved =
          credentials.saveAndFlush(
              PasskeyCredential.register(
                  userId,
                  result.getKeyId().getId().getBase64Url(),
                  result.getPublicKeyCose().getBytes(),
                  result.getSignatureCount(),
                  result.isBackupEligible(),
                  result.isBackedUp(),
                  deviceName));
      log.info("passkey.registered userId={} passkeyId={}", userId, saved.getId());
      return PasskeyView.from(saved);
    } catch (DataIntegrityViolationException e) {
      throw registrationFailed(); // mesmo identificador cadastrado em paralelo
    }
  }

  /** Aparelho de outra pessoa responde igual a inexistente. */
  @Transactional
  public void remove(UUID userId, UUID passkeyId) {
    // Mesma trava da entrada: sem ela, uma entrada em curso regrava o aparelho e desfaz a remoção.
    users.lockSessions(userId);
    PasskeyCredential credential =
        credentials
            .findByIdAndUserId(passkeyId, userId)
            .orElseThrow(() -> new PasskeyException("NOT_FOUND", "Aparelho não encontrado."));
    credentials.delete(credential);
    log.info("passkey.removed userId={} passkeyId={}", userId, passkeyId);
  }

  private void requireRoom(UUID userId) {
    if (credentials.countByUserId(userId) >= MAX_PER_USER) {
      throw new PasskeyException(
          "LIMIT_REACHED",
          "Você já tem " + MAX_PER_USER + " aparelhos. Remova um para cadastrar outro.");
    }
  }

  private User requireActive(UUID userId) {
    return users
        .findById(userId)
        .filter(u -> u.getStatus() == UserStatus.ACTIVE)
        .orElseThrow(PasskeyService::userNotFound);
  }

  private static PasskeyException userNotFound() {
    return new PasskeyException("NOT_FOUND", "Usuário não encontrado.");
  }

  /** Corpo malformado é recusa, não erro interno. */
  private static PublicKeyCredential<
          AuthenticatorAttestationResponse, ClientRegistrationExtensionOutputs>
      parse(JsonNode credential) {
    if (!credential.isObject()) throw registrationFailed();
    try {
      return PublicKeyCredential.parseRegistrationResponseJson(credential.toString());
    } catch (IOException | RuntimeException e) {
      throw registrationFailed();
    }
  }

  /** Prazo vencido, desafio já usado ou senha trocada no meio do caminho: só recomeçando. */
  private static PasskeyException registrationExpired() {
    return new PasskeyException(
        "REGISTRATION_EXPIRED",
        "O cadastro da biometria expirou. Digite sua senha atual e comece de novo.");
  }

  private static PasskeyException registrationFailed() {
    return new PasskeyException(
        "REGISTRATION_FAILED", "Não foi possível cadastrar a biometria. Tente de novo.");
  }

  /**
   * @param passwordHash hash da senha confirmada ao abrir o cadastro; tem sal, então muda a cada
   *     troca, mesmo para uma senha igual
   */
  private record PendingRegistration(
      PublicKeyCredentialCreationOptions options, String passwordHash) {}
}
