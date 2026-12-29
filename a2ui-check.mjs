import { chromium } from '@playwright/test';
import { gzipSync } from 'node:zlib';
const b = await chromium.launch(); const page = await b.newPage(); page.setDefaultTimeout(1500);
let raw = 0, gz = 0; const errs = [];
page.on('response', async (r) => { if (r.url().includes('.js')) { const t = await r.body().catch(() => Buffer.alloc(0)); raw += t.length; gz += gzipSync(t).length; } });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ' ' + m.text().slice(0, 300)); });
page.on('dialog', (d) => { errs.push('XSS DIALOG'); d.dismiss(); });
for (let i = 0; i < 20; i++) { try { await page.goto('http://localhost:3947/prototype-a2ui', { waitUntil: 'networkidle' }); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
console.log('proto JS', { raw, gz }); { raw = 0; gz = 0; const q = await (await b.newContext()).newPage(); let r2 = 0, g2 = 0; q.on('response', async (r) => { if (r.url().includes('.js')) { const t = await r.body().catch(() => Buffer.alloc(0)); r2 += t.length; g2 += gzipSync(t).length; } }); await q.goto('http://localhost:3947/prototype-empty', { waitUntil: 'networkidle' }); console.log('empty page JS', { raw: r2, gz: g2 }); await q.close(); }
for (const c of ['choice', 'report', 'inventedFigure', 'unknownComponent', 'markup', 'missingChild', 'tooFewOptions']) {
  errs.length = 0; await page.getByRole('button', { name: c, exact: true }).click(); await page.waitForTimeout(400);
  if (c === 'choice' && await page.getByRole('radio', { name: '현금' }).count()) { await page.getByRole('radio', { name: '현금' }).focus(); await page.keyboard.press('Space'); await page.getByRole('button', { name: 'Choose' }).click(); await page.waitForTimeout(200); }
  console.log(`\n## ${c}\n` + await page.getByRole('region', { name: 'surface' }).ariaSnapshot().catch((e) => 'NO SURFACE ' + e.message.slice(0, 80)));
  console.log('log:', (await page.getByLabel('log').textContent().catch(() => 'GONE'))?.slice(0, 700)); if (errs.length) console.log('page:', [...new Set(errs)].join('\n'));
}
await b.close();
