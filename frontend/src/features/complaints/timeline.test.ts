import { describe, expect, it } from 'vitest';
import type { Complaint, ComplaintProgress, ComplaintStatus } from './api/complaintsApi';
import { deadlineOf, latestStepOf, timelineOf } from './timeline';

const TODAY = '2026-12-30';
const EMPTY: ComplaintProgress = {
  reopenedAt: null,
  receivedAt: null,
  acceptedAt: null,
  forwardedAt: null,
  closedAt: null,
};

function complaint(
  status: ComplaintStatus,
  progress: Partial<ComplaintProgress> = {},
  extra: Partial<Complaint> = {}
): Complaint {
  return {
    id: 'c1',
    code: 1,
    typeId: 't',
    typeName: 'Manutenção',
    subtypeId: 's',
    subtypeName: 'Pintura',
    locationId: 'l',
    locationName: 'Torre 2',
    locationDetail: null,
    description: 'Parede descascando',
    status,
    dueDate: null,
    rejectionReason: null,
    resolutionNote: null,
    syndicResponse: null,
    syndicResponseAt: null,
    createdAt: '2026-12-01T12:00:00Z',
    forwardedAt: null,
    resolvedAt: null,
    editable: false,
    photos: [],
    progress: { ...EMPTY, ...progress },
    ...extra,
  };
}

const summary = (c: Complaint) => timelineOf(c, TODAY).map((s) => `${s.key}:${s.state}`);

describe('timelineOf', () => {
  it('recém-enviada: só o envio cumprido, o resto pendente e o prazo por definir', () => {
    const c = complaint('OPEN');
    expect(summary(c)).toEqual([
      'sent:current',
      'received:pending',
      'accepted:pending',
      'forwarded:pending',
      'due:pending',
      'end:pending',
    ]);
    expect(timelineOf(c, TODAY)[4].text).toBe('A síndica ainda não definiu');
  });

  it('encaminhada: cada etapa com a sua data', () => {
    const c = complaint(
      'FORWARDED',
      {
        receivedAt: '2026-12-02T12:00:00Z',
        acceptedAt: '2026-12-03T12:00:00Z',
        forwardedAt: '2026-12-04T12:00:00Z',
      },
      { dueDate: '2027-02-10' }
    );
    expect(summary(c)).toEqual([
      'sent:done',
      'received:done',
      'accepted:done',
      'forwarded:current',
      'due:pending',
      'end:pending',
    ]);
    expect(timelineOf(c, TODAY).map((s) => s.at ?? s.text)).toEqual([
      '2026-12-01T12:00:00Z',
      '2026-12-02T12:00:00Z',
      '2026-12-03T12:00:00Z',
      '2026-12-04T12:00:00Z',
      '10/02/2027',
      undefined,
    ]);
  });

  it('reaberta: indica a reabertura e não traz as datas do ciclo anterior', () => {
    const c = complaint(
      'IN_REVIEW',
      { reopenedAt: '2026-12-20T12:00:00Z', receivedAt: '2026-12-21T12:00:00Z' },
      { forwardedAt: '2026-12-04T12:00:00Z' }
    );
    expect(summary(c)).toEqual([
      'sent:done',
      'reopened:done',
      'received:current',
      'accepted:pending',
      'forwarded:pending',
      'due:pending',
      'end:pending',
    ]);
  });

  it('recusada: termina ali, sem prazo nem etapas que não vão acontecer', () => {
    const c = complaint('REJECTED', {
      receivedAt: '2026-12-02T12:00:00Z',
      closedAt: '2026-12-03T12:00:00Z',
    });
    expect(summary(c)).toEqual(['sent:done', 'received:done', 'end:current']);
    expect(timelineOf(c, TODAY)[2]).toMatchObject({
      label: 'Recusada pela gestão',
      at: '2026-12-03T12:00:00Z',
    });
  });

  it.each([
    ['RESOLVED', 'Resolvida'],
    ['DISAPPROVED', 'Reprovada pela síndica'],
  ] as const)('%s: o prazo deixa de ser cobrado', (status, label) => {
    const c = complaint(status, { closedAt: '2026-12-29T12:00:00Z' }, { dueDate: '2026-12-10' });
    const steps = timelineOf(c, TODAY);
    expect(steps[steps.length - 1]).toMatchObject({ label, state: 'current' });
    expect(steps.find((s) => s.key === 'due')).toMatchObject({ state: 'done', note: undefined });
  });

  it('etapa cumprida sem data no histórico diz isso, em vez de parecer pendente', () => {
    const steps = timelineOf(complaint('READY', { acceptedAt: '2026-12-03T12:00:00Z' }), TODAY);
    expect(steps[1]).toMatchObject({ state: 'done', text: 'Data não registrada' });
  });

  it('backend antigo (sem progress): usa as datas que já existiam', () => {
    const old = { ...complaint('FORWARDED'), progress: undefined };
    expect(
      timelineOf({ ...old, forwardedAt: '2026-12-04T12:00:00Z' }, TODAY).find(
        (s) => s.key === 'forwarded'
      )?.at
    ).toBe('2026-12-04T12:00:00Z');
    expect(
      timelineOf({ ...old, status: 'READY', forwardedAt: '2026-12-04T12:00:00Z' }, TODAY).find(
        (s) => s.key === 'forwarded'
      )?.state
    ).toBe('pending');
  });
});

describe('deadlineOf', () => {
  it.each([
    ['2026-12-21', 'overdue', 'Vencido há 9 dias'],
    ['2026-12-29', 'overdue', 'Vencido há 1 dia'],
    ['2026-12-30', 'soon', 'Vence hoje'],
    ['2026-12-31', 'soon', 'Vence em 1 dia'],
    ['2027-01-02', 'soon', 'Vence em 3 dias'],
    ['2027-01-03', 'ok', 'Faltam 4 dias'],
  ])('prazo %s: %s, "%s"', (dueDate, tone, note) => {
    expect(deadlineOf(complaint('FORWARDED', {}, { dueDate }), TODAY)).toMatchObject({
      tone,
      note,
    });
  });
});

describe('latestStepOf', () => {
  it('data no fuso de São Paulo', () => {
    const c = complaint('IN_REVIEW', { receivedAt: '2026-12-03T01:30:00Z' });
    expect(latestStepOf(c)).toEqual({
      label: 'Recebida pela gestão',
      date: '02/12/2026',
      reopened: null,
    });
  });
});
