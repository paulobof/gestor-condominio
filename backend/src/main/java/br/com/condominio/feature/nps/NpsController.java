package br.com.condominio.feature.nps;

import br.com.condominio.feature.nps.dto.MyNpsView;
import br.com.condominio.feature.nps.dto.NpsAreaResultView;
import br.com.condominio.feature.nps.dto.NpsCommentView;
import br.com.condominio.feature.nps.dto.NpsRatingRequest;
import br.com.condominio.shared.security.AuthenticatedUserPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/nps")
@RequiredArgsConstructor
public class NpsController {

  private final NpsService service;

  @GetMapping("/results")
  @PreAuthorize("isAuthenticated()")
  public List<NpsAreaResultView> results() {
    return service.results();
  }

  @GetMapping("/mine")
  @PreAuthorize("isAuthenticated()")
  public MyNpsView mine(@AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.mine(me.userId());
  }

  @PostMapping("/ratings")
  @ResponseStatus(HttpStatus.CREATED)
  @PreAuthorize("isAuthenticated()")
  public MyNpsView.AreaStatus submit(
      @Valid @RequestBody NpsRatingRequest body,
      @AuthenticationPrincipal AuthenticatedUserPrincipal me) {
    return service.submit(me.userId(), body);
  }

  @GetMapping("/comments")
  @PreAuthorize("hasAuthority('NPS_COMMENT_VIEW')")
  public List<NpsCommentView> comments() {
    return service.comments();
  }
}
