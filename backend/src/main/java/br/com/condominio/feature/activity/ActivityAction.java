package br.com.condominio.feature.activity;

/** Ação de conteúdo que vira aviso no grupo de admins. */
public enum ActivityAction {
  CREATED,
  UPDATED,
  DELETED,
  /** Alerta operacional (ex.: reclamações com prazo vencido), sem autor. */
  ALERT
}
