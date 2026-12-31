package br.com.condominio.feature.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.resilience4j.springboot3.circuitbreaker.autoconfigure.CircuitBreakerAutoConfiguration;
import io.github.resilience4j.springboot3.retry.autoconfigure.RetryAutoConfiguration;
import java.io.IOException;
import java.util.Map;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.SocketPolicy;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.aop.AopAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;

/** Reenvio imediato do cliente com a configuração real do application.yml (servidor local). */
@SpringBootTest(
    classes = {
      WhatsAppNotificationClient.class,
      WhatsAppNotificationClient.WebClientConfig.class,
      WhatsAppMessageRenderer.class,
      PhoneNumberNormalizer.class
    },
    webEnvironment = SpringBootTest.WebEnvironment.NONE,
    properties = {
      "app.whatsapp.timeout-ms=400",
      "resilience4j.retry.instances.whatsapp.waitDuration=10ms"
    })
@ImportAutoConfiguration({
  AopAutoConfiguration.class,
  RetryAutoConfiguration.class,
  CircuitBreakerAutoConfiguration.class
})
class WhatsAppClientRetryTest {

  @Autowired private WhatsAppNotificationClient client;
  @Autowired private WhatsAppProperties props;
  private MockWebServer server;

  @BeforeEach
  void setUp() throws IOException {
    server = new MockWebServer();
    server.start();
    props.setBaseUrl("http://localhost:" + server.getPort());
  }

  @AfterEach
  void tearDown() throws IOException {
    server.shutdown();
  }

  private void send() {
    client.send("11988887777", WhatsAppTemplate.PASSWORD_CHANGED, Map.of("greetingName", "X"));
  }

  @Test
  void timeoutAfterRequestWasSent_isNotRepeatedImmediately() {
    for (int i = 0; i < 3; i++) {
      server.enqueue(new MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE));
    }
    assertThatThrownBy(this::send).isInstanceOf(WhatsAppDeliveryUnknownException.class);
    assertThat(server.getRequestCount()).isEqualTo(1);
  }

  @Test
  void gatewayError_isStillRetriedImmediately() {
    server.enqueue(new MockResponse().setResponseCode(503));
    server.enqueue(new MockResponse().setResponseCode(503));
    server.enqueue(new MockResponse().setResponseCode(200));
    send();
    assertThat(server.getRequestCount()).isEqualTo(3);
  }
}
