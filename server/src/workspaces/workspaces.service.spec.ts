import { describe, expect, it } from 'vitest';
import { buildWorkspaceSlug } from './workspaces.service.js';

describe('buildWorkspaceSlug', () => {
  it('converts name to lowercase kebab-case', () => {
    expect(buildWorkspaceSlug('Tim Nore AI 2026!')).toBe('tim-nore-ai-2026');
  });

  it('falls back to workspace when name has no alphanumeric characters', () => {
    expect(buildWorkspaceSlug('---***---')).toBe('workspace');
  });

  it('appends suffix and respects max length 120', () => {
    const longName = 'a'.repeat(150);
    const slug = buildWorkspaceSlug(longName, 'ab12cd');
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith('-ab12cd')).toBe(true);
  });
});
