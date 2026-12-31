package br.com.condominio.feature.passkey;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.LoginAttemptTracker;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import br.com.condominio.feature.passkey.dto.PasskeyView;
import br.com.condominio.feature.password.PasswordResetProperties;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserEmail;
import br.com.condominio.feature.user.UserEmailRepository;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.NullNode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * Cadastro e entrada com biometria de ponta a ponta no servidor, com criptografia de verdade (o
 * aparelho é o {@link SoftAuthenticator}); só o banco e a abertura de sessão são simulados.
 */
class PasskeyCeremonyTest {

  private static final ObjectMapper JSON = new ObjectMapper();
  private static final AuthService.LoginResult SESSION =
      new AuthService.LoginResult("acc", "ref", null, null);

  private final UUID ana = UUID.randomUUID();
  private final UUID beto = UUID.randomUUID();
  private final List<PasskeyCredential> table = new ArrayList<>();
  private Instant now = Instant.parse("2026-12-30T12:00:00Z");

  private PasskeyCredentialRepository repo;
  private UserRepository users;
  private UserEmailRepository emails;
  private LoginAttemptTracker attempts;
  private AuthService authService;
  private PasskeyService passkeys;
  private PasskeyLoginService login;

  @BeforeEach
  void setUp() {
    repo = mock(PasskeyCredentialRepository.class);
    users = mock(UserRepository.class);
    emails = mock(UserEmailRepository.class);
    attempts = mock(LoginAttemptTracker.class);
    authService = mock(AuthService.class);
    PasswordEncoder encoder = mock(PasswordEncoder.class);
    Clock clock = mock(Clock.class);
    when(clock.now()).thenAnswer(i -> now);
    when(encoder.matches("certa", "HASH")).thenReturn(true);
    when(authService.loginVerified(any(), anyBoolean())).thenReturn(SESSION);
    addUser(ana, "ana@x.com");
    addUser(beto, "beto@x.com");
    fakeTable();

    WebAuthnProperties props = new WebAuthnProperties();
    PasswordResetProperties reset = new PasswordResetProperties();
    reset.setBaseUrl("http://localhost:5173/reset");
    RelyingPartyProvider rp =
        new RelyingPartyProvider(
            props,
            new FrontendLinks("", reset),
            new WebAuthnCredentialAdapter(repo, emails),
            "",
            "http://localhost:5173");
    ChallengeStore challenges = new ChallengeStore(props, clock);
    passkeys = new PasskeyService(repo, users, emails, encoder, attempts, rp, challenges, JSON);
    login = new PasskeyLoginService(repo, rp, challenges, authService, JSON, clock);
  }

  private void addUser(UUID id, String address) {
    User u = User.newActiveByAdmin(null, "Pessoa", "+5511999999999", "HASH", (short) 1);
    ReflectionTestUtils.setField(u, "id", id);
    UserEmail e = UserEmail.primary(id, address);
    when(users.findById(id)).thenReturn(Optional.of(u));
    when(emails.findPrimaryByUserId(id)).thenReturn(Optional.of(e));
    when(emails.findActiveByEmailIgnoreCase(address)).thenReturn(Optional.of(e));
  }

  private void fakeTable() {
    when(repo.saveAndFlush(any()))
        .thenAnswer(
            i -> {
              PasskeyCredential c = i.getArgument(0);
              ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
              table.add(c);
              return c;
            });
    when(repo.findByCredentialId(anyString()))
        .thenAnswer(
            i ->
                table.stream()
                    .filter(c -> c.getCredentialId().equals(i.getArgument(0)))
                    .findFirst());
    when(repo.existsByCredentialId(anyString()))
        .thenAnswer(
            i -> table.stream().anyMatch(c -> c.getCredentialId().equals(i.getArgument(0))));
    when(repo.findByUserIdOrderByCreatedAtDesc(any()))
        .thenAnswer(
            i -> table.stream().filter(c -> c.getUserId().equals(i.getArgument(0))).toList());
    when(repo.countByUserId(any()))
        .thenAnswer(
            i -> table.stream().filter(c -> c.getUserId().equals(i.getArgument(0))).count());
    when(repo.findByIdAndUserId(any(), any()))
        .thenAnswer(
            i ->
                table.stream()
                    .filter(
                        c ->
                            c.getId().equals(i.getArgument(0))
                                && c.getUserId().equals(i.getArgument(1)))
                    .findFirst());
    doAnswer(i -> table.remove((PasskeyCredential) i.getArgument(0)))
        .when(repo)
        .delete(any(PasskeyCredential.class));
  }

  private PasskeyView register(UUID user, SoftAuthenticator device) {
    PasskeyOptionsResponse o = passkeys.startRegistration(user, "certa");
    return passkeys.finishRegistration(
        user, o.requestId(), device.create(o.publicKey()), "Celular");
  }

