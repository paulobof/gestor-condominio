package br.com.condominio.feature.auth;

import br.com.condominio.feature.auth.dto.AuthenticatedUserView;
import br.com.condominio.feature.auth.dto.LoginRequest;
import br.com.condominio.feature.auth.dto.LoginResponse;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

  private final AuthService authService;
  private final RefreshCookieWriter refreshCookie;

  @PostMapping("/login")
  public ResponseEntity<LoginResponse> login(
      @Valid @RequestBody LoginRequest request, HttpServletResponse response) {
    AuthService.LoginResult result =
        authService.login(request.email(), request.password(), request.rememberMe());
    refreshCookie.write(response, result.refreshToken(), result.refreshCookieMaxAge());
    return ResponseEntity.ok(new LoginResponse(result.accessToken(), result.user()));
  }

  @PostMapping("/refresh")
  public ResponseEntity<LoginResponse> refresh(
      @CookieValue(value = RefreshCookieWriter.COOKIE_NAME, required = false) String refreshToken,
      HttpServletResponse response) {
    if (refreshToken == null || refreshToken.isBlank()) {
      throw new AccessDeniedException("Missing refresh token");
    }
    AuthService.LoginResult result = authService.refresh(refreshToken);
    refreshCookie.write(response, result.refreshToken(), result.refreshCookieMaxAge());
    return ResponseEntity.ok(new LoginResponse(result.accessToken(), result.user()));
  }

  /** Público de propósito: com o access token vencido, sair ainda precisa encerrar a sessão. */
  @PostMapping("/logout")
  public ResponseEntity<Void> logout(
      @AuthenticationPrincipal AuthenticatedUserPrincipal principal,
      @CookieValue(value = RefreshCookieWriter.COOKIE_NAME, required = false) String refreshToken,
      HttpServletResponse response) {
    if (principal != null) {
      authService.logout(principal.userId());
    } else if (refreshToken != null && !refreshToken.isBlank()) {
      authService.logoutByRefreshToken(refreshToken);
    }
    refreshCookie.clear(response);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/me")
  public ResponseEntity<AuthenticatedUserView> me(
      @AuthenticationPrincipal AuthenticatedUserPrincipal principal) {
    if (principal == null) {
      throw new AccessDeniedException("Not authenticated");
    }
    return ResponseEntity.ok(authService.me(principal.userId()));
  }
}
