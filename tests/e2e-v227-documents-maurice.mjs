// V2.27 — documents réels de format mauricien / grossiste / caisse (reproduits en versions 100 % FICTIVES).
import { chromium, devices } from 'playwright'; import path from 'path'; import { fileURLToPath } from 'url';
const APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
let ok = 0, ko = 0; const check = (n, c, x = '') => { c ? ok++ : ko++; console.log((c ? '✅ ' : '❌ ') + n + (x ? ' — ' + x : '')); };
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices['Pixel 7'], viewport: { width: 400, height: 900 }, serviceWorkers: 'block', bypassCSP: true });
const p = await ctx.newPage();
await p.goto(APP, { waitUntil: 'load' }); await p.waitForTimeout(1500);
if (await p.locator('.sheet .btn.primary').count()) { await p.locator('.sheet .btn.primary').first().click(); await p.waitForTimeout(400); }

// 1) Montants : séparateurs français et anglo-mauriciens
const am = await p.evaluate(() => { const A = window.ScanPro.Acc; return ['1.234,56', '1,234.56', '107,859.10', '1 234,56', '12,5', '1,234,567.89', 'Rs 3,675.00', '(15,000.00)', '0.39'].map(s => A.parseAmount(s)); });
check('M1 : « 1,234.56 » = 1234.56 et « 1.234,56 » = 1234.56 (dernier séparateur = décimal)', am[0] === 1234.56 && am[1] === 1234.56 && am[2] === 107859.1 && am[5] === 1234567.89, JSON.stringify(am));
check('M2 : formats habituels inchangés (« 1 234,56 », « 12,5 », « Rs 3,675.00 », parenthèses)', am[3] === 1234.56 && am[4] === 12.5 && am[6] === 3675 && am[7] === -15000 && am[8] === 0.39, JSON.stringify(am));

const analyse = async (file) => {
  await p.evaluate(() => go('home')); await p.waitForTimeout(500);
  const fc = p.waitForEvent('filechooser', { timeout: 15000 }); await p.locator('[data-act="import-pdf"]').first().click(); (await fc).setFiles(path.join(FIX, file));
  await p.waitForSelector('[data-act="doc-ocr"]', { timeout: 30000 }); await p.waitForTimeout(1200);
  await p.locator('[data-act="doc-ocr"]').first().click();
  const stem = file.replace(/\.pdf$/, '');
  await p.waitForFunction(n => { const d = window.ScanPro.App.docs.find(x => x.name.includes(n)); return d && d.text && d.text.length > 40; }, stem, { timeout: 90000 });
  return p.evaluate(async (n) => { const A = window.ScanPro.App; const d = A.docs.find(x => x.name.includes(n)); A.accDocId = d.id; await window.ScanPro.Actions['acc-analyze']({ dataset: {} });
    const dd = A.docs.find(x => x.id === d.id); const a = dd.acc.data; const f = Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, v && v.value]));
    return { type: a.docType, f, tx: a.transactions || [], controls: (a.controls || []).map(c => c.label + ' : ' + c.status), vat: a.vat || [], lines: a.lines || [], supplierStatus: a.fields.supplier && a.fields.supplier.status }; }, stem);
};

