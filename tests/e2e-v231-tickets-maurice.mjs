// V2.31 — tickets de caisse mauriciens (codes T1/T2/T3, VAT 15 % incluse, taux zéro, exonéré). Textes 100 % FICTIFS,
// reproduisant la mise en page et les défauts d'OCR observés sur des photos de tickets réels (codes illisibles, chiffres perdus).
import { chromium } from 'playwright';
const URL_APP = process.env.APP_URL || 'http://127.0.0.1:8080/index.html';
const ok = [], ko = [];
const check = (l, c, e = '') => { (c ? ok : ko).push(l); console.log((c ? '✅' : '❌') + ' ' + l + (e ? ' — ' + e : '')); };
const HEAD = 'ILE DU SUD LTD\nB. Marche Exemple\nROUTE ROYALE\nVAT:27999999\nBRN:C12345678\nTEL:200 0000\n\n5/12/2026 09:15:00        CAISSIER\n\n';
// A : 8 articles, 2 codes illisibles (« T> » seul), chiffres imprimés abîmés par l'OCR (« ERO RATED »)
const A = HEAD + `SHAMPOO ALOE 400ML          Rs185.00 T> 1
DETERGENT 2KG               Rs240.00 T>
BISCUITS CREAM              Rs52.00 T»
RIZ BASMATI 5KG             Rs310.00 T> 2
HUILE TOURNESOL 1L          Rs120.00 T>2
LAIT ENTIER 1L              Rs58.00 Tr 2
PAIN TRANCHE                Rs43.00 T»3
SAVON 125G                  Rs45.00 T> I
-----------------------------------
SUB TOTAL                   Rs1,053.00
VAT15% Included (453.91
ERO RATED (488.      Rs0.00
EXEMPT (43.00 )             Rs0.00
-----------------------------------
TOTAL                       Rs1,053.00
Cash                        Rs2,000.00
CHANGE                      Rs947.00
Item count: 8
Trans:111222
THANK YOU`;
// B : deux codes illisibles de même montant → deux répartitions possibles → rien ne doit être deviné
const B = HEAD + `ARTICLE A                   Rs100.00 T> 1
ARTICLE B                   Rs50.00 T>2
ARTICLE C                   Rs30.00 T>
ARTICLE D                   Rs30.00 T>
-----------------------------------
SUB TOTAL                   Rs210.00
VAT15% Included (113.04
ZERO RATED (80.00)          Rs0.00
EXEMPT (0.00 )              Rs0.00
TOTAL                       Rs210.00
Visa                        Rs210.00
Item count: 4`;
const C = A.replace('(453.91', '(453 97');           // chiffre imprimé mal lu par l'OCR
const D = HEAD + `PAIN TRANCHE                Rs43.00 T>3
SAVON 125G                  Rs115.00 T>1
RIZ 1KG                     Rs57.00 T>2
-----------------------------------
SUB TOTAL                   Rs215.00
VAT15% Included (100.00
ZERO RATED (57.00)          Rs0.00
EXEMPT (43.00 )             Rs0.00
TOTAL                       Rs215.00
Visa                        Rs215.00
Item count: 3`;
const b = await chromium.launch(); const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(URL_APP); await p.waitForTimeout(1200);
const run = (txt) => p.evaluate((t) => { const x = window.ScanPro.Acc.extractInvoice(t); const v = (k) => x.fields[k]; 
  return { type: x.docType, supplier: v('supplier').value, brn: v('siren').value, vatNo: v('vatNumber').value, date: v('issueDate').value, ttc: v('totalTTC').value, ht: v('totalHT').value, vat: v('vatAmount').value, htSt: v('totalHT').status,
    n: x.lines.length, codes: x.lines.map(i => i.code + (i.inferred ? '*' : '')).join(','), vatList: x.vat, bd: x.vatBreakdown, ctl: Object.fromEntries(x.controls.map(c => [c.label, c.status])) }; }, txt);
