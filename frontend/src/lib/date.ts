/**
 * Utilitários de data para exibição. O backend serializa `LocalDate` como ISO
 * `yyyy-MM-dd` (ex.: `1990-01-02`); aqui formatamos para o padrão brasileiro
 * `dd/MM/yyyy`. Importante: a conversão é puramente textual (split da string),
 * **sem** `new Date(...)`, que interpretaria a data como UTC e deslocaria o dia
 * em America/Sao_Paulo (UTC-3).
 */

import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/** Formata uma data ISO (`yyyy-MM-dd`, com ou sem hora) para `dd/MM/yyyy`. */
export function formatDateBR(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/**
 * Formata um instante (timestamp ISO com fuso, ex.: `2026-10-18T02:30:00Z`) como
 * `dd/MM/yyyy` no fuso America/Sao_Paulo. Use para `Instant`s do backend; para
 * `LocalDate` use `formatDateBR`.
 */
export function formatInstantBR(value: string | null | undefined): string {
  if (!value) return '—';
  return formatInTimeZone(value, 'America/Sao_Paulo', 'dd/MM/yyyy');
}

/** Como `formatInstantBR`, com a hora: `04/12/2026 às 14:15`. */
export function formatInstantTimeBR(value: string): string {
  return formatInTimeZone(value, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm");
}

/** Dias de calendário entre duas datas ISO (`yyyy-MM-dd`): negativo se `to` já passou. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** Hoje (`yyyy-MM-dd`) no fuso America/Sao_Paulo — para comparar com `LocalDate` do backend. */
export function todayIsoSP(now: Date = new Date()): string {
  return formatInTimeZone(now, 'America/Sao_Paulo', 'yyyy-MM-dd');
}

const SAO_PAULO = 'America/Sao_Paulo';

/** Instante do backend no formato de `<input type="datetime-local">`, no horário de São Paulo. */
export function instantToLocalInput(value: string): string {
  return formatInTimeZone(value, SAO_PAULO, "yyyy-MM-dd'T'HH:mm");
}

/** Valor de `<input type="datetime-local">`, lido como horário de São Paulo, em instante ISO. */
export function localInputToInstant(value: string): string {
  return fromZonedTime(value, SAO_PAULO).toISOString();
}
