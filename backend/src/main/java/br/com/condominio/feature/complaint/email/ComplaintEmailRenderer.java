package br.com.condominio.feature.complaint.email;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Assunto e texto dos e-mails à síndica. Puro: sem I/O, sem relógio, sem autor nem unidade. Sem
 * assinatura: quem assina é a pessoa que envia, da conta dela.
 */
@Component
public class ComplaintEmailRenderer {

  private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  /** {@code batchText}: o texto do lote, o mesmo que fica gravado no histórico. */
  public EmailDraft batch(LocalDate date, int count, String batchText) {
    return new EmailDraft(
        "Reclamações do condomínio — lote de " + BR.format(date) + " (" + counted(count) + ")",
        "Olá,\n\n"
            + (count == 1
                ? "Segue uma reclamação de morador, já conferida, para providências."
                : "Seguem reclamações de moradores, já conferidas, para providências.")
            + "\n\n"
            + batchText
            + "\n\nPor favor, responda este e-mail com o prazo ou a posição de cada item, citando o"
            + " número (#).");
  }

  public EmailDraft charge(LocalDate today, List<ChargeLine> lines) {
    List<ChargeLine> sorted =
        lines.stream().sorted(Comparator.comparingLong(ChargeLine::code)).toList();
    StringBuilder sb =
        new StringBuilder("Olá,\n\n")
            .append(
                sorted.size() == 1
                    ? "Esta reclamação já encaminhada aguarda retorno:\n"
                    : "Estas reclamações já encaminhadas aguardam retorno:\n");
    int i = 0;
    for (ChargeLine l : sorted) {
      sb.append('\n')
          .append(++i)
          .append(". #")
          .append(l.code())
          .append(' ')
          .append(l.typeName())
          .append(" / ")
          .append(l.subtypeName())
          .append(" — ")
          .append(l.locationName());
      if (l.locationDetail() != null && !l.locationDetail().isBlank()) {
        sb.append(" (").append(oneLine(l.locationDetail())).append(')');
      }
      sb.append("\n   ").append(oneLine(l.description())).append('\n');
      if (l.forwardedOn() != null) {
        sb.append("   Encaminhada em ").append(BR.format(l.forwardedOn())).append('\n');
      }
      if (l.dueDate() != null) {
        sb.append("   Prazo: ").append(BR.format(l.dueDate()));
        if (l.dueDate().isBefore(today)) sb.append(" (vencido)");
        sb.append('\n');
      }
    }
    sb.append("\nPor favor, responda este e-mail com o prazo ou o andamento de cada item, citando")
        .append(" o número (#).");
    return new EmailDraft(
        "Retorno pendente — " + counted(sorted.size()) + " do condomínio", sb.toString());
  }

  private static String counted(int n) {
    return n + (n == 1 ? " reclamação" : " reclamações");
  }

  private static String oneLine(String s) {
    return s.strip().replaceAll("\\s+", " ");
  }
}
