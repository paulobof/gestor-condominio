import { describe, expect, it } from 'vitest';
import { GMAIL_MAX, MAILTO_MAX, gmailLink, mailtoLink, splitEmails } from './emailLinks';

const TO = 'sindica+predio@example.com';
const CC = ['conselho.a@example.com', 'b@example.com.br'];
const DRAFT = {
  subject: 'Reclamações — nº 1 & 2 + anexo #3?',
  body: 'Olá,\n\n1. #12 Portão "A&B" 100% + travado = não abre\n   Açúcar; à noite?',
};

describe('links de e-mail', () => {
  it('mailto: destinatários, assunto e texto voltam idênticos, com quebras em CRLF', () => {
    const { href, hasBody } = mailtoLink(TO, CC, DRAFT);
    expect(hasBody).toBe(true);
    expect(href.startsWith('mailto:sindica%2Bpredio@example.com?cc=')).toBe(true);
    const query = href.slice(href.indexOf('?') + 1);
    // Programas de e-mail não tratam "+" como espaço: nada pode sair como "+".
    expect(href).not.toMatch(/[+\s]/);
    const parts = Object.fromEntries(
      query.split('&').map((p) => [p.split('=')[0], decodeURIComponent(p.split('=')[1])])
    );
    expect(parts).toEqual({
      cc: CC.join(','),
      subject: DRAFT.subject,
      body: DRAFT.body.replace(/\n/g, '\r\n'),
    });
    expect(query).toContain('%0D%0A%0D%0A');
  });

  it('gmail: to, cc, su e body preservados', () => {
    const { href, hasBody } = gmailLink(TO, CC, DRAFT);
    expect(hasBody).toBe(true);
    const url = new URL(href);
    expect(url.origin + url.pathname).toBe('https://mail.google.com/mail/');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      view: 'cm',
      fs: '1',
      to: TO,
      cc: CC.join(','),
      su: DRAFT.subject,
      body: DRAFT.body,
    });
  });

  it('sem conselho não manda cópia vazia', () => {
    expect(mailtoLink(TO, [], DRAFT).href).not.toContain('cc=');
    expect(gmailLink(TO, [], DRAFT).href).not.toContain('cc=');
  });

  it.each([
    ['mailto', mailtoLink, MAILTO_MAX],
    ['gmail', gmailLink, GMAIL_MAX],
  ] as const)('%s: no limite vai inteiro; um a mais sai sem texto, nunca cortado', (_n, f, max) => {
    const base = f(TO, CC, { subject: 'S', body: '' }).href.length;
    const exact = f(TO, CC, { subject: 'S', body: 'x'.repeat(max - base) });
    expect(exact.hasBody).toBe(true);
    expect(exact.href).toHaveLength(max);
    const over = f(TO, CC, { subject: 'S', body: 'x'.repeat(max - base + 1) });
    expect(over.hasBody).toBe(false);
    expect(over.href).not.toContain('body=');
    expect(over.href).toContain('conselho.a@example.com');
    expect(over.href).toMatch(/su(bject)?=S/);
  });

  it('separa a lista colada pela gestão', () => {
    expect(splitEmails(' a@x.com, b@x.com;c@x.com\n\nd@x.com ')).toEqual([
      'a@x.com',
      'b@x.com',
      'c@x.com',
      'd@x.com',
    ]);
    expect(splitEmails('  ')).toEqual([]);
  });
});
