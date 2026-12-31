import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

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
    getSyndicEmail: vi.fn(),
    setSyndicEmail: vi.fn(),
    confirmBatchByEmail: vi.fn(),
    sendBatchToSyndic: vi.fn(),
  };
});

import { ComplaintForwardPage } from './ComplaintForwardPage';
import {
  adminQueue,
  confirmBatchByEmail,
  createBatch,
  getSyndicContact,
  getSyndicEmail,
  setSyndicEmail,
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
    source: 'NONE',
    available: false,
    maskedPhone: null,
    configuredPhone: null,
  });
  vi.mocked(getSyndicEmail).mockResolvedValue({
    to: 'sindica@example.com',
    cc: ['conselho1@example.com', 'conselho2@example.com'],
  });
  vi.mocked(previewBatch).mockResolvedValue({
    text: 'Reclamações — LOTE',
    count: 1,
    email: { subject: 'Assunto do lote', body: 'Olá,\n\nReclamações — LOTE' },
  });
  vi.mocked(confirmBatchByEmail).mockResolvedValue({
    id: 'b1',
    sentAt: '2026-10-17T12:00:00Z',
    sentByName: 'Admin',
    complaintCount: 1,
    renderedText: 'Reclamações — LOTE',
    channel: 'EMAIL',
  });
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
    await userEvent.click(screen.getByRole('button', { name: 'Preparar e-mail' }));

    expect(previewBatch).toHaveBeenCalledWith(['b']);
    expect(await screen.findByLabelText('Texto do e-mail')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Copiar texto' }));
    expect(writeText).toHaveBeenCalledWith('Olá,\n\nReclamações — LOTE');

    const mail = screen.getByRole('link', { name: 'Abrir no e-mail' });
    expect(mail.getAttribute('href')).toMatch(
      /^mailto:sindica@example\.com\?cc=conselho1@example\.com,conselho2@example\.com&subject=/
    );
    expect(screen.getByRole('link', { name: 'Abrir no Gmail' })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    );
    await userEvent.click(mail);
    expect(confirmBatchByEmail).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole('button', { name: 'Já enviei, marcar como encaminhadas' })
    );
    expect(screen.getByRole('alertdialog')).toHaveTextContent('a reclamação #2?');
    await userEvent.click(screen.getByRole('button', { name: 'Sim, já enviei' }));
    await waitFor(() =>
      expect(confirmBatchByEmail).toHaveBeenCalledWith(['b'], 'Reclamações — LOTE')
    );
    expect(toast.success).toHaveBeenCalledWith('1 reclamação(ões) encaminhada(s) por e-mail.');
  });

  it('conflito ao confirmar mostra a mensagem do backend e recarrega', async () => {
    vi.mocked(confirmBatchByEmail).mockRejectedValue({
      response: {
        data: { message: 'A reclamação #2 não está mais pronta para encaminhar. Recarregue.' },
      },
    });
    renderPage();
    await screen.findAllByRole('checkbox');
    await userEvent.click(screen.getByRole('button', { name: 'Preparar e-mail' }));
    await screen.findByLabelText('Texto do e-mail');
    await userEvent.click(
      screen.getByRole('button', { name: 'Já enviei, marcar como encaminhadas' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sim, já enviei' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'A reclamação #2 não está mais pronta para encaminhar. Recarregue.'
      )
    );
    expect(adminQueue).toHaveBeenCalledTimes(2);
  });

  it('texto desatualizado (BATCH_STALE) avisa, limpa o texto e recarrega', async () => {
    vi.mocked(confirmBatchByEmail).mockRejectedValue({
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
    await userEvent.click(screen.getByRole('button', { name: 'Preparar e-mail' }));
    await screen.findByLabelText('Texto do e-mail');
    await userEvent.click(
      screen.getByRole('button', { name: 'Já enviei, marcar como encaminhadas' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sim, já enviei' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Alguma reclamação mudou depois que o texto foi gerado. Gere o texto de novo e copie antes de confirmar.'
      )
    );
    expect(confirmBatchByEmail).toHaveBeenCalledWith(['a', 'b'], 'Reclamações — LOTE');
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Texto do e-mail' })).not.toBeInTheDocument()
    );
  });

  it('sem nada marcado não gera texto', async () => {
    renderPage();
    const boxes = await screen.findAllByRole('checkbox');
    for (const b of boxes) await userEvent.click(b);
    expect(screen.getByRole('button', { name: 'Preparar e-mail' })).toBeDisabled();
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

  it('sem WhatsApp configurado, nenhum botão de WhatsApp aparece', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar e-mail' }));
    await screen.findByLabelText('Texto do e-mail');
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });

  it('com WhatsApp configurado, envia o texto do lote por ele depois de confirmar', async () => {
    vi.mocked(getSyndicContact).mockResolvedValue({
      source: 'USER',
      available: true,
      maskedPhone: '••••7777',
      configuredPhone: null,
    });
    vi.mocked(sendBatchToSyndic).mockResolvedValue({
      id: 'b1',
      sentAt: '2026-10-17T12:00:00Z',
      sentByName: 'Admin',
      complaintCount: 2,
      renderedText: 'Reclamações — LOTE',
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar e-mail' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Enviar por WhatsApp (••••7777)' })
    );
    expect(sendBatchToSyndic).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Sim, enviar por WhatsApp' }));
    await waitFor(() =>
      expect(sendBatchToSyndic).toHaveBeenCalledWith(['a', 'b'], 'Reclamações — LOTE')
    );
    expect(confirmBatchByEmail).not.toHaveBeenCalled();
  });

  it('entregue por outro meio: marca sem e-mail', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar e-mail' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Já entreguei por outro meio' })
    );
    await userEvent.click(screen.getByRole('button', { name: 'Sim, marcar como encaminhadas' }));
    await waitFor(() => expect(createBatch).toHaveBeenCalledWith(['a', 'b'], 'Reclamações — LOTE'));
  });

  it('sem destinatário: explica, cadastra e libera o envio', async () => {
    vi.mocked(getSyndicEmail).mockResolvedValue({ to: null, cc: [] });
    vi.mocked(setSyndicEmail).mockResolvedValue({
      to: 'sindica@example.com',
      cc: ['c1@example.com', 'c2@example.com'],
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar e-mail' }));
    expect(await screen.findByRole('button', { name: 'Cadastrar e-mails' })).toBeEnabled();
    expect(screen.queryByRole('link', { name: 'Abrir no e-mail' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Já enviei/ })).not.toBeInTheDocument();
    // Nada pré-preenchido.
    expect(screen.getByLabelText('E-mail da síndica ou administração')).toHaveValue('');
    expect(screen.getByLabelText(/E-mails do conselho/)).toHaveValue('');

    await userEvent.type(
      screen.getByLabelText('E-mail da síndica ou administração'),
      'sindica@example.com'
    );
    await userEvent.type(
      screen.getByLabelText(/E-mails do conselho/),
      'c1@example.com, c2@example.com'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e-mails' }));
    await waitFor(() =>
      expect(setSyndicEmail).toHaveBeenCalledWith('sindica@example.com', [
        'c1@example.com',
        'c2@example.com',
      ])
    );
    expect(await screen.findByRole('link', { name: 'Abrir no e-mail' })).toBeInTheDocument();
  });

  it('texto que não cabe no link: abre sem corpo, avisa e copia', async () => {
    const body = 'Descrição longa. '.repeat(500);
    vi.mocked(previewBatch).mockResolvedValue({
      text: 'x',
      count: 2,
      email: { subject: 'S', body },
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Preparar e-mail' }));
    const mail = await screen.findByRole('link', { name: 'Abrir no e-mail' });
    expect(mail.getAttribute('href')).not.toContain('body=');
    expect(screen.getByRole('note')).toHaveTextContent('você cola no corpo do e-mail');
    await userEvent.click(mail);
    expect(writeText).toHaveBeenCalledWith(body);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Texto copiado: cole no corpo do e-mail.')
    );
  });

  it('salva o WhatsApp da síndica (opcional)', async () => {
    vi.mocked(setSyndicPhone).mockResolvedValue({
      source: 'SETTING',
      available: true,
      maskedPhone: '••••6666',
      configuredPhone: '11977776666',
    });
    renderPage();
    await userEvent.type(await screen.findByLabelText('Número com DDD'), '11977776666');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar número' }));
    await waitFor(() => expect(setSyndicPhone).toHaveBeenCalledWith('11977776666'));
  });

  it('sem aceitas: diz de onde elas vêm', async () => {
    vi.mocked(adminQueue).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
    });
    renderPage();
    expect(await screen.findByText(/Nenhuma reclamação aceita aguardando envio/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Preparar e-mail' })).not.toBeInTheDocument();
  });
});

describe('ComplaintForwardPage no computador', () => {
  beforeEach(() => stubScreen(true));
  afterEach(() => vi.unstubAllGlobals());

  it('tabela com seleção: tira uma e prepara só as outras', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: /aceitas, aguardando envio/i });
    await userEvent.click(within(table).getByRole('checkbox', { name: /Selecionar #1/ }));
    expect(screen.getByText('1 de 2 selecionada(s)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Preparar e-mail' }));
    expect(previewBatch).toHaveBeenCalledWith(['b']);
  });

  it('vindo da linha de uma reclamação, só ela começa marcada', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/reclamacoes/encaminhar?id=b']}>
        <ComplaintForwardPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('checkbox', { name: /Selecionar #2/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Selecionar #1/ })).not.toBeChecked();
  });

  it('lotes enviados em tabela, com o texto sob demanda', async () => {
    vi.mocked(listBatches).mockResolvedValue([
      {
        id: 'b1',
        sentAt: '2026-10-17T12:00:00Z',
        sentByName: 'Admin',
        complaintCount: 3,
        renderedText: 'Texto do lote',
        channel: 'EMAIL',
      },
    ]);
    renderPage();
    await screen.findByRole('table', { name: 'Lotes enviados à síndica' });
    expect(screen.queryByText('Texto do lote')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ver texto' }));
    expect(screen.getByText('Texto do lote')).toBeInTheDocument();
  });
});
