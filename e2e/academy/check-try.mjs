// node academy/check-try.mjs  (from e2e/, with `node serve.mjs` running on :8098)
// A signed-in, set-up teacher who opens /register?next=/ai-tools/quiz ends on the quiz,
// and a next outside the allowlist ends on Today. The destination is honoured once:
// the stored value is gone afterwards, and opening the app again stays on Today.
import { chromium } from '@playwright/test';
import { installDemoApi, seedDemoSession, launchChromium } from '../fixtures/demoApi.mjs';

const BASE = process.env.BASE ?? 'http://localhost:8098';
const PENDING_KEY = '@iqra_pending_dest_v1';
const browser = await launchChromium(chromium);
let failed = 0;
const report = (ok, line) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`);
};

for (const [next, want] of [['/ai-tools/quiz', '/ai-tools/quiz'], ['https://evil.example', '/']]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-JO' });
  await seedDemoSession(ctx, 'ar');
  await installDemoApi(ctx);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/register?next=${encodeURIComponent(next)}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const got = new URL(page.url()).pathname;
  report(got === want, `next=${next} → ${got} (want ${want})`);

  // Honoured once: nothing left in storage, and a fresh open of the app stays on Today.
  const left = await page.evaluate(k => localStorage.getItem(k), PENDING_KEY);
  report(left === null, `next=${next}: stored destination cleared (${left === null ? 'null' : left})`);
  if (want !== '/') {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
    const again = new URL(page.url()).pathname;
    report(again === '/', `next=${next}: reopening the app stays on Today (${again})`);
  }
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
