package br.com.condominio.feature.complaint.email;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class ComplaintEmailRendererTest {

  private final ComplaintEmailRenderer renderer = new ComplaintEmailRenderer();
  private final LocalDate today = LocalDate.of(2026, 12, 31);

  @Test
  void batch_wrapsTheBatchText() {
    EmailDraft d = renderer.batch(today, 2, "TEXTO DO LOTE");
    assertThat(d.subject())
        .isEqualTo("Reclamações do condomínio — lote de 31/12/2026 (2 reclamações)");
    assertThat(d.body())
        .isEqualTo(
            """
            Olá,

            Seguem reclamações de moradores, já conferidas, para providências.

            TEXTO DO LOTE

            Por favor, responda este e-mail com o prazo ou a posição de cada item, citando o número (#).""");
  }

  @Test
  void charge_listsByCode_withDescriptionAndDeadline() {
    EmailDraft d =
        renderer.charge(
            today,
            List.of(
                new ChargeLine(
                    15,
                    "Limpeza",
                    "Lixo",
                    "Garagem",
                    null,
                    "Lixo acumulado",
                    LocalDate.of(2026, 12, 20),
                    LocalDate.of(2026, 12, 30)),
                new ChargeLine(
                    12,
                    "Manutenção",
                    "Pintura",
                    "Torre 2",
                    "hall",
                    "Parede\n descascando",
                    LocalDate.of(2026, 12, 1),
                    today)));
    assertThat(d.subject()).isEqualTo("Retorno pendente — 2 reclamações do condomínio");
    assertThat(d.body())
        .contains(
            """
            1. #12 Manutenção / Pintura — Torre 2 (hall)
               Parede descascando
               Encaminhada em 01/12/2026
               Prazo: 31/12/2026

            2. #15 Limpeza / Lixo — Garagem
               Lixo acumulado
               Encaminhada em 20/12/2026
               Prazo: 30/12/2026 (vencido)
            """);
  }

  @Test
  void singleItem_isWrittenInTheSingular() {
    assertThat(renderer.batch(today, 1, "T").body()).contains("Segue uma reclamação de morador");
    EmailDraft d =
        renderer.charge(
            today, List.of(new ChargeLine(1, "A", "B", "C", null, "Descrição", null, null)));
    assertThat(d.subject()).isEqualTo("Retorno pendente — 1 reclamação do condomínio");
    assertThat(d.body()).contains("Esta reclamação já encaminhada aguarda retorno:");
  }

  /** Quem monta o e-mail nem recebe autor, unidade ou telefone. */
  @Test
  void chargeLine_hasNoAuthorData() {
    assertThat(Arrays.stream(ChargeLine.class.getRecordComponents()).map(c -> c.getName()))
        .containsExactlyInAnyOrder(
            "code",
            "typeName",
            "subtypeName",
            "locationName",
            "locationDetail",
            "description",
            "forwardedOn",
            "dueDate");
  }
}
