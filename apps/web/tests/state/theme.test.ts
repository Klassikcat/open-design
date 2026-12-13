// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyAppearanceToDocument } from '../../src/state/appearance';
import { loadConfig } from '../../src/state/config';

const layout = readFileSync(resolve(import.meta.dirname, '../../app/layout.tsx'), 'utf8');
const script = /const themeInitScript = `([^`]*)`;/.exec(layout)?.[1];
if (!script) throw new Error('Missing theme init script');
const firstPaint = new Function(script);

describe('appearance from first paint through hydration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('style');
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.remove());
  });

  it.each([
    [undefined, 'light'],
    ['bogus', 'light'],
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', 'system'],
  ] as const)('resolves stored %s as %s without overriding the theme palette', (theme, expected) => {
    const stored = JSON.stringify({ theme, accentColor: '#353535' });
    vi.stubGlobal('localStorage', { getItem: () => stored, setItem: vi.fn() });
    const root = document.documentElement;
    const attribute = expected === 'system' ? null : expected;
    const colors = ['light', 'dark'].map(scheme => {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.media = `(prefers-color-scheme: ${scheme})`;
      return document.head.appendChild(meta);
    });
    const expectedColors = [
      expected === 'dark' ? '#202020' : '#f7f7f7',
      expected === 'light' ? '#f7f7f7' : '#202020',
    ];
    firstPaint();
    expect(colors.map(meta => meta.content)).toEqual(expectedColors);
    expect(root.getAttribute('data-theme')).toBe(attribute);
    expect(root.style.getPropertyValue('--accent')).toBe('');

    const config = loadConfig();
    expect(config.theme).toBe(expected);
    root.setAttribute('data-theme', 'stale');
    colors.forEach(meta => { meta.content = ''; });
    applyAppearanceToDocument(config);
    expect(colors.map(meta => meta.content)).toEqual(expectedColors);
    expect(root.getAttribute('data-theme')).toBe(attribute);
    expect(root.style.getPropertyValue('--accent')).toBe('');
  });

  it('defaults to light even when storage is inaccessible', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); } });
    firstPaint();
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
