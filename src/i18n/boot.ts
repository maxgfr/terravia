/**
 * What the player reads when the game cannot start.
 *
 * The code that fails knows neither the language nor the page: it throws a key, and the
 * sentence is made here, at the last moment.
 */

import { traduire, type CleTexte, type Langue, type Params } from './index.ts';

export class BootError extends Error {
  // Declared then set, not a parameter property: Node runs this file with its types stripped.
  readonly key: CleTexte;
  readonly params: Params;

  constructor(key: CleTexte, params: Params = {}) {
    super(traduire('en', key, params));
    this.key = key;
    this.params = params;
  }
}

/** The headline, then the cause: translated when it is ours, as it came when it is not. */
export function bootMessage(langue: Langue, error: unknown): string {
  const detail =
    error instanceof BootError
      ? traduire(langue, error.key, error.params)
      : error instanceof Error
        ? error.message
        : String(error);
  return `${traduire(langue, 'boot.echec')}\n${detail}`;
}
