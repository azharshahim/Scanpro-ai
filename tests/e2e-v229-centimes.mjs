// V2.29 — montants en centimes entiers : plus aucun écart de virgule flottante dans les sommes ni les contrôles
import { chromium } from 'playwright';
const URL_APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
const ok = [], ko = [];
const check = (l, c, e = '') => { (c ? ok : ko).push(l); console.log((c ? '✅' : '❌') + ' ' + l + (e ? ' — ' + e : '')); };
const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(URL_APP); await p.waitForTimeout(1200);
const r = await p.evaluate(() => { const A = window.ScanPro.Acc; const o = {};
  o.s1 = A.sum([0.1, 0.2]); o.naive = 0.1 + 0.2;
  o.s2 = A.sum(Array(10).fill(0.1)); o.s3 = A.sum([1234.56, -1234.56]);
  o.c = [A.cents(19.99), A.cents(-19.99), A.cents(0.285), A.cents('12.50'), A.cents(null), A.cents(NaN)];
  o.r2 = [A.r2(1.005), A.r2(-2.675), A.r2(0), A.r2(-0.001)];
  o.near = [A.near(0.3, 0.1 + 0.2, 0), A.near(100.05, 100, 0.05), A.near(100.06, 100, 0.05), A.near(1005, 1000, 0.05, 0.005), A.near(null, 1)];
  // contrôle réel : 1000 opérations de 0,10 € ne doivent produire ni écart ni rupture de solde
  const tx = Array.from({ length: 1000 }, (_, i) => ({ date: '01/01/2026', label: 'x', debit: 0.1, credit: null, balance: Math.round((10000 - 0.1 * (i + 1)) * 100) / 100, status: 'reconnu' }));
  o.sumD = A.sum(tx, x => x.debit || 0);
  // facture : lignes 0,1 + 0,2 = HT 0,3 ; TVA 15 % = 0,05 (arrondie) ; TTC 0,35
  const f = A.extractInvoice('FACTURE\nFournisseur Test SARL\nN° facture : F-1\nDate : 05/12/2026\nArticle A 1 0,10 0,10\nArticle B 1 0,20 0,20\nTotal HT 0,30\nTVA 20 % 0,06\nTotal TTC 0,36\n');
  o.ctl = (f.controls || []).filter(c => /HT \+ TVA/.test(c.label)).map(c => c.status);
  return o; });
check('K1 : 0,1 + 0,2 = 0,3 exactement (la somme flottante donne ' + r.naive + ')', r.s1 === 0.3 && r.naive !== 0.3, String(r.s1));
check('K2 : dix fois 0,10 = 1 ; x + (−x) = 0', r.s2 === 1 && r.s3 === 0);
check('K3 : conversion en centimes entiers (signe, texte, null)', JSON.stringify(r.c) === '[1999,-1999,29,1250,null,null]', JSON.stringify(r.c));
check('K4 : r2 arrondit à 2 décimales, jamais de −0', JSON.stringify(r.r2) === '[1.01,-2.68,0,0]' && !Object.is(r.r2[3], -0), JSON.stringify(r.r2));
check('K5 : comparaison tolérante en centimes (fixe et relative)', JSON.stringify(r.near) === '[true,true,false,true,false]', JSON.stringify(r.near));
check('K6 : 1000 opérations de 0,10 = 100 exactement', r.sumD === 100, String(r.sumD));
check('K7 : contrôle HT + TVA = TTC conforme sur des montants à virgule piégeuse', r.ctl.length === 1 && r.ctl[0] === 'conforme', JSON.stringify(r.ctl));
check('K8 : aucune erreur JS', errs.length === 0, errs.join('|')); await b.close();
console.log(`\n===== V2.29 CENTIMES : ${ok.length} OK / ${ko.length} échec(s) =====`); process.exit(ko.length ? 1 : 0);
