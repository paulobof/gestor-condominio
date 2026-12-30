package br.com.condominio.feature.passkey;

import br.com.condominio.feature.auth.AuthService;
import br.com.condominio.feature.auth.RefreshCookieWriter;
import br.com.condominio.feature.auth.dto.LoginResponse;
import br.com.condominio.feature.passkey.dto.PasskeyLoginRequest;
import br.com.condominio.feature.passkey.dto.PasskeyOptionsResponse;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Entrada com biometria (rotas públicas, com rate limit). */
@RestController
@RequestMapping("/api/auth/login/passkey")
@RequiredArgsConstructor
public class PasskeyLoginController {

  private final PasskeyLoginService service;
  private final RefreshCookieWriter refreshCookie;

  @PostMapping("/options")
  public PasskeyOptionsResponse start() {
    return service.start();
  }

  @PostMapping
  public LoginResponse finish(
      @Valid @RequestBody PasskeyLoginRequest body, HttpServletResponse response) {
    AuthService.LoginResult result =
        service.finish(body.requestId(), body.credential(), body.rememberMe());
    refreshCookie.write(response, result.refreshToken(), result.refreshCookieMaxAge());
    return new LoginResponse(result.accessToken(), result.user());
  }
}
