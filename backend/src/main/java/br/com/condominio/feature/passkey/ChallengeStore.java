package br.com.condominio.feature.passkey;

import br.com.condominio.shared.time.Clock;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Desafios WebAuthn em aberto, no servidor: uso único e vida curta. Em memória, como o {@code
 * LoginAttemptTracker} e o rate limit (uma instância só); num deploy, quem estava no meio da
 * operação tenta de novo. Com mais de uma réplica, precisa virar armazenamento compartilhado.
 */
@Component
@RequiredArgsConstructor
public class ChallengeStore {

  /** Teto de memória: a rota de login é pública. Cheio, descarta o mais antigo. */
  static final int MAX_PENDING = 10_000;

  private final WebAuthnProperties props;
  private final Clock clock;
  private final SecureRandom random = new SecureRandom();
  // Ordem de inserção = ordem de vencimento, porque o prazo é o mesmo para todos.
  private final Map<String, Pending> pending = new LinkedHashMap<>();

  /**
   * @param userId dono da operação; {@code null} no login, em que ainda não se sabe quem é
   */
  public synchronized String save(Object request, UUID userId) {
    Instant now = clock.now();
    Iterator<Pending> oldestFirst = pending.values().iterator();
    while (oldestFirst.hasNext()) {
      Pending p = oldestFirst.next();
      if (p.expiresAt().isAfter(now) && pending.size() < MAX_PENDING) break;
      oldestFirst.remove();
    }
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String id = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    pending.put(id, new Pending(request, userId, now.plus(props.getChallengeTtl())));
    return id;
  }

  /** Consome o desafio: sai da lista mesmo quando não serve (tipo, dono ou prazo errados). */
  public synchronized <T> Optional<T> take(String id, Class<T> type, UUID userId) {
    Pending p = pending.remove(id);
    if (p == null
        || !type.isInstance(p.request())
        || !Objects.equals(p.userId(), userId)
        || !p.expiresAt().isAfter(clock.now())) {
      return Optional.empty();
    }
    return Optional.of(type.cast(p.request()));
  }

  private record Pending(Object request, UUID userId, Instant expiresAt) {}
}
