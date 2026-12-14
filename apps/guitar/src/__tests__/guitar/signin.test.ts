import { describe, expect, it } from 'vitest';
import { safeCallback } from '@/app/signin/SignInView';

describe('sign-in callback', () => {
  it('keeps same-app paths with their query', () => {
    expect(safeCallback('/tools')).toBe('/tools');
    expect(safeCallback('/song?id=abc#top')).toBe('/song?id=abc#top');
  });

  it('refuses anything that could leave the app', () => {
    for (const bad of [null, '', 'https://evil.test', '//evil.test', '/\\evil.test', '/\\/evil.test', '/\t/evil.test', 'javascript:alert(1)', '/.//evil.test', '/x/..//evil.test', '/%2e//evil.test']) {
      const out = safeCallback(bad);
      expect(out.startsWith('/') && !out.startsWith('//')).toBe(true);
      expect(out).not.toContain('evil');
    }
    // An encoded newline stays a path inside the app.
    expect(safeCallback('/%0a/x')).toBe('/%0a/x');
  });
});
