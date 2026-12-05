// V2.26 — OCR hybride : pack PaddleOCR optionnel (worker), escalade sur pages à faible confiance, réglages.
// Documents 100 % fictifs (tests/fixtures). Exécute le vrai moteur Tesseract et le vrai worker PaddleOCR sous CSP.
import { chromium, devices } from 'playwright';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
let ok = 0, ko = 0; const check = (n, c, x = '') => { c ? ok++ : ko++; console.log((c ? '✅ ' : '❌ ') + n + (x ? ' — ' + x : '')); };
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 400, height: 900 }, serviceWorkers: 'block' });
const p = await ctx.newPage(); const errors = [];
p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
if (await p.locator('.sheet .btn.primary').count()) { await p.locator('.sheet .btn.primary').first().click(); await p.waitForTimeout(400); }

// 1) Logique pure : regroupement en lignes, colonnes, mots, espaces
const u = await p.evaluate(() => {
  const P = window.ScanPro.PaddlePack;
  const poly = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const r = P.toResult([
    { t: 'Total TTC', s: 0.99, poly: poly(100, 200, 280, 240) }, { t: '2 157,00 €', s: 0.5, poly: poly(900, 202, 1100, 242) },
    { t: 'FACTURE n° 2026-0457', s: 0.98, poly: poly(100, 100, 560, 140) }], 1200, 1000);
  return { text: r.text, lines: r.lines, conf: r.confidence, unc: r.uncertain.map(w => w.text), wb: r.wordBoxes[0], engine: r.engine,
    fix: [P.fixSpacing('Rs12,500.00 Rs 3,675.00'), P.fixSpacing('Sub-total: Rs 24,500.00VAT 15%: Rs3,675.00Total'), P.fixSpacing('Réf 1,5kg 12,34')] };
});
check('L1 : deux boîtes de la même rangée fusionnées en une ligne, ordre haut→bas', u.lines === 2 && /^FACTURE n° 2026-0457$/.test(u.text.split('\n')[0]) && /^Total TTC {2,}2 157,00 €$/.test(u.text.split('\n')[1]), JSON.stringify(u.text));
check('L2 : colonnes écartées gardent plusieurs espaces (comme Tesseract)', / {2,}/.test(u.text.split('\n')[1]));
check('L3 : confiance pondérée par les caractères et mots incertains (< 60 %)', u.conf > 60 && u.conf < 99 && u.unc.includes('2') && u.engine === 'paddleocr', JSON.stringify({ conf: u.conf, unc: u.unc }));
check('L4 : positions de mots normalisées (0–1)', u.wb && u.wb.x > 0 && u.wb.x < 1 && u.wb.y > 0 && u.wb.w > 0 && u.wb.w < 1, JSON.stringify(u.wb));
check('L5 : espaces corrigés autour des devises et montants, sans toucher « 1,5kg »', u.fix[0] === 'Rs 12,500.00 Rs 3,675.00' && u.fix[1] === 'Sub-total: Rs 24,500.00 VAT 15%: Rs 3,675.00 Total' && u.fix[2] === 'Réf 1,5kg 12,34', JSON.stringify(u.fix));

// 2) Réglages : pack absent
check('S1 : pack non installé au départ', (await p.evaluate(() => window.ScanPro.PaddlePack.installed())) === false);
await p.evaluate(() => go('settings')); await p.waitForTimeout(800);
const row = await p.locator('[data-act="set-ocr-engine"]').innerText();
check('S2 : ligne « OCR renforcé » dans les paramètres, désactivée par défaut', /OCR renforcé/.test(row) && /Tesseract seul/.test(row), row.replace(/\n/g, ' '));
await p.locator('[data-act="set-ocr-engine"]').click(); await p.waitForTimeout(600);
const sheet = await p.locator('.sheet').innerText();
check('S3 : la feuille annonce la taille, les limites et propose l’installation', /Pack à installer/.test(sheet) && /Mo/.test(sheet) && /manuscrit/.test(sheet) && (await p.locator('[data-act="ocr-pack-install"]').count()) === 1);
check('S4 : Hybride et Renforcé seul sont désactivés tant que le pack est absent', (await p.locator('[data-engine="hybrid"][disabled]').count()) === 1 && (await p.locator('[data-engine="paddle"][disabled]').count()) === 1);
await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('#modalRoot').innerHTML = ''; });

