import { afterEach, describe, expect, it, vi } from 'vitest';
import { choisirFichier, lirePressePapiers } from '../src/save/storage.ts';

/** Lets the promises already settled run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** A page where the finger is down: the browser does not count it as a gesture yet. */
function stubTouchPage() {
  const page = new EventTarget();
  const activation = { isActive: false };
  const opened: boolean[] = [];
  const read: boolean[] = [];
  const input = Object.assign(new EventTarget(), {
    style: {},
    remove: () => undefined,
    click: () => void opened.push(activation.isActive),
  });
  vi.stubGlobal('window', page);
  vi.stubGlobal('navigator', {
    userActivation: activation,
    clipboard: {
      readText: async () => {
        read.push(activation.isActive);
        return 'pasted';
      },
    },
  });
  vi.stubGlobal('document', { createElement: () => input, body: { appendChild: () => undefined } });
  return {
    input,
    opened,
    read,
    liftFinger(): void {
      activation.isActive = true;
      page.dispatchEvent(new Event('pointerup'));
    },
  };
}

describe('what a phone only allows on a gesture', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens the file picker when the finger leaves the screen, not before', async () => {
    const page = stubTouchPage();
    const file = choisirFichier();
    await settle();
    expect(page.opened).toEqual([]);
    page.liftFinger();
    await settle();
    expect(page.opened).toEqual([true]);
    page.input.dispatchEvent(new Event('cancel'));
    expect(await file).toBeNull();
  });

  it('reads the clipboard under the same condition', async () => {
    const page = stubTouchPage();
    const text = lirePressePapiers();
    await settle();
    expect(page.read).toEqual([]);
    page.liftFinger();
    expect(await text).toBe('pasted');
    expect(page.read).toEqual([true]);
  });
});
