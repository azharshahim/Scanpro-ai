// V2.28 — pdf.js 4.x (module ES) et jsPDF 4.x : chargement local, repli CDN avec SRI, génération PDF
import { chromium } from 'playwright';
import fs from 'fs';
const URL_APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
const ok = [], ko = [];
const check = (l, c, e = '') => { (c ? ok : ko).push(l); console.log((c ? '✅' : '❌') + ' ' + l + (e ? ' — ' + e : '')); };
const fixture = 'tests/fixtures/releve-mcb-fictif.pdf';

async function session(setup) {
  const b = await chromium.launch(); const ctx = await b.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  if (setup) await setup(p);
  await p.goto(URL_APP); await p.waitForTimeout(1200);
  return { b, p, errs };
}
const render = p => p.evaluate(async () => {
  const buf = await (await fetch('tests/fixtures/releve-mcb-fictif.pdf')).arrayBuffer();
  const pages = await window.ScanPro.PDF.renderPages(new File([buf], 'x.pdf', { type: 'application/pdf' }), { maxPx: 800 });
  return { n: pages.length, ver: typeof pdfjsLib !== 'undefined' ? pdfjsLib.version : null };
}).catch(e => ({ err: String(e).slice(0, 200) }));

// 1) local
{ const { b, p, errs } = await session();
  const r = await render(p);
  check('L1 : pdf.js 4.10.38 chargé en module ES, 2 pages rendues', r.ver === '4.10.38' && r.n === 2, JSON.stringify(r));
  const pdf = await p.evaluate(() => { const { jsPDF } = window.jspdf; const d = new jsPDF(); d.text('Bonjour Maurice', 10, 10); return { v: jsPDF.version || null, len: d.output('arraybuffer').byteLength }; }).catch(e => ({ err: String(e) }));
  check('L2 : jsPDF 4.x génère un PDF', pdf.len > 500 && /^4\./.test(pdf.v || '4.'), JSON.stringify(pdf));
  check('L3 : aucune erreur console', errs.length === 0, errs.join('|')); await b.close(); }

// 2) repli CDN : fichiers locaux de pdf.js bloqués, CDN simulé depuis vendor/ (CORS ouvert)
const cdnFiles = (tamper) => async (p) => {
  await p.route(/\/vendor\/pdf(\.worker)?\.min\.mjs$/, r => r.abort());
  await p.route(/cdn\.jsdelivr\.net\/gh\/azharshahim\/Scanpro-ai@[^/]+\/vendor\/(.+)$/, async r => {
    const f = r.request().url().split('/vendor/')[1]; const path = 'vendor/' + f;
    if (!fs.existsSync(path)) return r.fulfill({ status: 404 });
    let body = fs.readFileSync(path); if (tamper && f === 'pdf.min.mjs') body = Buffer.concat([body, Buffer.from('\n//x')]);
    r.fulfill({ status: 200, body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
};
{ const { b, p } = await session(cdnFiles(false));
  const r = await render(p);
  check('C1 : repli CDN (SRI valide) : pdf.js + worker Blob, pages rendues', r.ver === '4.10.38' && r.n === 2, JSON.stringify(r)); await b.close(); }
{ const { b, p } = await session(cdnFiles(true));
  const r = await render(p);
  check('C2 : fichier CDN altéré refusé par SRI (pdf.js indisponible)', !!r.err && /indisponible/.test(r.err), JSON.stringify(r)); await b.close(); }

console.log(`\n===== V2.28 LIBS : ${ok.length} OK / ${ko.length} échec(s) =====`); process.exit(ko.length ? 1 : 0);
