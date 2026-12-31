import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

import { ComplaintCard } from './ComplaintCard';
import { api } from '@/lib/api';
import type { Complaint } from '../api/complaintsApi';

const base: Complaint = {
  id: 'c1',
  code: 123,
  typeId: 't1',
  typeName: 'Manutenção',
  subtypeId: 's1',
  subtypeName: 'Pintura',
  locationId: 'l1',
  locationName: 'Torre 2',
  locationDetail: null,
  description: 'Parede descascando',
  status: 'FORWARDED',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-10-10T12:00:00Z',
  forwardedAt: '2026-10-17T12:00:00Z',
  resolvedAt: null,
  editable: false,
  photos: [],
};

function renderCard(c: Complaint, showThumbnail = true) {
  return render(
    <MemoryRouter>
      <ul>
        <ComplaintCard c={c} to="/reclamacoes/c1" showThumbnail={showThumbnail} />
      </ul>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:thumb');
  globalThis.URL.revokeObjectURL = vi.fn();
  vi.mocked(api.get).mockResolvedValue({ data: new Blob(['x']) });
});

describe('ComplaintCard', () => {
  it('mostra a miniatura da primeira foto, com alt e sem botão dentro do link', async () => {
    renderCard({
      ...base,
      photos: [
        { id: 'p2', ordering: 1, contentType: 'image/jpeg' },
        { id: 'p1', ordering: 0, contentType: 'image/jpeg' },
      ],
    });
    const img = await screen.findByRole('img', { name: 'Foto da reclamação #123' });
    expect(img).toHaveAttribute('src', 'blob:thumb');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/complaints/c1/photos/p1/file', {
      responseType: 'blob',
    });
  });

  it('sem fotos não baixa nem mostra imagem', () => {
    renderCard(base);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('sem showThumbnail não mostra miniatura', () => {
    renderCard({ ...base, photos: [{ id: 'p1', ordering: 0, contentType: 'image/jpeg' }] }, false);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('falha ao baixar a foto não quebra o card e fica indicada', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('403'));
    renderCard({ ...base, photos: [{ id: 'p1', ordering: 0, contentType: 'image/jpeg' }] });
    expect(
      await screen.findByRole('img', { name: 'Foto da reclamação #123 (não carregou)' })
    ).toBeInTheDocument();
    expect(screen.getByText('Manutenção › Pintura')).toBeInTheDocument();
  });
});
