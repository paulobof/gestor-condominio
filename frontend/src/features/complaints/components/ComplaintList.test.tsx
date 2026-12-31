import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';
import type { Complaint } from '../api/complaintsApi';
import { ComplaintList, type ComplaintColumn } from './ComplaintList';

const c: Complaint = {
  id: 'c1',
  code: 7,
  typeId: 't',
  typeName: 'Manutenção',
  subtypeId: 's',
  subtypeName: 'Elétrica',
  locationId: 'l',
  locationName: 'Garagem',
  locationDetail: 'G2',
  description: 'Lâmpada queimada',
  status: 'FORWARDED',
  dueDate: '2026-12-22',
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-12-01T12:00:00Z',
  forwardedAt: '2026-12-04T12:00:00Z',
  resolvedAt: null,
  lastChargedAt: '2026-12-28T12:00:00Z',
  editable: false,
  photos: [],
  progress: {
    reopenedAt: null,
    receivedAt: '2026-12-02T12:00:00Z',
    acceptedAt: '2026-12-03T12:00:00Z',
    forwardedAt: '2026-12-04T12:00:00Z',
    closedAt: null,
  },
};

function renderList(show: ComplaintColumn[], rows = [c]) {
  render(
    <MemoryRouter>
      <ComplaintList
        rows={rows}
        caption="Reclamações"
        complaintOf={(r) => r}
        basePath="/admin/reclamacoes"
        show={show}
      />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), toFake: ['Date'] });
  stubScreen(true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ComplaintList no computador', () => {
  it('sem largura para a miniatura, indica ao lado do número que há foto', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('1280'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const photos = [{ id: 'p1', ordering: 0, contentType: 'image/png' }];
    renderList(['summary', ['photo', 'full']], [{ ...c, photos }]);
    expect(screen.getByRole('rowheader')).toHaveTextContent('1 foto');
    expect(screen.queryByRole('columnheader', { name: 'Foto' })).not.toBeInTheDocument();
  });

  it('mostra uma coluna por dado, com o prazo vencido por extenso e link para o detalhe', () => {
    renderList([
      'status',
      'type',
      'location',
      'summary',
      'sent',
      'received',
      'accepted',
      'forwarded',
      'due',
      'charged',
      'photo',
    ]);
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Nº',
      'Situação',
      'Tipo',
      'Local',
      'Resumo',
      'Enviada em',
      'Recebida em',
      'Aceita em',
      'Enviada à síndica',
      'Prazo',
      'Última cobrança',
      'Foto',
    ]);
    const row = screen.getByRole('row', { name: /Lâmpada queimada/ });
    expect(within(row).getByRole('link', { name: '#7 Manutenção › Elétrica' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/c1'
    );
    for (const text of ['01/12/2026', '02/12/2026', '03/12/2026', '04/12/2026', '28/12/2026']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(within(row).getByText('Vencido há 9 dias')).toBeInTheDocument();
    expect(within(row).getByText('Sem foto')).toBeInTheDocument();
  });

  it('usa a situação curta: a coluna é estreita', () => {
    renderList(['status'], [{ ...c, status: 'READY' }]);
    expect(screen.getByText('Aceita')).toBeInTheDocument();
  });

  it('motivo da recusa acompanha o resumo quando não tem coluna própria', () => {
    renderList(['summary'], [{ ...c, status: 'REJECTED', rejectionReason: 'Duplicada' }]);
    expect(screen.getByText('Motivo: Duplicada')).toBeInTheDocument();
  });
});
