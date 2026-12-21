import { expect } from 'vitest';
import * as axeMatchers from 'vitest-axe/matchers';
import 'vitest-axe/extend-expect';

expect.extend(axeMatchers);
import '@testing-library/jest-dom';

// Configure React act environment for hydration and component testing (#305)
// @ts-expect-error React testing environment flag
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

if (typeof window !== 'undefined') {
  // jsdom exposes the Storage interface but no localStorage/sessionStorage
  // instances (and Node 22+ shadows them with an undefined experimental
  // global). Install an in-memory implementation so bare `localStorage` /
  // `sessionStorage` references and `Storage.prototype` spies work in tests.
  class MemoryStorage implements Storage {
    private store = new Map<string, string>();

    get length(): number {
      return this.store.size;
    }

    clear(): void {
      this.store.clear();
    }

    getItem(key: string): string | null {
      const value = this.store.get(key);
      return value === undefined ? null : value;
    }

    key(index: number): string | null {
      return Array.from(this.store.keys())[index] ?? null;
    }

    removeItem(key: string): void {
      this.store.delete(key);
    }

    setItem(key: string, value: string): void {
      this.store.set(String(key), String(value));
    }
  }

  const localStorageImpl = new MemoryStorage();
  const sessionStorageImpl = new MemoryStorage();
  const globals = globalThis as Record<string, unknown>;
  const win = window as unknown as Record<string, unknown>;

  for (const [key, value] of [
    ['localStorage', localStorageImpl],
    ['sessionStorage', sessionStorageImpl],
    ['Storage', MemoryStorage],
  ] as const) {
    Object.defineProperty(globals, key, { value, writable: true, configurable: true });
    Object.defineProperty(win, key, { value, writable: true, configurable: true });
  }

  if (!window.matchMedia) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }

  if (typeof navigator !== 'undefined' && !navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      configurable: true,
      value: {
        writeText: () => Promise.resolve(),
      },
    });
  }
}