const a = await run(A), bb = await run(B), c = await run(C), d = await run(D);
check('M1 : ticket reconnu malgré « ERO RATED » abîmé ; émetteur, BRN, n° VAT, date', a.type === 'ticket_caisse' && a.supplier === 'ILE DU SUD LTD' && a.brn === 'C12345678' && a.vatNo === '27999999' && a.date === '05/12/2026', JSON.stringify([a.type, a.supplier, a.brn, a.vatNo, a.date]));
check('M2 : 8 articles ; 2 codes illisibles déduits (répartition unique) = T1', a.n === 8 && a.codes === '1,1*,1*,2,2,2,3,1', a.codes);
check('M3 : VAT 15 % incluse recalculée : 522 ÷ 1,15 = base 453,91 ; VAT 68,09 ; HT 984,91 ; TTC 1053', a.ttc === '1053' && a.ht === '984.91' && a.vat === '68.09' && a.bd[0].base === 453.91 && a.bd[1].gross === 488 && a.bd[2].gross === 43, JSON.stringify([a.ttc, a.ht, a.vat, a.bd]));
check('M4 : HT et VAT marqués « calculé » (jamais présentés comme lus)', a.htSt === 'calcule');
check('M5 : contrôles conformes (HT+VAT=TTC, articles, exonéré, taux zéro, base, espèces−rendu, nombre d’articles)', ['HT + TVA = TTC', 'Somme des articles = total TTC', 'Exonéré (T3) = montant imprimé', 'Taux zéro (T2) = montant imprimé', 'Base VAT 15 % : T1 ÷ 1,15 = base imprimée', 'Espèces − rendu = total', 'Nombre d’articles = « Item count »'].every(k => a.ctl[k] === 'conforme'), JSON.stringify(a.ctl));
check('M6 : déduction signalée « à contrôler » + convention T1/T2/T3 à confirmer', a.ctl['Codes VAT déduits'] === 'a-controler' && a.ctl['Convention des codes T1 / T2 / T3'] === 'a-controler');
check('M7 : deux répartitions possibles → aucun code deviné, aucune VAT inventée', bb.n === 4 && bb.codes === '1,2,null,null' && bb.vatList.length === 0 && bb.ht === 'Non reconnu' && bb.ttc === '210' && bb.ctl['Codes VAT illisibles'] === 'a-controler', JSON.stringify([bb.codes, bb.vatList, bb.ht, bb.ctl]));
check('M8 : base imprimée mal lue (453 97) → écart signalé, VAT recalculée depuis les articles conservée', c.ctl['Base VAT 15 % : T1 ÷ 1,15 = base imprimée'] === 'ecart' && c.vat === '68.09', JSON.stringify([c.ctl, c.vat]));
check('M9 : ticket propre : tous codes lus, 100,00 / 15,00 de VAT, règlement carte = total', d.codes === '3,1,2' && d.vat === '15' && d.ht === '200' && d.ttc === '215' && d.ctl['Règlement carte = total'] === 'conforme' && d.ctl['Base VAT 15 % : T1 ÷ 1,15 = base imprimée'] === 'conforme', JSON.stringify([d.codes, d.vat, d.ht, d.ctl]));
const je = await p.evaluate((t) => { const S = window.ScanPro; S.Settings.set('country', 'MU'); const x = S.Acc.extractInvoice(t); const e = S.Acc.journalEntries(x, { name: 'ticket.jpg' }); S.Settings.set('country', 'FR');
  return e && { bal: e.balanced, td: e.totalDebit, tc: e.totalCredit, rows: e.rows.map(r => r.account + ':' + r.debit + '/' + r.credit).join(' '), human: e.needsHuman }; }, A);
check('M10 : écriture proposée (profil Maurice) équilibrée : 6000 HT, 4400 VAT, 4000 fournisseur', je && je.bal && je.td === 1053 && je.tc === 1053 && /6000:984.91\/0/.test(je.rows) && /4400:68.09\/0/.test(je.rows) && /4000:0\/1053/.test(je.rows), JSON.stringify(je));
check('M11 : aucune erreur JS', errs.length === 0, errs.join('|')); await b.close();
console.log(`\n===== V2.31 TICKETS MAURICE : ${ok.length} OK / ${ko.length} échec(s) =====`); process.exit(ko.length ? 1 : 0);
