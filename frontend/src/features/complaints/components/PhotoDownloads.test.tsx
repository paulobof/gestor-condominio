import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

import { api } from '@/lib/api';
import { toast } from 'sonner';
import type { Complaint } from '../api/complaintsApi';
import { PhotoDownloads } from './PhotoDownloads';

const mk = (id: string, code: number, types: string[]) =>
  ({
    id,
    code,
    photos: types.map((contentType, i) => ({ id: `${id}p${i}`, ordering: i, contentType })),
  }) as Complaint;

const names: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  names.length = 0;
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    names.push(this.download);
  });
  vi.mocked(api.get).mockResolvedValue({ data: new Blob() });
});

describe('PhotoDownloads', () => {
  it('sem fotos não mostra nada', () => {
    const { container } = render(<PhotoDownloads complaints={[mk('a', 1, [])]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('baixa todas com nome que identifica a reclamação', async () => {
    render(
      <PhotoDownloads
        complaints={[mk('a', 1, ['image/jpeg', 'image/png']), mk('b', 2, ['image/webp'])]}
      />
    );
    expect(screen.getByText(/As fotos não vão sozinhas no e-mail/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Baixar todas (3)' }));
    await waitFor(() =>
      expect(names).toEqual([
        'reclamacao-1-foto-1.jpg',
        'reclamacao-1-foto-2.png',
        'reclamacao-2-foto-1.webp',
      ])
    );
    expect(api.get).toHaveBeenCalledWith('/complaints/a/photos/ap0/file', { responseType: 'blob' });
  });

  it('falha ao baixar avisa', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('x'));
    render(<PhotoDownloads complaints={[mk('a', 1, ['image/jpeg'])]} />);
    await userEvent.click(screen.getByRole('button', { name: '#1: 1 foto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});
