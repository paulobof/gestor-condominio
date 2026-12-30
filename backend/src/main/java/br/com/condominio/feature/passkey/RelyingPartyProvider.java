package br.com.condominio.feature.passkey;

import br.com.condominio.shared.web.FrontendLinks;
import com.yubico.webauthn.CredentialRepository;
import com.yubico.webauthn.RelyingParty;
import com.yubico.webauthn.data.AttestationConveyancePreference;
import com.yubico.webauthn.data.PublicKeyCredentialParameters;
import com.yubico.webauthn.data.RelyingPartyIdentity;
import java.util.List;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Monta o {@link RelyingParty} do ambiente. Configuração ausente ou inválida não derruba o backend:
 * a biometria responde indisponível e o login com senha segue normal.
 */
@Component
@EnableConfigurationProperties(WebAuthnProperties.class)
@Slf4j
public class RelyingPartyProvider {

  private final Optional<RelyingParty> relyingParty;

  public RelyingPartyProvider(
      WebAuthnProperties props,
      FrontendLinks frontendLinks,
      CredentialRepository credentials,
      @Value("${app.security.cookie.domain:}") String cookieDomain,
      @Value("${app.security.cors.allowed-origins:}") String corsOrigins) {
    Optional<WebAuthnSettings> settings =
        WebAuthnSettings.resolve(
            props.getRpId(),
            cookieDomain,
            frontendLinks.base(),
            props.getAllowedOrigins(),
            corsOrigins);
    this.relyingParty = settings.map(s -> build(s, props.getRpName(), credentials));
    settings.ifPresentOrElse(
        s -> log.info("passkey.config rpId={} origins={}", s.rpId(), s.origins()),
        () -> log.warn("passkey.config sem RP ID/origem utilizavel: biometria indisponivel"));
  }

  public RelyingParty require() {
    return relyingParty.orElseThrow(
        () ->
            new PasskeyException(
                "PASSKEY_UNAVAILABLE", "Entrada com biometria indisponível agora."));
  }

  private static RelyingParty build(
      WebAuthnSettings settings, String rpName, CredentialRepository credentials) {
    return RelyingParty.builder()
        .identity(RelyingPartyIdentity.builder().id(settings.rpId()).name(rpName).build())
        .credentialRepository(credentials)
        .origins(settings.origins())
        // Comparação exata da origem: sem subdomínios nem portas implícitas.
        .allowOriginSubdomain(false)
        .allowOriginPort(false)
        // Os que os aparelhos usam: Apple/Google (ES256), Windows Hello (RS256) e EdDSA.
        .preferredPubkeyParams(
            List.of(
                PublicKeyCredentialParameters.ES256,
                PublicKeyCredentialParameters.EdDSA,
                PublicKeyCredentialParameters.RS256))
        // Não interessa o modelo do aparelho (e não pedimos esse dado).
        .attestationConveyancePreference(AttestationConveyancePreference.NONE)
        // Contador que não avança = credencial possivelmente clonada → recusa. 0/0 (passkeys
        // sincronizadas) é aceito, como manda a especificação.
        .validateSignatureCounter(true)
        .build();
  }
}
