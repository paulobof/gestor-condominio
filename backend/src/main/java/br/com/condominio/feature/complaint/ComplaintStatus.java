package br.com.condominio.feature.complaint;

public enum ComplaintStatus {
  OPEN,
  IN_REVIEW,
  READY,
  FORWARDED,
  RESOLVED,
  /** Recusada na triagem pela gestão. */
  REJECTED,
  /** Reprovada pela síndica (ou pela gestão em nome dela) depois de encaminhada. */
  DISAPPROVED
}
