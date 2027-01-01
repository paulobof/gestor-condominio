import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { APP_NAME, useDocumentTitle } from './useDocumentTitle';

describe('useDocumentTitle', () => {
  it('põe o nome da tela antes do nome do app e volta ao nome do app ao sair', () => {
    const { unmount } = renderHook(() => useDocumentTitle('Avisos'));
    expect(document.title).toBe(`Avisos — ${APP_NAME}`);
    unmount();
    expect(document.title).toBe(APP_NAME);
  });

  it('sem nome de tela, fica só o nome do app', () => {
    renderHook(() => useDocumentTitle(undefined));
    expect(document.title).toBe(APP_NAME);
  });
});
