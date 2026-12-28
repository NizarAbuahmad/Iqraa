import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const sheet = readFileSync(join(root, 'components', 'admin', 'IdeaReplySheet.tsx'), 'utf8');
const dash = readFileSync(join(root, 'app', 'admin', 'dashboard.tsx'), 'utf8');
const svc = readFileSync(join(root, 'services', 'ideaReplies.ts'), 'utf8');

describe('the admin reply sheet', () => {
  it('wraps its body in KeyboardSafeView, because it holds a text input in a Modal', () => {
    assert.match(sheet, /<Modal\b/);
    assert.match(sheet, /<KeyboardSafeView\b/);
  });
  it('offers every status, caps the reply at 300 and shows a counter', () => {
    assert.match(sheet, /IDEA_STATUSES\.map/);
    assert.match(sheet, /maxLength=\{300\}/);
  });
  it('counts the reply in code points, like the API', () => {
    assert.match(sheet, /\[\.\.\.reply\]\.length/);
  });
  it('keeps the draft stable: state starts from the item, no effect resets it, a second tap on save is ignored', () => {
    assert.match(sheet, /useState<IdeaStatus>\(\s*item\?\.status/);
    assert.match(sheet, /useState\(\s*item\?\.reply/);
    assert.ok(!/useEffect/.test(sheet), 'a reset effect on the item object wipes the draft on every parent render');
    assert.match(sheet, /if \(busy\) return;/);
  });
  it('declares state with aria-* props', () => {
    assert.ok(!sheet.includes('accessibilityState='));
    assert.match(sheet, /aria-selected=/);
  });
  it('does not read the global palette', () => {
    assert.ok(!/\bpalette\b/.test(sheet));
  });
  it('saves through PATCH /feedback/:id, loading the client lazily', () => {
    assert.match(svc, /\/feedback\/\$\{id\}/);
    assert.match(svc, /method: 'PATCH'/);
    assert.ok(!/^import .*apiClient/m.test(svc));
  });
});

describe('the dashboard idea list', () => {
  it('has a reply button on an idea, a status filter, and a delete that says the author is not told', () => {
    assert.match(dash, /IdeaReplySheet/);
    assert.match(dash, /<IdeaReplySheet\s+key=\{replyTo\.id\}/);
    assert.match(dash, /statusFilter/);
    assert.match(dash, /not told|لن يُبلَّغ/);
  });
});
