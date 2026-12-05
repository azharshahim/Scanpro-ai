// V2.25 — sécurité et stockage : CSP, durcissement pdf.js, migration localStorage → IndexedDB,
// clé de règles bancaires corrompue (V2.16 → V2.24), arrondi monétaire. Données 100 % fictives.
import { chromium, devices } from 'playwright';
const APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
let ok = 0, ko = 0;
const check = (n, c, x = '') => { c ? ok++ : ko++; console.log((c ? '✅ ' : '❌ ') + n + (x ? ' — ' + x : '')); };
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 }, serviceWorkers: 'block' });
const p = await ctx.newPage();
const violations = [], errors = [];
p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });

// 1) Données « ancienne version » déposées AVANT le premier chargement de l'app (migration).
await p.goto(APP.replace('index.html', 'assets/icon.svg')); // même origine, page neutre
await p.evaluate(() => {
  localStorage.setItem('scanproAi.planComptable.v1', JSON.stringify([{ num: '999999', label: 'Compte migré', cat: 'Charge', active: true }]));
  localStorage.setItem('scanproAi.tauxTva.v1', JSON.stringify([15, 0]));
  localStorage.setItem('[REDACTED:CREDENTIAL]', JSON.stringify([{ pattern: 'ancienne|regle', account: '606300', conf: 90, why: 'règle d’avant la V2.25' }]));
});
await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(2000);

const s = await p.evaluate(async () => {
  const P = window.ScanPro.Precompta; await P.flush();
  const rec = await window.ScanPro.Store.get('kv', 'pc:' + P.KEYS.chart);
  return {
    chart: P.chart().some(a => a.num === '999999'), vat: P.vatRates().join(','), rules: P.bankRules().some(r => r.pattern === 'ancienne|regle'),
    idb: !!(rec && rec.v), lsChart: localStorage.getItem(P.KEYS.chart), lsLegacy: localStorage.getItem(P.BANK_RULES_KEY_LEGACY),
    key: P.BANK_RULES_KEY, ready: P._ready, version: window.ScanPro.version
  };
});
check('M1 : plan comptable de l’ancienne version migré', s.chart, JSON.stringify(s.chart));
check('M2 : taux de TVA migrés', s.vat === '15,0', s.vat);
check('M3 : règles bancaires récupérées depuis l’ancienne clé corrompue', s.rules);
check('M4 : données désormais en IndexedDB et ancienne copie localStorage supprimée', s.idb && s.lsChart === null && s.lsLegacy === null, JSON.stringify({ idb: s.idb, ls: s.lsChart, legacy: s.lsLegacy }));
check('M5 : la clé des règles bancaires n’est plus un texte de masquage', /^scanproAi\./.test(s.key) && !/REDACTED/.test(s.key), s.key);
check('M6 : version unique injectée à la construction', /^\d+\.\d+\.\d+$/.test(s.version), s.version);

// 2) Persistance après rechargement + remise à zéro
await p.evaluate(() => { const P = window.ScanPro.Precompta; P.saveVatRates([15, 5, 0]); });
await p.evaluate(() => window.ScanPro.Precompta.flush());
await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500);
check('P1 : un réglage enregistré survit au rechargement', (await p.evaluate(() => window.ScanPro.Precompta.vatRates().join(','))) === '15,5,0');
await p.evaluate(async () => { const P = window.ScanPro.Precompta; P._reset(); await P.flush(); });
await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500);
check('P2 : la remise à zéro est persistée (retour aux valeurs par défaut)', (await p.evaluate(() => window.ScanPro.Precompta.vatRates().join(','))) === '20,10,5.5,2.1,0');
const big = await p.evaluate(async () => { // bien au-delà de ce que localStorage (~5 Mo) accepterait
  const P = window.ScanPro.Precompta; const m = {}; for (let i = 0; i < 40000; i++) m['cle|' + i] = '606300|' + 'x'.repeat(100);
  P._save(P.LEARNED_KEY, m); await P.flush(); return Object.keys(P.learned()).length;
});
check('P3 : ≈ 5 Mo de règles apprises enregistrés sans échec (hors limite localStorage)', big === 40000 && !errors.some(e => /enregistrement/i.test(e)), String(big));
await p.evaluate(async () => { const P = window.ScanPro.Precompta; P._remove(P.LEARNED_KEY); await P.flush(); });

// 3) CSP
const meta = await p.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '');
check('C1 : politique CSP présente', /default-src 'self'/.test(meta) && /object-src 'none'/.test(meta) && !/'unsafe-eval'/.test(meta), meta.slice(0, 80));
check('C2 : aucun script inline non autorisé (pas d’unsafe-inline pour les scripts)', !/script-src[^;]*'unsafe-inline'/.test(meta));
const injected = await p.evaluate(() => new Promise(res => {
  window.__pwned = false; const sc = document.createElement('script'); sc.textContent = 'window.__pwned = true'; document.head.appendChild(sc); setTimeout(() => res(window.__pwned), 300);
}));
check('C3 : un script injecté est bloqué par la CSP', injected === false);
check('C4 : aucune violation CSP pendant le chargement de l’application', (await p.evaluate(() => window.__csp)).length === 1 /* uniquement le script injecté ci-dessus */, JSON.stringify(await p.evaluate(() => window.__csp)));

// 4) pdf.js durci
const hard = await p.evaluate(() => typeof PDF_SAFE_OPTS !== 'undefined' && PDF_SAFE_OPTS.isEvalSupported === false && PDF_SAFE_OPTS.enableXfa === false);
check('H1 : pdf.js sans évaluation dynamique (isEvalSupported=false, XFA désactivé)', hard);

// 5) Arrondi monétaire
const r2 = await p.evaluate(() => { const A = window.ScanPro.Acc; return [A.r2(1.005), A.r2(2.675), A.r2(-1.005), A.r2(0.1 + 0.2), A.r2(1234.5678), A.r2(-0.001), A.r2(NaN)]; });
check('R1 : Acc.r2 arrondit correctement les demi-centimes (1,005 → 1,01 ; 2,675 → 2,68 ; -1,005 → -1,01)', r2[0] === 1.01 && r2[1] === 2.68 && r2[2] === -1.01 && r2[3] === 0.3 && r2[4] === 1234.57 && r2[5] === 0 && Number.isNaN(r2[6]), JSON.stringify(r2));

const realErrors = errors.filter(e => !/Refused to execute inline script/.test(e)); // seule l'injection volontaire du test C3 est attendue
check('Z : aucune erreur console (hors injection volontaire du test C3)', realErrors.length === 0, realErrors.join(';').slice(0, 200));
console.log(`\n===== V2.25 SÉCURITÉ ET STOCKAGE : ${ok} OK / ${ko} échec(s) =====`);
await b.close(); process.exit(ko ? 1 : 0);
