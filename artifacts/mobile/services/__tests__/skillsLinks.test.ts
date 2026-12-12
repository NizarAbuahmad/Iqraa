/**
 * Skills Corner routes and labels. A present-mode URL is shareable, so the
 * param is untrusted: it resolves to a known routine or to nothing.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SKILL_IDS, SKILL_ROUTINES } from '@workspace/curriculum/skills';
import { SKILLS_ROUTE, resolveSkillParam, skillsRoutinePath, skillsShareUrl } from '../skillsLinks.ts';
import { getT } from '../i18n.ts';
import { GROUP_LABEL, LEVEL_LABEL, SKILL_ICON, SKILL_LABEL, localDigits } from '../skillsLabels.ts';

describe('skills routes', () => {
  it('builds the present-mode path, encoding unsafe ids', () => {
    assert.equal(SKILLS_ROUTE, '/curriculum/skills');
    assert.equal(skillsRoutinePath('odd-one-out'), '/curriculum/skills/odd-one-out');
    assert.equal(skillsRoutinePath('a b/c'), '/curriculum/skills/a%20b%2Fc');
  });

  it('shares the live site, never a dev or app-scheme link', () => {
    assert.equal(skillsShareUrl('odd-one-out'), 'https://app.iqrra.com/curriculum/skills/odd-one-out');
    assert.doesNotMatch(skillsShareUrl('odd-one-out'), /localhost|^mobile:/);
  });

  it('resolves every shipped routine from its own path', () => {
    for (const r of SKILL_ROUTINES) {
      const id = decodeURIComponent(skillsRoutinePath(r.id).slice(SKILLS_ROUTE.length + 1));
      assert.equal(resolveSkillParam(id)?.id, r.id);
    }
  });

  it('returns null for unknown, empty, missing and hostile params', () => {
    assert.equal(resolveSkillParam('nope'), null);
    assert.equal(resolveSkillParam(''), null);
    assert.equal(resolveSkillParam(undefined), null);
    assert.equal(resolveSkillParam([]), null);
    assert.equal(resolveSkillParam('__proto__'), null);
    assert.equal(resolveSkillParam('../lab'), null);
    assert.equal(resolveSkillParam(['odd-one-out', 'x'])?.id, 'odd-one-out');
  });
});

describe('skills labels', () => {
  it('label and draw every skill, group and level', () => {
    for (const s of SKILL_IDS) {
      assert.ok(SKILL_LABEL[s], `${s} label`);
      assert.ok(SKILL_ICON[s], `${s} icon`);
    }
    for (const g of ['individual', 'pairs', 'groups', 'class'] as const) assert.ok(GROUP_LABEL[g], g);
    assert.equal(LEVEL_LABEL.length, 3);
  });

  it('turns digits Arabic for Arabic only', () => {
    assert.equal(localDigits('2 / 4', 'ar'), '٢ / ٤');
    assert.equal(localDigits('2 / 4', 'en'), '2 / 4');
  });
});

describe('skills minutes label', () => {
  it('agrees with the number in Arabic', () => {
    const t = getT('ar') as unknown as (key: string, ...args: unknown[]) => string;
    assert.equal(t('skillsMinutes', 1), 'دقيقة واحدة');
    assert.equal(t('skillsMinutes', 2), 'دقيقتان');
    assert.equal(t('skillsMinutes', 8), '8 دقائق');
    assert.equal(t('skillsMinutes', 12), '12 دقيقة');
  });
});
