import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The service worker, run in a scope made by hand: a cache that is a map, and a network that
 * can be cut. The file is plain JavaScript served as it is, so what is read here is what ships.
 */
const SOURCE = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const SCOPE = 'https://game.example/';
const PAGE = '<!doctype html><script type="module" crossorigin src="/assets/index-AbC123.js"></script>';

interface Extendable {
  waitUntil(work: Promise<unknown>): void;
}

function startWorker() {
  const stored = new Map<string, Response>();
  const listeners = new Map<string, (event: never) => void>();
  let online = true;

  const network = async (request: string | { url: string }): Promise<Response> => {
    if (!online) throw new TypeError('offline');
    const url = typeof request === 'string' ? request : request.url;
    const body = url === SCOPE || url.endsWith('index.html') ? PAGE : `content of ${url}`;
    const response = new Response(body, { status: 200 });
    Object.defineProperty(response, 'type', { value: 'basic' });
    return response;
  };
  const cache = {
    addAll: async (urls: string[]) => {
      for (const url of urls) stored.set(url, await network(url));
    },
    match: async (request: string | { url: string }) =>
      stored.get(typeof request === 'string' ? request : request.url)?.clone(),
    put: async (request: { url: string }, response: Response) => void stored.set(request.url, response),
  };
  const self = {
    registration: { scope: SCOPE },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    addEventListener: (type: string, listener: (event: never) => void) => listeners.set(type, listener),
  };
  const caches = { open: async () => cache, keys: async () => [], delete: async () => true };
  new Function('self', 'caches', 'fetch', SOURCE)(self, caches, network);

  return {
    async install(): Promise<void> {
      let work: Promise<unknown> = Promise.resolve();
      const event: Extendable = { waitUntil: (promise) => void (work = promise) };
      listeners.get('install')!(event as never);
      await work;
    },
    goOffline: () => void (online = false),
    async open(path: string): Promise<string | null> {
      let answer: Promise<Response> | null = null;
      const request = { url: new URL(path, SCOPE).href, method: 'GET', mode: 'cors' };
      listeners.get('fetch')!({ request, respondWith: (r: Promise<Response>) => void (answer = r) } as never);
      return answer ? (answer as Promise<Response>).then((r) => r.text(), () => null) : null;
    },
  };
}

describe('offline play', () => {
  it('starts offline after a single visit', async () => {
    const worker = startWorker();
    await worker.install();
    worker.goOffline();

    expect(await worker.open('')).toBe(PAGE);
    expect(await worker.open('assets/index-AbC123.js')).toContain('index-AbC123.js');
    // `manifest.json` is for the art tools: the game never asks for it.
    const sheets = readdirSync(new URL('../public/art/', import.meta.url)).filter((name) => name !== 'manifest.json');
    expect(sheets.length).toBeGreaterThan(5);
    for (const name of sheets) expect(await worker.open(`art/${name}`), name).toContain(name);
  });
});