  private AuthService.LoginResult signIn(SoftAuthenticator device, boolean rememberMe) {
    PasskeyOptionsResponse o = login.start();
    return login.finish(o.requestId(), device.get(o.publicKey()), rememberMe);
  }

  private void assertLoginRejected(SoftAuthenticator device) {
    clearInvocations(authService);
    assertThatThrownBy(() -> signIn(device, false)).isInstanceOf(BadCredentialsException.class);
    verifyNoInteractions(authService);
  }

  // ===== cadastro =====

  @Test
  void cadastro_pedeAparelhoComCredencialDescobertaEVerificacaoObrigatoria() {
    JsonNode options = passkeys.startRegistration(ana, "certa").publicKey();

    JsonNode selection = options.get("authenticatorSelection");
    assertThat(selection.get("userVerification").asText()).isEqualTo("required");
    assertThat(selection.get("residentKey").asText()).isEqualTo("required");
    assertThat(selection.get("authenticatorAttachment").asText()).isEqualTo("platform");
    assertThat(options.get("rp").get("id").asText()).isEqualTo("localhost");
    assertThat(options.get("attestation").asText()).isEqualTo("none");
  }

  @Test
  void cadastro_senhaErrada_recusaEContaTentativa() {
    assertThatThrownBy(() -> passkeys.startRegistration(ana, "errada"))
        .extracting("code")
        .isEqualTo("INVALID_PASSWORD");
    verify(attempts).recordFailure(ana);
  }

  @Test
  void cadastro_contaBloqueadaPorTentativas_nemConfereASenha() {
    when(attempts.isLocked(ana)).thenReturn(true);

    assertThatThrownBy(() -> passkeys.startRegistration(ana, "certa"))
        .extracting("code")
        .isEqualTo("TOO_MANY_ATTEMPTS");
  }

  @Test
  void cadastro_desafioDeUmUsuarioNaoServeParaOutro() {
    PasskeyOptionsResponse o = passkeys.startRegistration(ana, "certa");
    JsonNode credential = new SoftAuthenticator().create(o.publicKey());

    assertThatThrownBy(() -> passkeys.finishRegistration(beto, o.requestId(), credential, "x"))
        .extracting("code")
        .isEqualTo("REGISTRATION_EXPIRED");
    assertThat(table).isEmpty();
  }

  @Test
  void cadastro_semVerificacaoDoUsuario_eRecusado() {
    SoftAuthenticator device = new SoftAuthenticator();
    device.userVerified = false;

    assertThatThrownBy(() -> register(ana, device))
        .extracting("code")
        .isEqualTo("REGISTRATION_FAILED");
  }

