// The web build's Content-Security-Policy (public/_headers) lists every place the app may
// run script from. A script it is not listed for is BLOCKED in the browser, silently: the
// feature simply never appears (Google sign-in with no button, analytics with no data).
// These tests keep the policy and the code that loads scripts in step, so adding a
// third-party script fails here, in CI, instead of in production.
//
// What they cannot do is run a browser. The end-to-end journey (e2e/, served with this
// same file by e2e/serve.mjs) fails on any real violation; these are the cheap half that
// reads the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { contentsquareScriptUrl } from '../contentsquare.ts';

const ROOT = join(import.meta.dirname, '..', '..');

/** The `Content-Security-Policy` value of the `/*` block of public/_headers. */
function policyFromHeaders(): string {
  let inAll = false;
  for (const line of readFileSync(join(ROOT, 'public', '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!/^\s/.test(line)) { inAll = line.trim() === '/*'; continue; }
    if (inAll && line.trim().toLowerCase().startsWith('content-security-policy:')) {
      return line.slice(line.indexOf(':') + 1).trim();
    }
  }
  throw new Error('public/_headers has no Content-Security-Policy under /*');
}

function directives(policy: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const part of policy.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) out.set(name.toLowerCase(), values);
  }
  return out;
}

/** CSP source-expression matching for the host sources this policy uses (no schemes-only, no nonces). */
function allows(sources: string[], rawUrl: string): boolean {
  const url = new URL(rawUrl);
  return sources.some(src => {
    if (!/^https:\/\//.test(src)) return false; // 'self' and keywords are the app's own origin, not a URL here
    const s = new URL(src.replace('*.', 'wildcard.'));
    const host = src.includes('*.')
      ? url.hostname.endsWith('.' + s.hostname.replace(/^wildcard\./, ''))
      : url.hostname === s.hostname;
    if (!host) return false;
    // A source with a path matches that exact path, or a directory when it ends in "/".
    return s.pathname === '/' || (s.pathname.endsWith('/') ? url.pathname.startsWith(s.pathname) : url.pathname === s.pathname);
  });
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    if (name === 'node_modules' || name === '__tests__' || name === 'dist') return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
}
const SOURCE_DIRS = ['app', 'components', 'services', 'hooks', 'lib', 'constants'].map(d => join(ROOT, d));
const sources = SOURCE_DIRS.flatMap(d => { try { return walk(d); } catch { return []; } });

const policy = policyFromHeaders();
const d = directives(policy);

test('script-src exists, allows the app itself, and has no escape hatch', () => {
  const src = d.get('script-src');
  assert.ok(src, 'script-src is the control that matters; do not drop it');
  assert.ok(src.includes("'self'"));
  for (const bad of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'", '*', 'data:', 'blob:', 'http:', 'https:']) {
    assert.ok(!src.includes(bad), `script-src must not contain ${bad}`);
  }
  for (const s of src.filter(x => !x.startsWith("'"))) {
    assert.match(s, /^https:\/\/[a-z0-9.*-]+(\/[^\s]*)?$/, `script-src source ${s} should be an https host`);
    assert.ok(!/^https:\/\/\*\.[a-z]+$/.test(s), `${s} is a whole top-level domain`);
  }
});

test('objects, <base> and being framed are shut', () => {
  assert.deepEqual(d.get('object-src'), ["'none'"]);
  assert.deepEqual(d.get('base-uri'), ["'self'"]);
  assert.deepEqual(d.get('frame-ancestors'), ["'none'"]);
});

test('every script the app adds at run time is allowed by the policy', () => {
  const loaders = sources.filter(f => /createElement\(\s*['"]script['"]\s*\)/.test(readFileSync(f, 'utf8')));
  const names = loaders.map(f => relative(ROOT, f).split('\\').join('/')).sort();
  // A new entry here means a new third-party script: add its host to script-src in
  // public/_headers, give it a case below, THEN add the file to this list.
  assert.deepEqual(names, ['components/ui/GoogleSignInButton.tsx', 'services/contentsquare.ts']);

  const script = d.get('script-src')!;
  assert.ok(allows(script, 'https://accounts.google.com/gsi/client?hl=ar'), 'Google Sign-In');
  assert.ok(allows(script, contentsquareScriptUrl('ab12cd34ef56a')), 'Contentsquare tag');
  // The tag loads more from its own hosts once it runs.
  assert.ok(allows(script, 'https://c.contentsquare.net/x.js'));
  // And the matcher itself is not a rubber stamp.
  assert.ok(!allows(script, 'https://accounts.google.com/other.js'), 'only the gsi client path, not all of accounts.google.com');
  assert.ok(!allows(script, 'https://accounts.google.com.evil.example/gsi/client'));
  assert.ok(!allows(script, 'https://evil.example/x.js'));
});

test('the Google loader and the policy name the same script', () => {
  const src = readFileSync(join(ROOT, 'components', 'ui', 'GoogleSignInButton.tsx'), 'utf8');
  assert.match(src, /script\.src = `https:\/\/accounts\.google\.com\/gsi\/client\?hl=\$\{locale\}`/);
});

test('no generated HTML carries a script', () => {
  // Exports, print views and the PDF capture write HTML into an iframe or a popup. A document
  // created that way (about:blank, srcdoc, blob:) INHERITS this page's policy, so an inline
  // <script> in it would be blocked. None exists; this keeps it that way.
  const withScript = sources.filter(f => /<script[\s>]/i.test(readFileSync(f, 'utf8'))).map(f => relative(ROOT, f));
  assert.deepEqual(withScript, [], 'a template writes <script>; it would be blocked by script-src');
});

test('no code starts a script from a string', () => {
  const offenders = sources.filter(f => /(^|[^\w.])(eval\(|new Function\()/.test(readFileSync(f, 'utf8'))).map(f => relative(ROOT, f));
  assert.deepEqual(offenders, [], "'unsafe-eval' is not allowed, so eval()/new Function() would throw in the browser");
});
