package br.com.condominio.feature.nps.dto;

import br.com.condominio.feature.nps.NpsArea;
import br.com.condominio.feature.nps.NpsGroup;

/**
 * Comentário para a gestão. De propósito não há id, autor, unidade, nota nem dia: só o mês ({@code
 * yyyy-MM}) e o grupo.
 */
public record NpsCommentView(NpsArea area, String month, NpsGroup group, String comment) {}
