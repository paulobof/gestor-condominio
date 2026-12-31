package br.com.condominio.feature.role;

/** Nome técnico das roles. {@code MANAGER} = Administrador (acesso total, role id 1). */
public enum RoleName {
  MANAGER,
  COUNCIL,
  STAFF,
  RESIDENT,
  DOORMAN,
  MURAL_EDITOR,
  DOCUMENT_EDITOR,
  COMPLAINT_MANAGER,
  /** Gestor de Acessos: carrega ROLE_ASSIGN; só o admin concede ou remove (V48). */
  ACCESS_MANAGER,
  /** Síndico: gestão condominial, sem acesso total (V49). Admin é MANAGER. */
  SYNDIC,
  /** Gestor de Enquetes: cria e encerra enquetes (V57). */
  POLL_MANAGER,
  /** Gestor de Avaliações: lê os comentários do NPS, sem autor nem unidade (V58). */
  NPS_MANAGER
}