// 2) Relevé MCB fictif (2 pages)
const r = await analyse('releve-mcb-fictif.pdf');
check('R1 : reconnu comme relevé bancaire', r.type === 'releve_bancaire');
check('R2 : IBAN mauricien (clé mod 97 valide) et devise MUR', r.f.iban === 'MU87EXMP0101000012345678900MUR' && r.f.currency === 'MUR', r.f.iban + ' ' + r.f.currency);
check('R3 : titulaire, n° de compte, BIC reconnus', /AMINA EXEMPLE$/.test(r.f.holder) && r.f.accountNumber === '000123456789' && r.f.bic === 'EXMPMUMU', JSON.stringify([r.f.holder, r.f.accountNumber, r.f.bic]));
check('R4 : soldes d’ouverture 20000 et de clôture 44584.84 lus (« Opening/Closing Balance »)', r.f.openingBalance === '20000' && r.f.closingBalance === '44584.84', r.f.openingBalance + ' / ' + r.f.closingBalance);
check('R5 : 6 opérations sur 2 pages, débits/crédits correctement orientés', r.tx.length === 6 && r.tx[0].debit === 450.9 && r.tx[2].credit === 30000 && r.tx[5].credit === 1375.34 && r.tx[4].page === 1, JSON.stringify(r.tx.map(t => [t.date, t.debit, t.credit])));
check('R6 : libellé multi-ligne rattaché (contrepartie) et référence conservée', /SUPERMARCHE EXEMPLE/.test(r.tx[0].label) && /FT25184AAAAA/.test(r.tx[0].label + (r.tx[0].reference || '')), r.tx[0].label);
check('R7 : le pied de page (avis légal) n’entre dans aucune opération', r.tx.every(t => !/phishing|auditors|agreeable|Port Louis/i.test(t.label)), r.tx[5].label);
check('R8 : ouverture + crédits − débits = clôture, soldes ligne à ligne cohérents', r.controls.some(c => /ouverture.*clôture : conforme/.test(c)) && r.controls.some(c => /ligne à ligne : conforme/.test(c)) && !r.controls.some(c => /ecart|impossible/.test(c)), r.controls.join(' | '));

// 3) Ticket de caisse fictif
const k = await analyse('ticket-caisse-fictif.pdf');
check('T1 : reconnu comme ticket de caisse', k.type === 'ticket_caisse', k.type);
check('T2 : émetteur (suggestion à vérifier), date en toutes lettres → 02/12/2026', /SUPERMARCHE EXEMPLE/.test(k.f.supplier) && k.supplierStatus === 'a-verifier' && k.f.issueDate === '02/12/2026', k.f.supplier + ' ' + k.f.issueDate);
check('T3 : HT 9.65 + TVA 1.59 (5,5 % et 20 %) = TTC 11.24', k.f.totalHT === '9.65' && k.f.vatAmount === '1.59' && k.f.totalTTC === '11.24', JSON.stringify([k.f.totalHT, k.f.vatAmount, k.f.totalTTC]));
check('T4 : 4 articles avec taux par code ; somme des articles = total', k.lines.length === 4 && k.lines[0].vatRate === 5.5 && k.lines[1].vatRate === 20 && k.controls.some(c => /articles = total TTC : conforme/.test(c)), JSON.stringify(k.lines.map(l => [l.description, l.amount, l.vatRate])));
check('T5 : règlements (bons d’achat + carte) = total ; aucun écart', k.controls.some(c => /règlements = total TTC : conforme/.test(c)) && !k.controls.some(c => /ecart/.test(c)), k.controls.join(' | '));

// 4) Facture de grossiste fictive
const v = await analyse('facture-grossiste-fictive.pdf');
check('F1 : émetteur suggéré depuis la géométrie (à vérifier), SIREN/SIRET reconnus', /GROSSISTE EXEMPLE/.test(v.f.supplier) && v.supplierStatus === 'a-verifier' && v.f.siret === '12345678900012', v.f.supplier + ' ' + v.f.siret);
check('F2 : n° « Nº FACTURE » et « Date facture » reconnus', v.f.invoiceNumber === '0/0(001)0001/000001' && v.f.issueDate === '11-07-2026', v.f.invoiceNumber + ' ' + v.f.issueDate);
check('F3 : HT 69.64 + TVA 10.13 (5,5 % et 20 %) = TTC 79.77', v.f.totalHT === '69.64' && v.f.vatAmount === '10.13' && v.f.totalTTC === '79.77', JSON.stringify([v.f.totalHT, v.f.vatAmount, v.f.totalTTC]));
check('F4 : contrôles conformes (HT + TVA = TTC, ventilation par taux)', v.controls.some(c => /HT \+ TVA = TTC : conforme/.test(c)) && v.controls.some(c => /Ventilation TVA par taux : conforme/.test(c)), v.controls.join(' | '));

