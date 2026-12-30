package br.com.condominio.feature.access.dto;

/**
 * Role exibida na tela de gestão de usuários. {@code assignable=false} (Síndico/admin, Morador)
 * aparece só como leitura; {@code maxHolders} nulo = sem limite.
 */
public record RoleView(short id, String name, String label, Short maxHolders, boolean assignable) {}
