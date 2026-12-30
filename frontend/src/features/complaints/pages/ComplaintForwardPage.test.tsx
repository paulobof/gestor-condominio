import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    adminQueue: vi.fn(),
    previewBatch: vi.fn(),
    createBatch: vi.fn(),
    listBatches: vi.fn(),
    getSyndicContact: vi.fn(),
    setSyndicPhone: vi.fn(),
    sendBatchToSyndic: vi.fn(),
  };
});

import { ComplaintForwardPage } from './ComplaintForwardPage';
import {
  adminQueue,
  createBatch,
  getSyndicContact,
  listBatches,
  previewBatch,
  sendBatchToSyndic,
  setSyndicPhone,
  type Complaint,
} from '../api/complaintsApi';
import { toast } from 'sonner';

const mk = (id: string, code: number): Complaint => ({
  id,
  code,
  typeId: 't',
  typeName: 'Manutenção',
  subtypeId: 's',
  subtypeName: 'Pintura',
  locationId: 'l',
  locationName: 'Torre 2',
  locationDetail: null,
  description: 'Parede',
  status: 'READY',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-10-10T12:00:00Z',
  forwardedAt: null,
  resolvedAt: null,
  editable: false,
  photos: [],
});

const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(navigator, { clipboard: { writeText } });
  vi.mocked(adminQueue).mockResolvedValue({
    content: [
      { complaint: mk('a', 1), authorName: 'X', unitCode: 'T1-1' },
      { complaint: mk('b', 2), authorName: 'Y', unitCode: 'T1-2' },
    ],
    totalElements: 2,
    totalPages: 1,
    number: 0,
  });
  vi.mocked(listBatches).mockResolvedValue([]);
  vi.mocked(getSyndicContact).mockResolvedValue({
    source: 'USER',
    available: true,
    maskedPhone: '••••7777',
    configuredPhone: null,
  });
  vi.mocked(previewBatch).mockResolvedValue({ text: 'Reclamações — LOTE', count: 1 });
  vi.mocked(createBatch).mockResolvedValue({
    id: 'b1',
    sentAt: '2026-10-17T12:00:00Z',
    sentByName: 'Admin',
    complaintCount: 1,
    renderedText: 'Reclamações — LOTE',
  });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ComplaintForwardPage />
    </MemoryRouter>
  );
}