// 5) Facture mauricienne en anglais (VAT 15 %, montants « 1,650.00 », BRN)
const m = await analyse('facture-maurice-fictive.pdf');
check('U1 : facture anglaise reconnue : émetteur, BRN, n°, dates', /ISLAND TRADING LTD/.test(m.f.supplier) && m.f.siren === 'C07123456' && m.f.invoiceNumber === 'INV-2026-0042' && m.f.issueDate === '05/12/2026' && m.f.dueDate === '04/01/2027', JSON.stringify([m.f.supplier, m.f.siren, m.f.invoiceNumber, m.f.issueDate, m.f.dueDate]));
check('U2 : Sub-total 11000 + VAT 15 % 1650 = Total 12650, devise MUR', m.f.totalHT === '11000' && m.f.vatAmount === '1650' && m.f.totalTTC === '12650' && m.f.currency === 'MUR', JSON.stringify([m.f.totalHT, m.f.vatAmount, m.f.totalTTC, m.f.currency]));
check('U3 : contrôles HT + VAT = TTC conforme, taux 15 % ventilé', m.controls.some(c => /HT \+ TVA = TTC : conforme/.test(c)) && m.vat.length === 1 && m.vat[0].rate === 15, m.controls.join(' | '));

// 6) Profil pays : France par défaut ; Maurice = codes libres sans PCG, VAT 15 %
const prof = await p.evaluate(async () => { const S = window.ScanPro, P = S.Precompta; const out = {};
  out.frRates = P.vatRates(); out.frChart = P.DEFAULT_CHART.some(a => a.num === '607000');
  S.Settings.set('country', 'MU');
  out.muRates = P.vatRates(); out.muChart = P.DEFAULT_CHART.map(a => a.num); out.muRules = P.rules(); out.muBank = P.bankRules().length;
  const hit = (txt) => { const r = P.bankRules().find(x => new RegExp(x.pattern, 'i').test(txt) && (!x.sens || x.sens === 'sortie')); return r && r.account; };
  out.ceb = hit('Debit Card Purchase CEB BILL'); out.fees = hit('Bank charges monthly'); out.rent = hit('RENT DECEMBER');
  out.allMuRulesInChart = Object.entries(P.rules()).filter(([k]) => /^(achatCharge|achatTva|fournisseur|venteProduit|venteTva|client|banque|caisse)$/.test(k)).every(([, n]) => P.DEFAULT_CHART.some(a => a.num === n));
  S.Settings.set('country', 'FR'); out.backFr = P.vatRates(); return out; });
check('P1 : France par défaut = PCG et TVA 20/10/5,5/2,1/0', prof.frChart && JSON.stringify(prof.frRates) === '[20,10,5.5,2.1,0]', JSON.stringify(prof.frRates));
check('P2 : Maurice = VAT 15 % et 0 %, aucun compte PCG à 6 chiffres', JSON.stringify(prof.muRates) === '[15,0]' && prof.muChart.every(n => /^\d{4}$/.test(n)) && !prof.muChart.includes('607000'), JSON.stringify(prof.muChart.slice(0, 6)));
check('P3 : les règles par défaut de Maurice pointent des comptes qui existent dans sa liste', prof.allMuRulesInChart, JSON.stringify(prof.muRules));
check('P4 : règles bancaires de Maurice : CEB → 6300, frais → 6500, loyer → 6200', prof.ceb === '6300' && prof.fees === '6500' && prof.rent === '6200', JSON.stringify([prof.ceb, prof.fees, prof.rent]));
check('P5 : retour à France = réglages France', JSON.stringify(prof.backFr) === '[20,10,5.5,2.1,0]');
console.log(`\n===== V2.27 DOCUMENTS MAURICE / CAISSE / GROSSISTE : ${ok} OK / ${ko} échec(s) =====`);
await b.close(); process.exit(ko ? 1 : 0);
