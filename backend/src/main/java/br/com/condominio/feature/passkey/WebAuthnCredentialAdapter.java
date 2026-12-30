package br.com.condominio.feature.passkey;

import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import com.yubico.webauthn.CredentialRepository;
import com.yubico.webauthn.RegisteredCredential;
import com.yubico.webauthn.data.ByteArray;
import com.yubico.webauthn.data.PublicKeyCredentialDescriptor;
import com.yubico.webauthn.data.exception.Base64UrlException;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Liga a biblioteca de WebAuthn às nossas tabelas. "Username" é o e-mail primário (é o que o
 * seletor de passkeys do aparelho mostra); "user handle" são os 16 bytes do id do usuário, que não
 * carregam dado pessoal.
 */
@Component
@RequiredArgsConstructor
public class WebAuthnCredentialAdapter implements CredentialRepository {

  private final PasskeyCredentialRepository credentials;
  private final UserEmailRepository emails;

  static ByteArray toHandle(UUID userId) {
    return new ByteArray(
        ByteBuffer.allocate(16)
            .putLong(userId.getMostSignificantBits())
            .putLong(userId.getLeastSignificantBits())
            .array());
  }

  static Optional<UUID> toUserId(ByteArray handle) {
    if (handle.size() != 16) return Optional.empty();
    ByteBuffer b = ByteBuffer.wrap(handle.getBytes());
    return Optional.of(new UUID(b.getLong(), b.getLong()));
  }

  @Override
  public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String username) {
    return emails
        .findActiveByEmailIgnoreCase(username)
        .map(e -> credentials.findByUserIdOrderByCreatedAtDesc(e.getUserId()))
        .orElseGet(List::of)
        .stream()
        .map(c -> PublicKeyCredentialDescriptor.builder().id(credentialId(c)).build())
        .collect(Collectors.toSet());
  }

  @Override
  public Optional<ByteArray> getUserHandleForUsername(String username) {
    return emails.findActiveByEmailIgnoreCase(username).map(e -> toHandle(e.getUserId()));
  }

  @Override
  public Optional<String> getUsernameForUserHandle(ByteArray userHandle) {
    return toUserId(userHandle).flatMap(emails::findPrimaryByUserId).map(UserEmail::getEmail);
  }

  @Override
  public Optional<RegisteredCredential> lookup(ByteArray credentialId, ByteArray userHandle) {
    return credentials
        .findByCredentialId(credentialId.getBase64Url())
        .filter(c -> toHandle(c.getUserId()).equals(userHandle))
        .map(this::toRegistered);
  }

  @Override
  public Set<RegisteredCredential> lookupAll(ByteArray credentialId) {
    return credentials
        .findByCredentialId(credentialId.getBase64Url())
        .map(this::toRegistered)
        .map(Set::of)
        .orElseGet(Set::of);
  }

  private RegisteredCredential toRegistered(PasskeyCredential c) {
    return RegisteredCredential.builder()
        .credentialId(credentialId(c))
        .userHandle(toHandle(c.getUserId()))
        .publicKeyCose(new ByteArray(c.getPublicKeyCose()))
        .signatureCount(c.getSignatureCount())
        .backupEligible(c.isBackupEligible())
        .backupState(c.isBackedUp())
        .build();
  }

  private static ByteArray credentialId(PasskeyCredential c) {
    try {
      return ByteArray.fromBase64Url(c.getCredentialId());
    } catch (Base64UrlException e) {
      throw new IllegalStateException("Credential id invalido em passkey " + c.getId(), e);
    }
  }
}
