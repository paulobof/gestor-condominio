package br.com.condominio.feature.passkey;

import java.net.URI;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * RP ID e origens aceitas no ambiente. O RP ID é o domínio ao qual as passkeys ficam presas:
 * mudá-lo depois invalida todas as cadastradas.
 *
 * <p>Ordem do RP ID: valor explícito; domínio do cookie de sessão, se o frontend estiver nele
 * (cobre {@code app.exemplo.com.br} e {@code exemplo.com.br}); host do frontend. As origens são as
 * explícitas ou as do CORS, descartando as que não pertencem ao RP ID ou não são seguras — o
 * navegador recusaria de qualquer forma.
 */
record WebAuthnSettings(String rpId, Set<String> origins) {

  /** Vazio quando não há configuração utilizável: a biometria fica indisponível, o resto segue. */
  static Optional<WebAuthnSettings> resolve(
      String explicitRpId,
      String cookieDomain,
      String frontendUrl,
      String explicitOrigins,
      String corsOrigins) {
    String rpId = resolveRpId(explicitRpId, cookieDomain, frontendUrl);
    if (rpId == null || isIpAddress(rpId)) return Optional.empty();

    String candidates = isBlank(explicitOrigins) ? corsOrigins : explicitOrigins;
    if (isBlank(candidates)) return Optional.empty();
    Set<String> origins = new LinkedHashSet<>();
    Arrays.stream(candidates.split(","))
        .map(o -> normalizeOrigin(o, rpId))
        .flatMap(Optional::stream)
        .forEach(origins::add);
    return origins.isEmpty() ? Optional.empty() : Optional.of(new WebAuthnSettings(rpId, origins));
  }

  private static String resolveRpId(String explicit, String cookieDomain, String frontendUrl) {
    if (!isBlank(explicit)) return explicit.strip().toLowerCase(Locale.ROOT);
    String frontendHost = parse(frontendUrl).map(URI::getHost).orElse(null);
    if (frontendHost == null) return null;
    frontendHost = frontendHost.toLowerCase(Locale.ROOT);
    if (!isBlank(cookieDomain)) {
      String domain = cookieDomain.strip().replaceFirst("^\\.", "").toLowerCase(Locale.ROOT);
      if (belongsTo(frontendHost, domain)) return domain;
    }
    return frontendHost;
  }

  private static Optional<String> normalizeOrigin(String origin, String rpId) {
    return parse(origin)
        .filter(u -> u.getHost() != null && u.getScheme() != null)
        .filter(u -> belongsTo(u.getHost().toLowerCase(Locale.ROOT), rpId))
        .filter(
            u ->
                "https".equalsIgnoreCase(u.getScheme())
                    || ("http".equalsIgnoreCase(u.getScheme()) && "localhost".equals(u.getHost())))
        .map(u -> (u.getScheme() + "://" + u.getAuthority()).toLowerCase(Locale.ROOT));
  }

  private static boolean belongsTo(String host, String domain) {
    return host.equals(domain) || host.endsWith("." + domain);
  }

  private static boolean isIpAddress(String host) {
    return host.matches("[0-9.]+") || host.contains(":");
  }

  private static Optional<URI> parse(String value) {
    if (isBlank(value)) return Optional.empty();
    try {
      return Optional.of(URI.create(value.strip()));
    } catch (IllegalArgumentException e) {
      return Optional.empty();
    }
  }

  private static boolean isBlank(String s) {
    return s == null || s.isBlank();
  }
}