// 3) Hybride sans pack : repli Tesseract
const dataUrl = (f) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(FIX, f)).toString('base64');
const clean = dataUrl('facture-fictive-nette.jpg'), low = dataUrl('facture-fictive-degradee.jpg');
await p.evaluate(() => window.ScanPro.Settings.set('ocrEngine', 'hybrid'));
const noPack = await p.evaluate(async (d) => { const r = await runOcr([d]); return { engine: r[0].engine, conf: r[0].confidence }; }, clean);
check('H0 : mode hybride sans pack installé → Tesseract, sans erreur', noPack.engine === 'tesseract' && noPack.conf > 70, JSON.stringify(noPack));

// 4) Installation réelle du pack (vérification SHA-256) puis suppression
const t0 = Date.now(); let lastPct = 0;
await p.exposeFunction('__prog', (f) => { lastPct = Math.max(lastPct, f); });
const inst = await p.evaluate(async () => { try { await window.ScanPro.PaddlePack.install((f) => window.__prog(f)); return 'ok'; } catch (e) { return 'ERR ' + e.message; } });
check('I1 : installation du pack (téléchargement + SHA-256 + cache dédié)', inst === 'ok', inst + ' ' + Math.round((Date.now() - t0) / 1000) + ' s');
check('I2 : progression jusqu’à 100 % et pack détecté comme installé', lastPct >= 0.99 && (await p.evaluate(() => window.ScanPro.PaddlePack.installed())) === true, String(lastPct));

// 5) Hybride avec pack : page nette → Tesseract seul ; page dégradée → relecture PaddleOCR
const clean2 = await p.evaluate(async (d) => { const t = Date.now(); const r = await runOcr([d]); return { engine: r[0].engine, conf: r[0].confidence, ms: Date.now() - t, text: r[0].text }; }, clean);
check('H1 : page nette (confiance ≥ seuil) → reste sur Tesseract, pas de relecture', clean2.engine === 'tesseract' && clean2.conf >= 70, JSON.stringify({ e: clean2.engine, c: clean2.conf, ms: clean2.ms }));
const low2 = await p.evaluate(async (d) => { const t = Date.now(); const r = await runOcr([d]); return { engine: r[0].engine, conf: r[0].confidence, tess: r[0].tessConfidence, ms: Date.now() - t, text: r[0].text, wb: r[0].wordBoxes.length }; }, low);
check('H2 : page dégradée (Tesseract < 70 %) → relue par PaddleOCR', low2.engine === 'paddleocr' && low2.tess < 70, JSON.stringify({ e: low2.engine, tess: low2.tess, pad: low2.conf, ms: low2.ms }));
const hits = [/Dupont/i, /Saint-Ouen/i, /FACTURE/i, /\d\s?\d{3},\d{2}/].filter(r => r.test(low2.text)).length;
check('H3 : le texte renforcé d’une page dégradée reste exploitable (≥ 3 repères sur 4 : raison sociale, ville, titre, un montant)', hits >= 3, hits + '/4 — ' + low2.text.split('\n').slice(0, 2).join(' | ').slice(0, 140));
check('H4 : positions de mots fournies pour la traçabilité comptable', low2.wb > 20, String(low2.wb));
await p.evaluate(() => window.ScanPro.Settings.set('ocrEngine', 'paddle'));
const only = await p.evaluate(async (d) => { const r = await runOcr([d]); return { engine: r[0].engine, n: r[0].text.length }; }, clean);
check('H5 : mode « renforcé seul » → PaddleOCR même sur une page nette', only.engine === 'paddleocr' && only.n > 100, JSON.stringify(only));
await p.evaluate(() => { window.ScanPro.Settings.set('ocrEngine', 'hybrid'); window.ScanPro.OcrHybrid.forceNext = 'paddle'; });
const forced = await p.evaluate(async (d) => { const r = await runOcr([d]); const next = window.ScanPro.OcrHybrid.mode(); return { engine: r[0].engine, next }; }, clean);
check('H6 : « relire avec le moteur renforcé » ponctuel, puis retour au réglage hybride', forced.engine === 'paddleocr' && forced.next === 'hybrid', JSON.stringify(forced));

// 6) Hors CSP / erreurs
const viol = await p.evaluate(() => window.__csp);
check('C1 : aucune violation CSP (worker, WASM et modèles chargés sous la politique)', viol.length === 0, JSON.stringify(viol));
check('E1 : aucune erreur console', errors.length === 0, errors.join(';').slice(0, 300));

// 7) Suppression
await p.evaluate(async () => { await window.ScanPro.PaddlePack.remove(); });
check('I3 : suppression du pack', (await p.evaluate(() => window.ScanPro.PaddlePack.installed())) === false);
console.log(`\n===== V2.26 OCR HYBRIDE : ${ok} OK / ${ko} échec(s) =====`);
await b.close(); process.exit(ko ? 1 : 0);
