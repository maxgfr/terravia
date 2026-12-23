import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerEntrees, type Entrees } from '../src/core/input.ts';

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
