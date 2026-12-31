import type { EmailDraft } from './api/complaintsApi';

/** Acima disso o Windows e alguns programas de e-mail recusam ou cortam o `mailto:`. */
export const MAILTO_MAX = 2000;
/** Folga para o Gmail: sem login, o endereço ainda é recodificado na tela de entrada do Google. */
export const GMAIL_MAX = 6000;

export interface EmailLink {
  href: string;
  /** Falso: o texto não coube no link; vão só destinatários e assunto e o texto tem de ser colado. */
  hasBody: boolean;
}

/** `encodeURIComponent` cobre acentos, `&`, `+`, `#` e quebras; espaço vira `%20` (nunca `+`). */
const enc = encodeURIComponent;
// Só o "@" pode ficar literal; "+" e os demais seguem codificados. A vírgula separa endereços.
const addresses = (list: string[]) => list.map((a) => enc(a).replace('%40', '@')).join(',');

function fit(base: string, body: string, max: number): EmailLink {
  const full = `${base}&body=${body}`;
  return full.length <= max ? { href: full, hasBody: true } : { href: base, hasBody: false };
}

/** Link do programa de e-mail padrão (RFC 6068: quebras de linha em CRLF). */
export function mailtoLink(to: string, cc: string[], draft: EmailDraft): EmailLink {
  const copy = cc.length ? `cc=${addresses(cc)}&` : '';
  return fit(
    `mailto:${addresses([to])}?${copy}subject=${enc(draft.subject)}`,
    enc(draft.body.replace(/\r?\n/g, '\r\n')),
    MAILTO_MAX
  );
}

/** Nova mensagem no Gmail web, já preenchida. */
export function gmailLink(to: string, cc: string[], draft: EmailDraft): EmailLink {
  const copy = cc.length ? `&cc=${addresses(cc)}` : '';
  return fit(
    `https://mail.google.com/mail/?view=cm&fs=1&to=${addresses([to])}${copy}&su=${enc(draft.subject)}`,
    enc(draft.body),
    GMAIL_MAX
  );
}

/** Lista colada pela gestão: um por linha ou separados por vírgula, ponto e vírgula ou espaço. */
export function splitEmails(text: string): string[] {
  return text.split(/[\s,;]+/).filter(Boolean);
}