describe('ComplaintForwardPage', () => {
  it('lista as prontas, todas marcadas por padrão', async () => {
    renderPage();
    expect(adminQueue).toHaveBeenCalledWith(['READY'], 0);
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    boxes.forEach((b) => expect(b).toBeChecked());
  });

  it('gera o texto só dos marcados, copia e confirma', async () => {
    renderPage();
    const [first] = await screen.findAllByRole('checkbox');
    await userEvent.click(first); // desmarca #1
    await userEvent.click(screen.getByRole('button', { name: 'Gerar texto' }));

    expect(previewBatch).toHaveBeenCalledWith(['b']);
    expect(await screen.findByDisplayValue('Reclamações — LOTE')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    expect(writeText).toHaveBeenCalledWith('Reclamações — LOTE');

    await userEvent.click(screen.getByRole('button', { name: 'Já enviei por fora: confirmar' }));
    await userEvent.click(screen.getByRole('button', { name: /sim, marcar como encaminhadas/i }));
    await waitFor(() => expect(createBatch).toHaveBeenCalledWith(['b'], 'Reclamações — LOTE'));
    expect(toast.success).toHaveBeenCalledWith('1 reclamação(ões) encaminhada(s).');
  });

  it('conflito ao confirmar mostra a mensagem do backend e recarrega', async () => {
    vi.mocked(createBatch).mockRejectedValue({
      response: {
        data: { message: 'A reclamação #2 não está mais pronta para encaminhar. Recarregue.' },
      },
    });
    renderPage();
    await screen.findAllByRole('checkbox');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar texto' }));
    await screen.findByDisplayValue('Reclamações — LOTE');
    await userEvent.click(screen.getByRole('button', { name: 'Já enviei por fora: confirmar' }));
    await userEvent.click(screen.getByRole('button', { name: /sim, marcar como encaminhadas/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'A reclamação #2 não está mais pronta para encaminhar. Recarregue.'
      )
    );
    expect(adminQueue).toHaveBeenCalledTimes(2);
  });

  it('texto desatualizado (BATCH_STALE) avisa, limpa o texto e recarrega', async () => {
    vi.mocked(createBatch).mockRejectedValue({
      response: {
        status: 409,
        data: {
          code: 'BATCH_STALE',
          message:
            'Alguma reclamação mudou depois que o texto foi gerado. Gere o texto de novo e copie antes de confirmar.',
        },
      },
    });
    renderPage();
    await screen.findAllByRole('checkbox');
    await userEvent.click(screen.getByRole('button', { name: 'Gerar texto' }));
    await screen.findByDisplayValue('Reclamações — LOTE');
    await userEvent.click(screen.getByRole('button', { name: 'Já enviei por fora: confirmar' }));
    await userEvent.click(screen.getByRole('button', { name: /sim, marcar como encaminhadas/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Alguma reclamação mudou depois que o texto foi gerado. Gere o texto de novo e copie antes de confirmar.'
      )
    );
    expect(createBatch).toHaveBeenCalledWith(['a', 'b'], 'Reclamações — LOTE');
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Texto do lote' })).not.toBeInTheDocument()
    );
  });

  it('sem nada marcado não gera texto', async () => {
    renderPage();
    const boxes = await screen.findAllByRole('checkbox');
    for (const b of boxes) await userEvent.click(b);
    expect(screen.getByRole('button', { name: 'Gerar texto' })).toBeDisabled();
  });

  it('carrega todas as páginas de prontas e mostra o total real', async () => {
    vi.mocked(adminQueue)
      .mockResolvedValueOnce({
        content: [
          { complaint: mk('a', 1), authorName: 'X', unitCode: 'T1-1' },
          { complaint: mk('b', 2), authorName: 'Y', unitCode: 'T1-2' },
        ],
        totalElements: 3,
        totalPages: 2,
        number: 0,
      })
      .mockResolvedValueOnce({
        content: [{ complaint: mk('c', 3), authorName: 'Z', unitCode: 'T1-3' }],
        totalElements: 3,
        totalPages: 2,
        number: 1,
      });
    renderPage();
    expect(await screen.findAllByRole('checkbox')).toHaveLength(3);
    expect(adminQueue).toHaveBeenCalledWith(['READY'], 1);
    expect(screen.getByText(/Aceitas, aguardando envio à síndica \(3\)/)).toBeInTheDocument();
  });

  it('"Enviar para a síndica" envia o lote pelo WhatsApp com o texto exibido', async () => {
    vi.mocked(sendBatchToSyndic).mockResolvedValue({
      id: 'b1',
      sentAt: '2026-10-17T12:00:00Z',
      sentByName: 'Admin',
      complaintCount: 2,
      renderedText: 'Reclamações — LOTE',
    });
    renderPage();
    expect(await screen.findByText(/síndica no app \(••••7777\)/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar texto' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar para a síndica' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, enviar por WhatsApp' }));
    await waitFor(() =>
      expect(sendBatchToSyndic).toHaveBeenCalledWith(['a', 'b'], 'Reclamações — LOTE')
    );
    expect(createBatch).not.toHaveBeenCalled();
  });

  it('sem destino: botão de enviar desabilitado com explicação; salvar o WhatsApp da síndica', async () => {
    vi.mocked(getSyndicContact).mockResolvedValue({
      source: 'NONE',
      available: false,
      maskedPhone: null,
      configuredPhone: null,
    });
    vi.mocked(setSyndicPhone).mockResolvedValue({
      source: 'SETTING',
      available: true,
      maskedPhone: '••••6666',
      configuredPhone: '11977776666',
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar texto' }));
    expect(await screen.findByRole('button', { name: 'Enviar para a síndica' })).toBeDisabled();
    expect(screen.getAllByText(/Não há para onde enviar/).length).toBeGreaterThan(0);
    await userEvent.type(screen.getByLabelText('WhatsApp da síndica'), '11977776666');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar número' }));
    await waitFor(() => expect(setSyndicPhone).toHaveBeenCalledWith('11977776666'));
    expect(await screen.findByRole('button', { name: 'Enviar para a síndica' })).toBeEnabled();
  });
});
