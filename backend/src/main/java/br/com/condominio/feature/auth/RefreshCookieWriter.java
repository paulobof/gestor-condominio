package br.com.condominio.feature.auth;

import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * Cookie do refresh token: um lugar só para os atributos, usado pelo login com senha e pelo login
 * com biometria. {@code maxAge} nulo gera cookie de sessão (sem Max-Age).
 */
@Component
public class RefreshCookieWriter {

  static final String COOKIE_NAME = "refresh_token";
  private static final String COOKIE_PATH = "/api/auth";

  private final String domain;
  private final boolean secure;

  public RefreshCookieWriter(
      @Value("${app.security.cookie.domain:}") String domain,
      @Value("${app.security.cookie.secure:false}") boolean secure) {
    this.domain = domain;
    this.secure = secure;
  }

  public void write(HttpServletResponse response, String token, Duration maxAge) {
    ResponseCookie.ResponseCookieBuilder cookie = base(token);
    if (maxAge != null) cookie.maxAge(maxAge);
    response.setHeader(HttpHeaders.SET_COOKIE, cookie.build().toString());
  }

  public void clear(HttpServletResponse response) {
    response.setHeader(HttpHeaders.SET_COOKIE, base("").maxAge(0).build().toString());
  }

  private ResponseCookie.ResponseCookieBuilder base(String value) {
    ResponseCookie.ResponseCookieBuilder cookie =
        ResponseCookie.from(COOKIE_NAME, value)
            .path(COOKIE_PATH)
            .httpOnly(true)
            .secure(secure)
            .sameSite("Strict");
    if (domain != null && !domain.isBlank()) cookie.domain(domain.strip());
    return cookie;
  }
}
