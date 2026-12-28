import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import translations from '../i18n.ts';

const root = join(import.meta.dirname, '..', '..');
const screen = readFileSync(join(root, 'app', 'my-suggestions.tsx'), 'utf8');
const profile = readFileSync(join(root, 'app', '(tabs)', 'profile.tsx'), 'utf8');
const suggest = readFileSync(join(root, 'app', 'suggest-feature.tsx'), 'utf8');
const layout = readFileSync(join(root, 'app', '_layout.tsx'), 'utf8');

describe('«اقتراحاتي»', () => {
  it('has its words in both languages', () => {
    for (const k of ['ideaRepliesTitle', 'ideaRepliesSubtitle', 'ideaRepliesEmpty', 'ideaRepliesError', 'ideaRepliesRetry', 'ideaRepliesFromTeam', 'suggestFeatureSeeMine']) {
      for (const lang of ['ar', 'en'] as const) {
        assert.ok((translations[lang] as unknown as Record<string, string>)[k], `${k} (${lang})`);
      }
    }
  });
  it('names the unseen reply in words, not only with a dot', () => {
    for (const lang of ['ar', 'en'] as const) {
      assert.ok((translations[lang] as unknown as Record<string, string>)['ideaRepliesNewReply'], `ideaRepliesNewReply (${lang})`);
    }
    assert.match(screen, /ideaRepliesNewReply/);
    assert.match(profile, /ideaRepliesNewReply/);
  });
  it('is a registered route', () => {
    assert.match(layout, /name="my-suggestions"/);
  });
  it('declares state with aria-* props, takes colours from useColors, and marks replies seen after loading', () => {
    assert.ok(!screen.includes('accessibilityState='));
    assert.ok(!/\bpalette\b/.test(screen), 'use useColors, not palette');
    assert.match(screen, /useColors\(\)/);
    assert.match(screen, /markMyIdeasSeen\(\)/);
  });
  it('is reached from Profile (with an unseen dot) and from the thank-you state', () => {
    assert.match(profile, /router\.push\('\/my-suggestions'/);
    assert.match(profile, /getMyIdeasSummary/);
    assert.match(suggest, /\/my-suggestions/);
  });
});
