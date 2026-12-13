import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { createSplashWindow } from '../../src/main/runtime.js';

const state = vi.hoisted(() => ({ dir: '', source: '', systemDark: false, background: '', html: '' }));

vi.mock('electron', () => ({
  app: { getPath: () => state.dir },
  nativeTheme: {
    set themeSource(value: string) { state.source = value; },
    get shouldUseDarkColors() {
      return state.source === 'system' ? state.systemDark : state.source === 'dark';
    },
  },
  BrowserWindow: class {
    webContents = { once() {} };
    constructor(options: { backgroundColor: string }) { state.background = options.backgroundColor; }
    loadURL(url: string) { state.html = decodeURIComponent(url); }
  },
}));

afterEach(() => rmSync(state.dir, { recursive: true, force: true }));

it.each([
  [null, true, 'light', '#f2f4f5'],
  ['invalid', true, 'light', '#f2f4f5'],
  ['light', true, 'light', '#f2f4f5'],
  ['dark', false, 'dark', '#202020'],
  ['system', true, 'system', '#202020'],
  ['system', false, 'system', '#f2f4f5'],
] as const)('paints the native and HTML splash together for %s (OS dark: %s)', (saved, systemDark, source, background) => {
  state.dir = mkdtempSync(join(tmpdir(), 'od-splash-'));
  state.systemDark = systemDark;
  if (saved) writeFileSync(join(state.dir, 'splash-theme'), saved);
  createSplashWindow();
  expect(state.source).toBe(source);
  expect(state.background).toBe(background);
  expect(state.html).toContain('background: light-dark(#f2f4f5, #202020);');
  expect(state.html).toContain('color-scheme: light dark;');
});
