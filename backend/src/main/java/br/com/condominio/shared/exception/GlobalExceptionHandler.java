package br.com.condominio.shared.exception;

import br.com.condominio.feature.access.AccessException;
import br.com.condominio.feature.announcement.AnnouncementException;
import br.com.condominio.feature.auth.AccountNotActiveException;
import br.com.condominio.feature.auth.RefreshTokenRotatedException;
import br.com.condominio.feature.classified.ClassifiedException;
import br.com.condominio.feature.complaint.ComplaintException;
import br.com.condominio.feature.document.DocumentException;
import br.com.condominio.feature.faq.FaqException;
import br.com.condominio.feature.info.InfoException;
import br.com.condominio.feature.nps.NpsException;
import br.com.condominio.feature.parkingrental.ParkingRentalException;
import br.com.condominio.feature.passkey.PasskeyException;
import br.com.condominio.feature.password.PasswordResetException;
import br.com.condominio.feature.poll.PollException;
import br.com.condominio.feature.privacy.PrivacyException;
import br.com.condominio.feature.recommendation.RecommendationException;
import br.com.condominio.feature.registration.RegistrationException;
import br.com.condominio.feature.user.SelfProfileException;
import br.com.condominio.feature.user.UnitMemberException;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

  @ExceptionHandler(RegistrationException.class)
  public ResponseEntity<ApiError> handleRegistration(RegistrationException ex) {
    return ResponseEntity.status(HttpStatus.BAD_REQUEST)
        .body(ApiError.of(400, "Bad Request", ex.getCode(), ex.getMessage(), requestId()));
  }

  @ExceptionHandler(PasswordResetException.class)
  public ResponseEntity<ApiError> handlePasswordReset(PasswordResetException ex) {
    return ResponseEntity.status(HttpStatus.BAD_REQUEST)
        .body(ApiError.of(400, "Bad Request", ex.getCode(), ex.getMessage(), requestId()));
  }

  @ExceptionHandler(PrivacyException.class)
  public ResponseEntity<ApiError> handlePrivacy(PrivacyException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "INVALID_PASSWORD" -> HttpStatus.UNAUTHORIZED;
          case "USER_NOT_FOUND" -> HttpStatus.NOT_FOUND;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(ClassifiedException.class)
  public ResponseEntity<ApiError> handleClassified(ClassifiedException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "FORBIDDEN" -> HttpStatus.FORBIDDEN;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(ComplaintException.class)
  public ResponseEntity<ApiError> handleComplaint(ComplaintException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "FORBIDDEN", "NO_UNIT" -> HttpStatus.FORBIDDEN;
          case "INVALID_STATE", "DUPLICATE_NAME", "BATCH_STALE", "CHARGE_STALE" ->
              HttpStatus.CONFLICT;
          case "CATALOG_INVALID", "NO_SYNDIC_CONTACT", "NO_SYNDIC_EMAIL" ->
              HttpStatus.UNPROCESSABLE_ENTITY;
          case "DAILY_LIMIT" -> HttpStatus.TOO_MANY_REQUESTS;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(PollException.class)
  public ResponseEntity<ApiError> handlePoll(PollException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "NOT_ELIGIBLE" -> HttpStatus.FORBIDDEN;
          case "INVALID_STATE", "POLL_CLOSED", "UNIT_ALREADY_VOTED" -> HttpStatus.CONFLICT;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(DocumentException.class)
  public ResponseEntity<ApiError> handleDocument(DocumentException ex) {
    HttpStatus status =
        "NOT_FOUND".equals(ex.getCode()) ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(ParkingRentalException.class)
  public ResponseEntity<ApiError> handleParkingRental(ParkingRentalException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "FORBIDDEN" -> HttpStatus.FORBIDDEN;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  // REVIEW_REQUIRES_UNIT é 403, não 400 (spec §5.1: "sem unidade → 403 com código próprio"): não é
  // corpo inválido, é o ator que não tem direito de avaliar, mande ele o que mandar.
  @ExceptionHandler(RecommendationException.class)
  public ResponseEntity<ApiError> handleRecommendation(RecommendationException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "FORBIDDEN", "REVIEW_REQUIRES_UNIT" -> HttpStatus.FORBIDDEN;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(AnnouncementException.class)
  public ResponseEntity<ApiError> handleAnnouncement(AnnouncementException ex) {
    HttpStatus status =
        "NOT_FOUND".equals(ex.getCode()) ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(FaqException.class)
  public ResponseEntity<ApiError> handleFaq(FaqException ex) {
    HttpStatus status =
        "NOT_FOUND".equals(ex.getCode()) ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(InfoException.class)
  public ResponseEntity<ApiError> handleInfo(InfoException ex) {
    HttpStatus status =
        "NOT_FOUND".equals(ex.getCode()) ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(NpsException.class)
  public ResponseEntity<ApiError> handleNps(NpsException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NO_UNIT" -> HttpStatus.FORBIDDEN;
          case "LOCKED" -> HttpStatus.CONFLICT;
          case "DUPLICATE_AREA" -> HttpStatus.BAD_REQUEST;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(AccessException.class)
  public ResponseEntity<ApiError> handleAccess(AccessException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "ROLE_LIMIT_REACHED",
                  "EMAIL_TAKEN",
                  "CANNOT_DELETE_SELF",
                  "INVITE_NOT_PENDING",
                  "LAST_ROLE" ->
              HttpStatus.CONFLICT;
          case "ADMIN_ONLY" -> HttpStatus.FORBIDDEN;
          case "ROLE_NOT_FOUND", "USER_NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "ROLE_NOT_ASSIGNABLE", "USER_NOT_ACTIVE", "ROLE_NOT_CREATABLE" ->
              HttpStatus.UNPROCESSABLE_ENTITY;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(UnitMemberException.class)
  public ResponseEntity<ApiError> handleUnitMember(UnitMemberException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "MEMBER_NOT_IN_UNIT" -> HttpStatus.FORBIDDEN;
          case "NOT_A_MASTER", "UNIT_NOT_MINE" -> HttpStatus.FORBIDDEN;
          case "MASTER_HAS_NO_UNIT" -> HttpStatus.UNPROCESSABLE_ENTITY;
          case "INVITE_NOT_PENDING" -> HttpStatus.CONFLICT;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(SelfProfileException.class)
  public ResponseEntity<ApiError> handleSelfProfile(SelfProfileException ex) {
    HttpStatus status =
        "USER_NOT_FOUND".equals(ex.getCode()) ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(PasskeyException.class)
  public ResponseEntity<ApiError> handlePasskey(PasskeyException ex) {
    HttpStatus status =
        switch (ex.getCode()) {
          case "NOT_FOUND" -> HttpStatus.NOT_FOUND;
          case "LIMIT_REACHED" -> HttpStatus.CONFLICT;
          case "TOO_MANY_ATTEMPTS" -> HttpStatus.TOO_MANY_REQUESTS;
          case "PASSKEY_UNAVAILABLE" -> HttpStatus.SERVICE_UNAVAILABLE;
          default -> HttpStatus.BAD_REQUEST;
        };
    return ResponseEntity.status(status)
        .body(
            ApiError.of(
                status.value(),
                status.getReasonPhrase(),
                ex.getCode(),
                ex.getMessage(),
                requestId()));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex) {
    List<ApiError.FieldError> fields =
        ex.getBindingResult().getFieldErrors().stream()
            .map(f -> new ApiError.FieldError(f.getField(), f.getDefaultMessage()))
            .toList();
    return ResponseEntity.badRequest()
        .body(ApiError.validation("Verifique os campos.", fields, requestId()));
  }

  /**
   * Corpo da requisição ilegível (JSON malformado, encoding inválido, tipo incompatível). É erro do
   * cliente (400), não 500 — sem este handler o catch-all {@link #handleGeneric} transformaria um
   * payload quebrado em Internal Server Error, poluindo métricas/alertas. Mensagem genérica: não
   * expor detalhes do parser nem ecoar o corpo recebido.
   */
  @ExceptionHandler(HttpMessageNotReadableException.class)
  public ResponseEntity<ApiError> handleNotReadable(HttpMessageNotReadableException ex) {
    return ResponseEntity.badRequest()
        .body(
            ApiError.of(
                400,
                "Bad Request",
                "MALFORMED_REQUEST",
                "Corpo da requisição inválido ou ilegível.",
                requestId()));
  }

  /**
   * Parâmetro de query/path com tipo inválido (ex.: enum desconhecido) é erro do cliente (400), não
   * 500. Mensagem genérica: não ecoa o valor recebido.
   */
  @ExceptionHandler(MethodArgumentTypeMismatchException.class)
  public ResponseEntity<ApiError> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
    return ResponseEntity.badRequest()
        .body(
            ApiError.of(
                400, "Bad Request", "INVALID_PARAMETER", "Parâmetro inválido.", requestId()));
  }

  @ExceptionHandler(AccessDeniedException.class)
  public ResponseEntity<ApiError> handleAccessDenied(AccessDeniedException ex) {
    log.warn("Access denied: {}", ex.getMessage());
    return ResponseEntity.status(HttpStatus.FORBIDDEN)
        .body(ApiError.of(403, "Forbidden", "ACCESS_DENIED", "Acesso negado.", requestId()));
  }

  @ExceptionHandler(BadCredentialsException.class)
  public ResponseEntity<ApiError> handleBadCredentials(BadCredentialsException ex) {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(
            ApiError.of(
                401,
                "Unauthorized",
                "INVALID_CREDENTIALS",
                "E-mail ou senha inválidos, ou cadastro não ativo.",
                requestId()));
  }

  /**
   * Senha certa, mas o cadastro ainda não entra (pendente ou recusado). 403 com código próprio para
   * a tela explicar o que aconteceu; nunca acontece com senha errada (ver {@code AuthService}).
   */
  @ExceptionHandler(AccountNotActiveException.class)
  public ResponseEntity<ApiError> handleAccountNotActive(AccountNotActiveException ex) {
    return ResponseEntity.status(HttpStatus.FORBIDDEN)
        .body(ApiError.of(403, "Forbidden", ex.getCode(), ex.getMessage(), requestId()));
  }

  /**
   * Outra aba acabou de renovar esta sessão. Código próprio para o cliente repetir uma vez, já com
   * o cookie novo; o cookie não é tocado.
   */
  @ExceptionHandler(RefreshTokenRotatedException.class)
  public ResponseEntity<ApiError> handleRefreshRotated(RefreshTokenRotatedException ex) {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(
            ApiError.of(
                401,
                "Unauthorized",
                "SESSION_ROTATED",
                "Sessão renovada em outra aba. Tente novamente.",
                requestId()));
  }

  /**
   * Falha de refresh token (desconhecido/expirado/replay) é lançada como {@link SecurityException}
   * pelo {@code RefreshTokenService}. É 401 (sessão inválida → relogar), não 500 — o cliente trata
   * o 401 limpando a sessão e indo pro login. Não logar o token; mensagem genérica.
   */
  @ExceptionHandler(SecurityException.class)
  public ResponseEntity<ApiError> handleSecurity(SecurityException ex) {
    log.warn("Refresh/security rejeitado: {}", ex.getMessage());
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .body(
            ApiError.of(
                401,
                "Unauthorized",
                "SESSION_INVALID",
                "Sessão expirada ou inválida. Faça login novamente.",
                requestId()));
  }

  @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
  public ResponseEntity<ApiError> handleOptimisticLock(ObjectOptimisticLockingFailureException ex) {
    return ResponseEntity.status(HttpStatus.CONFLICT)
        .body(
            ApiError.of(
                409,
                "Conflict",
                "CONCURRENT_MODIFICATION",
                "Outro usuário modificou este recurso. Recarregue e tente novamente.",
                requestId()));
  }

  @ExceptionHandler(IllegalStateException.class)
  public ResponseEntity<ApiError> handleBusinessRule(IllegalStateException ex) {
    return ResponseEntity.status(HttpStatus.CONFLICT)
        .body(
            ApiError.of(409, "Conflict", "BUSINESS_RULE_VIOLATION", ex.getMessage(), requestId()));
  }

  /**
   * Rota/recurso não mapeado (ex.: rota inexistente). Sem este handler, o catch-all {@link
   * #handleGeneric} transformaria o 404 do framework em 500, poluindo métricas de erro e disparando
   * alertas para 404s benignos.
   */
  @ExceptionHandler({NoResourceFoundException.class, NoHandlerFoundException.class})
  public ResponseEntity<ApiError> handleNotFound(Exception ex) {
    return ResponseEntity.status(HttpStatus.NOT_FOUND)
        .body(ApiError.of(404, "Not Found", "NOT_FOUND", "Recurso não encontrado.", requestId()));
  }

  /**
   * Método HTTP que a rota não aceita (ex.: bundle antigo em cache chamando uma via que mudou). Sem
   * este handler, o catch-all {@link #handleGeneric} devolveria 500 e dispararia alerta.
   */
  @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
  public ResponseEntity<ApiError> handleMethodNotAllowed(
      HttpRequestMethodNotSupportedException ex) {
    return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
        .body(
            ApiError.of(
                405,
                "Method Not Allowed",
                "METHOD_NOT_ALLOWED",
                "Esta operação mudou. Atualize a página e tente de novo.",
                requestId()));
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<ApiError> handleGeneric(Exception ex) {
    log.error("Unhandled exception", ex);
    return ResponseEntity.internalServerError()
        .body(
            ApiError.of(
                500,
                "Internal Server Error",
                "INTERNAL_ERROR",
                "Erro interno do servidor.",
                requestId()));
  }

  private String requestId() {
    return MDC.get("requestId");
  }
}