  @Test
  void cadastro_mesmoAparelhoDuasVezes_eRecusado() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);

    assertThatThrownBy(() -> register(beto, device))
        .extracting("code")
        .isEqualTo("REGISTRATION_FAILED");
    assertThat(table).hasSize(1);
  }

  @Test
  void cadastro_informaOsAparelhosJaCadastradosParaNaoRepetir() {
    register(ana, new SoftAuthenticator());

    assertThat(passkeys.startRegistration(ana, "certa").publicKey().get("excludeCredentials"))
        .hasSize(1);
    assertThat(passkeys.startRegistration(beto, "certa").publicKey().get("excludeCredentials"))
        .isEmpty();
  }

  @Test
  void cadastro_temLimiteDeAparelhos() {
    for (int i = 0; i < PasskeyService.MAX_PER_USER; i++) register(ana, new SoftAuthenticator());

    assertThatThrownBy(() -> passkeys.startRegistration(ana, "certa"))
        .extracting("code")
        .isEqualTo("LIMIT_REACHED");
  }

  // ===== entrada =====

  @Test
  void entrada_abreASessaoDoDono_respeitandoPermanecerConectado() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);

    assertThat(signIn(device, true)).isSameAs(SESSION);

    verify(authService).loginVerified(ana, true);
    assertThat(table.get(0).getLastUsedAt()).isEqualTo(now);
  }

  @Test
  void entrada_naoRevelaContasNasOpcoes() {
    register(ana, new SoftAuthenticator());

    JsonNode options = login.start().publicKey();

    assertThat(options.path("allowCredentials")).isEmpty();
    assertThat(options.get("userVerification").asText()).isEqualTo("required");
  }

  @Test
  void entrada_desafioEDeUsoUnico() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    PasskeyOptionsResponse o = login.start();
    JsonNode answer = device.get(o.publicKey());
    login.finish(o.requestId(), answer, false);

    assertThatThrownBy(() -> login.finish(o.requestId(), answer, false))
        .isInstanceOf(BadCredentialsException.class);
    verify(authService, times(1)).loginVerified(any(), anyBoolean());
  }

  @Test
  void entrada_desafioVencido_eRecusado() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    PasskeyOptionsResponse o = login.start();
    now = now.plus(Duration.ofMinutes(5));

    assertThatThrownBy(() -> login.finish(o.requestId(), device.get(o.publicKey()), false))
        .isInstanceOf(BadCredentialsException.class);
  }

  @Test
  void entrada_respostaAOutroDesafio_eRecusada() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    JsonNode answerToAnother = device.get(login.start().publicKey());

    assertThatThrownBy(() -> login.finish(login.start().requestId(), answerToAnother, false))
        .isInstanceOf(BadCredentialsException.class);
  }

  @Test
  void entrada_origemOuRpIdDeOutroSite_eRecusada() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);

    device.origin = "https://golpe.example";
    assertLoginRejected(device);
    device.origin = "http://localhost:9999";
    assertLoginRejected(device);
    device.origin = "http://localhost:5173";
    device.rpId = "golpe.example";
    assertLoginRejected(device);
  }

  @Test
  void entrada_semVerificacaoDoUsuario_eRecusada() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    device.userVerified = false;

    assertLoginRejected(device);
  }

  @Test
  void entrada_contadorQueNaoAvanca_indicaCloneEERecusada() {
    SoftAuthenticator device = new SoftAuthenticator();
    device.counter = 5;
    register(ana, device);
    device.counter = 6;
    signIn(device, false);
    assertThat(table.get(0).getSignatureCount()).isEqualTo(6);

    assertLoginRejected(device); // repetiu 6
  }

  @Test
  void entrada_contadorSempreZero_eAceito_passkeySincronizada() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);

    signIn(device, false);
    signIn(device, false);

    verify(authService, times(2)).loginVerified(ana, false);
  }

  @Test
  void entrada_aparelhoDesconhecidoRemovidoOuDeOutroDono_eRecusada() {
    SoftAuthenticator unknown = new SoftAuthenticator();
    unknown.userHandle = WebAuthnCredentialAdapter.toHandle(ana).getBytes();
    assertLoginRejected(unknown);

    SoftAuthenticator device = new SoftAuthenticator();
    PasskeyView saved = register(ana, device);
    device.userHandle = WebAuthnCredentialAdapter.toHandle(beto).getBytes();
    assertLoginRejected(device);

    device.userHandle = WebAuthnCredentialAdapter.toHandle(ana).getBytes();
    passkeys.remove(ana, saved.id());
    assertLoginRejected(device);
  }

  @Test
  void entrada_contaBloqueada_naoRegistraUso() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    when(authService.loginVerified(ana, false)).thenThrow(new BadCredentialsException("x"));

    assertThatThrownBy(() -> signIn(device, false)).isInstanceOf(BadCredentialsException.class);
    assertThat(table.get(0).getLastUsedAt()).isNull();
  }

  @Test
  void entrada_aparelhoRemovidoEnquantoEntrava_eRecusada_eNaoRegistraUso() {
    SoftAuthenticator device = new SoftAuthenticator();
    register(ana, device);
    PasskeyCredential removed = table.get(0);
    when(authService.loginVerified(ana, false))
        .thenAnswer(
            i -> {
              table.clear(); // o reset de senha confirmou enquanto esta entrada esperava a trava
              return SESSION;
            });

    assertThatThrownBy(() -> signIn(device, false)).isInstanceOf(BadCredentialsException.class);
    assertThat(removed.getLastUsedAt()).isNull();
  }

  @Test
  void corpoInvalido_eRecusadoSemErroInterno() throws Exception {
    for (JsonNode bad :
        List.of(
            NullNode.getInstance(),
            JSON.readTree("{}"),
            JSON.readTree("[]"),
            JSON.readTree("\"x\""),
            JSON.readTree("{\"id\":\"AA\",\"type\":\"public-key\",\"response\":null}"))) {
      assertThatThrownBy(() -> login.finish(login.start().requestId(), bad, false))
          .as("login %s", bad)
          .isInstanceOf(BadCredentialsException.class);
      String requestId = passkeys.startRegistration(ana, "certa").requestId();
      assertThatThrownBy(() -> passkeys.finishRegistration(ana, requestId, bad, "x"))
          .as("cadastro %s", bad)
          .isInstanceOf(PasskeyException.class);
    }
  }

  // ===== lista e remoção (IDOR) =====

  @Test
  void usuarioNaoListaNemRemoveAparelhoDeOutro() {
    PasskeyView fromAna = register(ana, new SoftAuthenticator());

    assertThat(passkeys.list(beto)).isEmpty();
    assertThatThrownBy(() -> passkeys.remove(beto, fromAna.id()))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    assertThat(passkeys.list(ana)).extracting(PasskeyView::id).containsExactly(fromAna.id());

    passkeys.remove(ana, fromAna.id());
    assertThat(passkeys.list(ana)).isEmpty();
  }

  @Test
  void usuarioNaoAtivo_naoCadastra() {
    ReflectionTestUtils.setField(users.findById(ana).get(), "status", UserStatus.DISABLED);

    assertThatThrownBy(() -> passkeys.startRegistration(ana, "certa"))
        .isInstanceOf(PasskeyException.class);
  }
}
