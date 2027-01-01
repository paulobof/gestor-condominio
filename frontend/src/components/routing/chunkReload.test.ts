import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isChunkLoadError, reloadOnceForNewVersion } from './chunkReload';

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/Page-abc.js',
    'error loading dynamically imported module: https://x/assets/Page-abc.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/Page-abc.css',
  ])('reconhece "%s"', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
  });

  it('erro comum de código não é falha de chunk', () => {
    expect(
      isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'x')"))
    ).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('reloadOnceForNewVersion', () => {
  const reload = vi.fn();
  beforeEach(() => {
    sessionStorage.clear();
    reload.mockClear();
  });

  it('recarrega na primeira falha', () => {
    expect(reloadOnceForNewVersion(reload, 1_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('não entra em loop: a segunda falha logo depois fica na tela de erro', () => {
    reloadOnceForNewVersion(reload, 1_000);
    expect(reloadOnceForNewVersion(reload, 5_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('num deploy seguinte, bem depois, recarrega de novo', () => {
    reloadOnceForNewVersion(reload, 1_000);
    expect(reloadOnceForNewVersion(reload, 1_000 + 10 * 60_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
