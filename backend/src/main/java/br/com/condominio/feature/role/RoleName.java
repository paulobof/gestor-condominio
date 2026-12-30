package br.com.condominio.feature.role;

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
  ACCESS_MANAGER
}
