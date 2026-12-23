import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, creerEntrees, type Entrees } from '../src/core/input.ts';
import { appliquerLangueAuDocument } from '../src/i18n/preference.ts';

/** A page reduced to what the inputs use: a window that dispatches, and one empty container. */
function key(type: 'keydown' | 'keyup', code: string, letter: string, extra: Record<string, unknown> = {}): Event {
  return Object.assign(new Event(type, { cancelable: true }), { code, key: letter, ...extra });
}

let page: EventTarget;
let inputs: Entrees;

beforeEach(() => {
  page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', {
    createElement: () => Object.assign(new EventTarget(), { querySelectorAll: () => [], remove: () => undefined }),
  });
  inputs = creerEntrees({ appendChild: () => undefined } as unknown as HTMLElement);
});

afterEach(() => {
  inputs.detruire();
  vi.unstubAllGlobals();
});

describe('keyboard', () => {
  it('opens the menu with the M of an AZERTY keyboard', () => {
    page.dispatchEvent(key('keydown', 'Semicolon', 'm'));
    expect(inputs.pressee('menu')).toBe(true);
  });

  it('still opens it with the M of a QWERTY keyboard', () => {
    page.dispatchEvent(key('keydown', 'KeyM', 'm'));
    expect(inputs.pressee('menu')).toBe(true);
  });

  it('stops walking when Command hid the release of the key', () => {
    page.dispatchEvent(key('keydown', 'ArrowRight', 'ArrowRight'));
    expect(inputs.maintenue('est')).toBe(true);
    page.dispatchEvent(key('keydown', 'MetaLeft', 'Meta', { metaKey: true }));
    page.dispatchEvent(key('keyup', 'MetaLeft', 'Meta'));
    expect(inputs.maintenue('est')).toBe(false);
  });
});

describe('touch buttons', () => {
  /** The seven buttons, as the page holds them once built. */
  function buildButtons() {
    const buttons = ACTIONS.map((action) => {
      const names = new Map<string, string>();
      return Object.assign(new EventTarget(), {
        dataset: { action },
        names,
        classList: { add: () => undefined, remove: () => undefined },
        setAttribute: (name: string, value: string) => void names.set(name, value),
        remove: () => undefined,
      });
    });
    const container = Object.assign(new EventTarget(), {
      innerHTML: '',
      querySelectorAll: () => buttons,
      remove: () => undefined,
    });
    vi.stubGlobal('document', { createElement: () => container, querySelectorAll: () => buttons });
    inputs = creerEntrees({ appendChild: () => undefined } as unknown as HTMLElement);
    return { buttons, container };
  }

  it('are named in the language of the player', () => {
    const { buttons, container } = buildButtons();
    expect(container.innerHTML).not.toContain('aria-label="Haut"');
    const names = (): (string | undefined)[] => buttons.map((button) => button.names.get('aria-label'));
    appliquerLangueAuDocument('en');
    expect(names()).toEqual(['Up', 'Down', 'Right', 'Left', 'Confirm', 'Back', 'Menu']);
    appliquerLangueAuDocument('fr');
    expect(names()).toEqual(['Haut', 'Bas', 'Droite', 'Gauche', 'Valider', 'Retour', 'Menu']);
  });

  it('answer to a press made without a pointer', () => {
    vi.useFakeTimers();
    const { buttons } = buildButtons();
    const menu = buttons[ACTIONS.indexOf('menu')]!;
    menu.dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
    expect(inputs.pressee('menu')).toBe(true);
    vi.advanceTimersByTime(200);
    expect(inputs.maintenue('menu')).toBe(false);
    vi.useRealTimers();
  });
});

describe('taps on the canvas', () => {
  function touch(type: string, x: number, y: number): Event {
    const event = new Event(type, { cancelable: true });
    return Object.assign(event, { pointerType: 'touch', clientX: x, clientY: y });
  }

  it('keeps the place of a tap shorter than a frame until the frame has read it', () => {
    const canvas = new EventTarget();
    inputs.detruire();
    inputs = creerEntrees({ appendChild: () => undefined } as unknown as HTMLElement, {
      canvas: canvas as HTMLElement,
      pageToVirtual: (x, y) => ({ x, y }),
    });
    canvas.dispatchEvent(touch('pointerdown', 12, 34));
    canvas.dispatchEvent(touch('pointerup', 12, 34));
    expect(inputs.cliquePresse()).toBe(true);
    expect(inputs.pointeur).toEqual({ x: 12, y: 34 });
    inputs.finDeTrame();
    expect(inputs.cliquePresse()).toBe(false);
    expect(inputs.pointeur).toBeNull();
  });
});
