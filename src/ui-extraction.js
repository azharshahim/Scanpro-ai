/* =============================================================================
 * ScanPro AI — Extraction comptable (Acc) et assistant local (AI)
 * (scission de l'ancien ui.js ; mêmes portées globales, chargé après le fichier précédent)
 * ========================================================================== */
'use strict';

const Acc = {
  /* Arrondi monétaire à 2 décimales, demi vers l'extérieur, sans erreur de représentation binaire
     (Math.round(1.005 * 100) / 100 donne 1 ; r2(1.005) donne 1.01). */
  /* V2.29 — Montants en CENTIMES ENTIERS : toute somme et toute comparaison se fait sur des entiers
     (0,1 + 0,2 vaut exactement 0,3 ; plus aucun écart de virgule flottante dans les contrôles). */
  cents(n) { if (n == null || n === '') return null; n = Number(n); return Number.isFinite(n) ? Math.round(n * 100 + (n < 0 ? -1e-7 : 1e-7)) : null; },
  r2(n) { const c = Acc.cents(n); if (c == null) return Number(n); return c === 0 ? 0 : c / 100; },
  /** Somme exacte (en centimes) d'une liste de montants ; `f` extrait le montant de chaque élément. */
  sum(arr, f) { return arr.reduce((s, x) => s + (Acc.cents(f ? f(x) : x) || 0), 0) / 100; },
  /** Écart absolu en centimes entiers entre deux montants (null si l'un est absent). */
  gap(a, b) { const x = Acc.cents(a), y = Acc.cents(b); return x == null || y == null ? null : Math.abs(x - y); },
  /** a ≈ b ? tolérance fixe `tol` (en unités monétaires) et/ou relative `rel` × |b|, comparées en centimes. */
  near(a, b, tol = 0.05, rel = 0) { const g = Acc.gap(a, b); if (g == null) return false; return g <= Math.max(Acc.cents(tol), Math.round(Math.abs(Acc.cents(b)) * rel)); },

  TYPES: [
    ['facture_achat', "Facture d'achat"], ['ticket_caisse', 'Ticket de caisse'], ['facture_vente', 'Facture de vente'], ['avoir', 'Avoir'],
    ['releve_bancaire', 'Relevé bancaire'], ['bulletin_salaire', 'Bulletin de salaire'],
    ['bilan', 'Bilan comptable'], ['compte_resultat', 'Compte de résultat'], ['devis', 'Devis'],
    ['bon_commande', 'Bon de commande'], ['pret_echeancier', 'Plan de remboursement de prêt'],
    ['amort_emprunt', "Tableau d'amortissement d'emprunt"], ['amort_immobilisation', 'Amortissement des immobilisations'],
    ['note_frais', 'Note de frais / justificatif'], ['autre_comptable', 'Autre état comptable']
  ],
  NR: 'Non reconnu',
  // Statuts de contrôle V2.13 : un contrôle n'est « conforme » que si la comparaison a réellement eu lieu.
  ctl(label, status, detail, recalculated = null) { return { label, status, ok: status === 'conforme', detail, recalculated }; },
  _finishControls(controls) { for (const c of controls) if (!c.status) c.status = c.ok ? 'conforme' : 'ecart'; return controls; },
  parseAmount(v) {
    if (v == null) return null;
    let s = String(v).trim().replace(/\s|€|EUR|MUR|Rs\.?/gi, '').replace(/\(([^)]+)\)/, '-$1');
    if (!s) return null;
    if (/,/.test(s) && /\./.test(s)) {
      // Les deux séparateurs : le DERNIER est le séparateur décimal (« 1.234,56 » français, « 1,234.56 » anglo-mauricien).
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    } else if ((s.match(/,/g) || []).length > 1 && !/\./.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  },
  fmt(n) { return n == null || n === '' ? Acc.NR : String(n); },
  classifyType(text) {
    const t = String(text || '').toLowerCase();
    const rules = [
      ['avoir', ['avoir', 'note de crédit', 'credit note']],
      ['releve_bancaire', ['relevé bancaire', 'releve bancaire', 'relevé de compte', 'releve de compte', 'solde précédent', 'solde initial', 'nouveau solde', 'ancien solde', 'solde créditeur', 'solde debiteur', 'solde débiteur', 'extrait de compte', 'prlv sepa', 'iban']],
      ['bulletin_salaire', ['bulletin de paie', 'bulletin de salaire', 'salaire brut', 'net à payer', 'cotisations salariales']],
      ['bilan', ['bilan', 'actif immobilisé', 'capitaux propres', 'total actif', 'total passif']],
      ['compte_resultat', ['compte de résultat', 'charges d\'exploitation', 'produits d\'exploitation', 'résultat net']],
      ['amort_immobilisation', ['amortissements cumulés', 'valeur nette comptable', 'dotation aux amortissements']],
      ['pret_echeancier', ['capital restant dû', 'échéancier', 'mensualité', 'taux nominal']],
      ['amort_emprunt', ['tableau d\'amortissement', 'capital amorti', 'intérêts cumulés']],
      ['devis', ['devis', 'validité de l\'offre', 'bon pour accord']],
      ['bon_commande', ['bon de commande', 'purchase order', 'commande n°']],
      ['note_frais', ['note de frais', 'frais de déplacement', 'justificatif']],
      ['facture_achat', ['facture d\'achat', 'fournisseur :', 'émetteur']],
      ['facture_vente', ['facture de vente', 'client :', 'facturé à']]
    ];
    let best = { type: 'autre_comptable', score: 0 };
    // Ticket de caisse : « Total N articles », ligne de caisse / ticket, tableau de TVA par code.
    if ((/total\s+\d+\s+articles?/.test(t) && /\b(?:caisse|ticket)\b/.test(t)) || (/ero\s*rated/.test(t) && /exempt/.test(t) && /total/.test(t))) return { type: 'ticket_caisse', label: 'Ticket de caisse', score: 6, confidence: 80, proposed: true };
    for (const [type, words] of rules) {
      let s = 0; for (const w of words) if (t.includes(w)) s += w.length > 8 ? 2 : 1;
      if (s > best.score) best = { type, score: s };
    }
    if (/facture/.test(t) && best.score === 0) best = { type: 'facture_achat', score: 1 };
    if (best.score === 0 && /\b(?:tax\s+)?invoice\b/.test(t)) best = { type: 'facture_achat', score: 1 };
    if (best.score <= 1 && /\b(?:bank\s+statement|opening\s+balance|closing\s+balance)\b/.test(t)) best = { type: 'releve_bancaire', score: 3 };
    const label = (Acc.TYPES.find(x => x[0] === best.type) || [])[1] || 'Autre état comptable';
    return { type: best.type, label, confidence: best.score >= 3 ? 85 : best.score >= 1 ? 55 : 25, proposed: true };
  },
  _norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/gi, ''); },
  findZone(pagesWords, needle) {
    if (!pagesWords || !needle) return null;
    const target = Acc._norm(needle).slice(0, 18);
    if (target.length < 2) return null;
    for (let p = 0; p < pagesWords.length; p++) {
      const words = pagesWords[p] || [];
      for (const w of words) {
        const wt = Acc._norm(w.t);
        if (wt && (wt === target || (target.includes(wt) && wt.length >= 3) || (wt.includes(target) && target.length >= 3))) {
          return { page: p, x: w.x, y: w.y, w: Math.max(w.w, 0.03), h: Math.max(w.h, 0.015) };
        }
      }
    }
    return null;
  },
  /** V2.31 — Ticket de caisse mauricien (supermarché). Prix TTC ; chaque article porte un code T1/T2/T3 SANS légende imprimée.
      Convention observée : T1 = VAT 15 % incluse, T2 = taux zéro, T3 = exonéré. « VAT15% Included (X) » est la BASE hors VAT
      des articles T1 (pas le montant de VAT). Un code illisible n'est déduit que si UNE SEULE répartition est compatible avec les
      montants imprimés (exonéré exact, partie entière du taux zéro) ; sinon l'article reste « à vérifier ». */
  muTicket(t, lines) {
    const AMT = '(\\d{1,3}(?:,\\d{3})*\\.\\d{2}|\\d+\\.\\d{2})';
    const grab = (re) => { const m = t.match(re); return m ? Acc.parseAmount(m[1]) : null; };
    const CODE = { '1': 1, 'I': 1, 'l': 1, '|': 1, '2': 2, '3': 3 };
    const items = [];
    for (const l of lines) {
      const m = l.match(/^(.*?)\s+Rs\s?(\d[\d,]*\.\d{2})\s+T[^\w\s]{0,2}[A-Za-z]?\s*([0-9Il|])?\S*\s*$/);
      if (!m || /sub\s*total|\bvat\b|ero\s*rated|exempt|\btotal\b|\bcash\b|\bchange\b|\bvisa\b/i.test(m[1])) continue;
      const amount = Acc.parseAmount(m[2]); if (amount == null) continue;
      const description = m[1].replace(/^(?:[^A-Za-z0-9]*\b\w{1,2}\b\s+)+/, '').replace(/\s{2,}/g, ' ').trim() || m[1].trim();
      items.push({ description, qty: 1, unitPrice: amount, discount: null, vatRate: null, amount, confidence: 60, ttc: true, code: m[3] ? (CODE[m[3]] || null) : null });
    }
    // valeurs imprimées utiles aux recoupements (l'OCR peut perdre un chiffre : on ne s'y fie que pour CONTRÔLER)
    const baseP = (() => { const m = t.match(/included\s*\(\s*(\d[\d,]*)[.,\s](\d{2})\b/i); return m ? Acc.parseAmount(m[1] + '.' + m[2]) : null; })();
    const exemptP = (() => { const m = t.match(/exempt\s*\(\s*(\d[\d,]*)[.,](\d{2})/i); return m ? Acc.parseAmount(m[1] + '.' + m[2]) : null; })();
    const zeroHint = (() => { const m = t.match(/ero\s*rated\s*\(\s*(\d[\d,]*)/i); return m ? Acc.parseAmount(m[1]) : null; })();
    const subtotal = grab(new RegExp('sub\\s*total[^\\d\\n]{0,40}Rs\\s?' + AMT, 'i'));
    const totalP = grab(new RegExp('(?<!sub\\s*)\\btotal\\b[^\\d\\n]{0,40}Rs\\s?' + AMT, 'i'));
    const cash = grab(new RegExp('\\bcash\\b[^\\d\\n]{0,40}Rs\\s?' + AMT, 'i'));
    const change = grab(new RegExp('\\bchange\\b[^\\d\\n]{0,40}Rs\\s?' + AMT, 'i'));
    const card = grab(new RegExp('\\b(?:visa|master\\s?card|card|amex|juice|maucas)\\b[^\\d\\n]{0,40}Rs\\s?' + AMT, 'i'));
    const itemCount = (() => { const m = t.match(/item\s*count\s*:?\s*(\d+)/i); return m ? Number(m[1]) : null; })();
    const dm = t.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\s+\d{1,2}:\d{2}/);
    const date = dm ? String(dm[1]).padStart(2, '0') + '/' + String(dm[2]).padStart(2, '0') + '/' + dm[3] : '';
    const trans = (t.match(/trans\s*[:.]?\s*(\d{4,8})/i) || [])[1] || '';
    const vatNumber = (t.match(/\bVAT\s*[:.]?\s*(\d{8})\b/i) || [])[1] || '';
    let supplier = ''; for (const l of lines.slice(0, 14)) { const m = l.match(/^\W*(?:[A-Za-z]\s+)?([A-Z][A-Z0-9&.' -]*?\b(?:LTD|LTEE|LTÉE|LIMITED)\b)/); if (m) { supplier = m[1].trim(); break; } }
    // déduction des codes illisibles : une seule répartition compatible avec les montants imprimés
    const unknown = items.filter(i => i.code == null);
    let inferred = 0;
    if (unknown.length && unknown.length <= 12 && (exemptP != null || zeroHint != null)) {
      const base = [0, 0, 0, 0]; for (const i of items) if (i.code) base[i.code] += Acc.cents(i.amount);
      const sols = []; const n = unknown.length, cs = unknown.map(i => Acc.cents(i.amount));
      const total3 = Math.pow(3, n);
      for (let k = 0; k < total3 && sols.length < 2; k++) {
        const s = base.slice(); let x = k; const asg = [];
        for (let j = 0; j < n; j++) { const c = (x % 3) + 1; x = Math.floor(x / 3); s[c] += cs[j]; asg.push(c); }
        if (exemptP != null && s[3] !== Acc.cents(exemptP)) continue;
        if (zeroHint != null && Math.floor(s[2] / 100) !== zeroHint) continue;
        sols.push(asg);
      }
      if (sols.length === 1) { unknown.forEach((it, j) => { it.code = sols[0][j]; it.inferred = true; inferred++; }); }
    }
    const cat = { 1: ['standard', 15], 2: ['taux-zero', 0], 3: ['exonere', 0] };
    for (const i of items) if (i.code) { i.vatCategory = cat[i.code][0]; i.vatRate = cat[i.code][1]; i.confidence = i.inferred ? 50 : 70; }
    const unresolved = items.filter(i => !i.code).length;
    const g = (c) => Acc.sum(items.filter(i => i.code === c), i => i.amount);
    const s1 = g(1), s2 = g(2), s3 = g(3);
    const itemsSum = Acc.sum(items, i => i.amount);
    // total : valeur imprimée si lisible, sinon règlement par carte, sinon espèces − rendu, sinon somme des articles (« calculé »)
    let total = totalP ?? subtotal ?? card ?? (cash != null && change != null ? Acc.sum([cash, -change]) : null), totalSrc = 'imprime';
    if (total == null && items.length) { total = itemsSum; totalSrc = 'calcule'; }
    const baseCalc = unresolved ? null : Acc.r2(s1 / 1.15);
    const vatCalc = baseCalc == null ? null : Acc.r2(s1 - baseCalc);
    const ht = (total != null && vatCalc != null) ? Acc.r2(total - vatCalc) : null;
    const vat = (vatCalc != null && s1 > 0) ? [{ rate: 15, amount: vatCalc, base: baseCalc, calculated: true }] : [];
    const breakdown = [{ code: 'T1', label: 'Standard 15 % (VAT incluse)', gross: s1, base: baseCalc, vat: vatCalc },
                       { code: 'T2', label: 'Taux zéro (0 %)', gross: s2 }, { code: 'T3', label: 'Exonéré', gross: s3 }];
    const controls = [];
    controls.push(Acc.ctl('Convention des codes T1 / T2 / T3', 'a-controler', 'Interprétés selon la convention observée sur ces tickets (T1 = VAT 15 % incluse, T2 = taux zéro, T3 = exonéré) : aucune légende n’est imprimée, à confirmer pour ce magasin. Taux zéro et exonéré n’ont pas le même traitement fiscal.'));
    if (unresolved) controls.push(Acc.ctl('Codes VAT illisibles', 'a-controler', unresolved + ' article(s) sans code T lisible et sans déduction possible : la VAT n’est pas calculée, aucun montant inventé.'));
    if (inferred) controls.push(Acc.ctl('Codes VAT déduits', 'a-controler', inferred + ' article(s) dont le code T n’a pas été lu ont été classés par déduction (une seule répartition compatible avec les montants imprimés) : à vérifier.'));
    if (!unresolved) {
      if (baseP == null) controls.push(Acc.ctl('Base VAT 15 % : T1 ÷ 1,15 = base imprimée', 'impossible', 'Base imprimée illisible : comparaison impossible (base recalculée ' + baseCalc + ').'));
      else { const ok = Acc.near(baseCalc, baseP, 0.02); controls.push(Acc.ctl('Base VAT 15 % : T1 ÷ 1,15 = base imprimée', ok ? 'conforme' : 'ecart', 'T1 ' + s1 + ' ÷ 1,15 = ' + baseCalc + ' · base imprimée lue : ' + baseP + (ok ? '' : ' — l’OCR a probablement mal lu un chiffre imprimé ; le calcul à partir des articles est conservé.'), baseCalc)); }
      if (exemptP != null) controls.push(Acc.ctl('Exonéré (T3) = montant imprimé', Acc.near(s3, exemptP, 0.01) ? 'conforme' : 'ecart', 'Articles T3 : ' + s3 + ' · imprimé : ' + exemptP));
      if (zeroHint != null) controls.push(Acc.ctl('Taux zéro (T2) = montant imprimé', Math.floor(s2) === zeroHint ? 'conforme' : 'ecart', 'Articles T2 : ' + s2 + ' · imprimé (partie entière lisible) : ' + zeroHint));
    }
    if (itemCount != null) controls.push(Acc.ctl('Nombre d’articles = « Item count »', items.length === itemCount ? 'conforme' : 'ecart', items.length + ' article(s) lus · imprimé : ' + itemCount));
    if (card != null && total != null) controls.push(Acc.ctl('Règlement carte = total', Acc.near(card, total, 0.01) ? 'conforme' : 'ecart', 'Carte : ' + card + ' · total : ' + total));
    if (cash != null && change != null && total != null) controls.push(Acc.ctl('Espèces − rendu = total', Acc.near(Acc.sum([cash, -change]), total, 0.01) ? 'conforme' : 'ecart', 'Espèces ' + cash + ' − rendu ' + change + ' = ' + Acc.sum([cash, -change]) + ' · total : ' + total));
    return { items, supplier, vatNumber, date, trans, total, totalSrc, ht, vat, breakdown, controls, itemsSum };
  },
  extractInvoice(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const F = (value, confidence, needle) => {
      const v = value == null || value === '' ? Acc.NR : value;
      const zone = v !== Acc.NR ? Acc.findZone(pagesWords, needle != null ? needle : v) : null;
      return { value: v, confidence: v === Acc.NR ? 0 : confidence, page: zone ? zone.page : 0, zone, status: v === Acc.NR ? 'non-reconnu' : 'reconnu' };
    };
    const labeled = (re) => { for (const l of lines) { const m = l.match(re); if (m && m[1] && m[1].trim()) return m[1].trim().slice(0, 120); } return ''; };
    const money = (re) => { const m = t.match(re); return m ? Acc.parseAmount(m[1]) : null; };
    const cls = Acc.classifyType(t);
    const isAvoir = cls.type === 'avoir' || /\bavoir\b/i.test(t);
    // émetteur : uniquement si libellé explicite (correction C-03 : jamais la 1re/dernière ligne)
    const isTicket = cls.type === 'ticket_caisse';
    const mu = (isTicket && /ero\s*rated|exempt/i.test(t)) ? Acc.muTicket(t, lines) : null;   // V2.31 : ticket mauricien
    // Émetteur : libellé explicite d'abord. À défaut (factures de grossiste, tickets), suggestion issue de la
    // GÉOMÉTRIE : premier bloc de texte en haut à gauche de la page 1, signalée « à vérifier » (jamais certaine).
    let supplierGuess = false;
    let supplier = labeled(/(?:fournisseur|émetteur|emetteur|émettrice|de la part de|supplier|seller|vendor|issued by)\s*[:\-]\s*(.+)$/i)
      || labeled(/(?:société|entreprise)\s+émettrice\s*[:\-]\s*(.+)$/i) || (mu && mu.supplier) || '';
    if (!supplier) {
      const bad = /facture|page|date|t[ée]l|n[°º]|ticket|caisse|client|^\W*$|siret|tva|www|http|@/i;
      if (isTicket) {
        const l0 = lines.find(l => /[A-Za-zÀ-ÿ]{3}/.test(l) && !/^[*\-=_\s]+$/.test(l) && !/^— Page/.test(l));
        if (l0) { supplier = l0.replace(/^[*\s]+|[*\s]+$/g, '').slice(0, 60); supplierGuess = true; }
      } else if (Array.isArray(pagesWords) && pagesWords[0] && pagesWords[0].length) {
        const rowsP = Acc.positionRows([pagesWords[0]]).slice(0, 8);
        for (const r of rowsP) {
          const clusters = []; let cl = null;
          for (const c of r.cells) { if (cl && c.x - cl.end < 0.05) { cl.t += ' ' + c.t; cl.end = c.x + c.w; } else { cl = { t: c.t, x: c.x, end: c.x + c.w }; clusters.push(cl); } }
          const first = clusters[0]; if (!first || first.x > 0.3) continue;
          const txt = first.t.replace(/[\u2460-\u2473\u24EA]/g, '').replace(/\s{2,}/g, ' ').trim();
          if (txt.length >= 3 && txt.length <= 45 && /[A-Za-zÀ-ÿ]{3}/.test(txt) && !bad.test(txt) && !/\d{4,}/.test(txt)) { supplier = txt; supplierGuess = true; break; }
        }
      }
    }
    const address = (supplier && !supplierGuess) ? (lines[lines.findIndex(l => l.includes(supplier.slice(0, 12))) + 1] || '') : '';
    const sirenM = t.match(/\bsiren\s*:?\s*(\d[\d ]{8,12})/i) || t.match(/\bBRN\s*[:#]?\s*([A-Z]\d{8,10})\b/);
    const siretM = t.match(/\bsiret\s*:?\s*(\d[\d ]{12,17})/i);
    const cleanId = (s) => s ? s.replace(/\s/g, '') : '';
    const numLabeled = labeled(/(?:facture|avoir|devis|commande)\s*(?:n[°ºo]?|numéro|numero|réf\.?|ref\.?)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-\/]{2,24})/i)
      || labeled(/n[°º]\s*(?:de\s*)?(?:facture|avoir|document)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9()\-\/]{2,30})/i)
      || labeled(/\b(?:tax\s+)?invoice\s*(?:no\.?|number|#)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9()\-\/]{1,30})/i);
    const numPattern = (t.match(/\b(?:FAC|FACT|AV|F|INV)[-\/]?\d{2,4}[-\/][A-Z0-9][A-Z0-9\-\/]{1,20}\b/i) || [''])[0];
    const FRM = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12, january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
    const textDate = (() => { const m = t.match(/\b(\d{1,2})\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i); return m ? String(m[1]).padStart(2, '0') + '/' + String(FRM[m[2].toLowerCase()]).padStart(2, '0') + '/' + m[3] : ''; })();
    const issueDate = labeled(/(?:date\s*d['’]?(?:émission|emission|facturation)|date\s*de\s*facture|date\s*facture|date)\s*[:\-]\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i)
      || labeled(/(?:invoice\s*date|date\s*of\s*issue|issue\s*date)\s*[:\-]?\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i)
      || (mu && mu.date) || (isTicket ? (textDate || labeled(/\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/)) : '');
    // échéance : libellé explicite uniquement (correction C-04)
    const dueDate = labeled(/(?:échéance|echeance|à régler avant|payable avant|date\s*d['’]?échéance|due\s*date|payment\s*due)\s*[:\-]?\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i);
    const orderRef = labeled(/(?:référence\s*(?:de\s*)?commande|bon de commande|commande\s*n[°o]?|référence client|votre référence)\s*[:#\-]?\s*([A-Z0-9\-\/]{3,30})/i);
    const paymentTerms = labeled(/(?:conditions\s*de\s*(?:règlement|paiement)|règlement\s*[:\-]|paiement\s*(?:à|a)\s*(\d+\s*jours?.*))$/i)
      || labeled(/(paiement\s*à\s*\d+\s*jours?.*)$/i);
    const enAmt = '(-?\\d{1,3}(?:[, ]\\d{3})*\\.\\d{2}|-?\\d+\\.\\d{2})';
    const moneyEn = (re) => { const m = t.match(new RegExp(re.replace('AMT', enAmt), 'i')); return m ? Acc.parseAmount(m[1]) : null; };
    const totalHT = mu ? mu.ht : moneyEn('(?:sub-?total|total\\s*(?:excl\\.?|excluding|before|ex\\.?)\\s*vat|net\\s*amount)[^-\\d\\n]*AMT') ?? money(/total\s*(?:ht|h\.t\.?|hors\s*taxe)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i) ?? money(/montant\s*hors\s*t\.?v\.?a\.?[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i);
    const totalTTC = mu ? mu.total : moneyEn('(?:total\\s*(?:incl\\.?|including)\\s*vat|grand\\s*total|total\\s*(?:amount\\s*)?due|amount\\s*due|invoice\\s*total)[^-\\d\\n]*AMT') ?? money(/total\s*(?:ttc|à\s*payer|a\s*payer)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i)
      ?? (isTicket ? money(/total\s+\d+\s+articles?\s+(-?\d+(?:[.,]\d{2}))/i) : null)
      ?? money(/net\s*à\s*payer[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i);
    const deposit = money(/(?:acompte|arrhes)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i);
    // TVA : tous les taux et montants (correction C-01)
    const vatMap = new Map();
    const vatRes = [/(?:tva|TVA)\s*(?:à|a)?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*[:\-]?\s*(-?[\d ]+(?:[.,]\d{2})?)/g,
                    /(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*[:\-]?\s*(-?[\d ]+(?:[.,]\d{2})?)\s*(?:€|EUR)?\s*(?:de\s*)?tva/gi];
    // Tableau de TVA par lettre de taux (grossiste) : « B = 5,50%  7,09  136,05 » => taux, TVA, TTC
    for (const m of t.matchAll(/\b[A-Z]\s*=\s*(\d{1,2}[.,]\d{1,2})\s*%\s+(\d[\d ]*[.,]\d{2})\s+(\d[\d ]*[.,]\d{2})/g)) { const rate = Acc.parseAmount(m[1]), amt = Acc.parseAmount(m[2]); if (rate != null && amt != null && !vatMap.has(rate)) vatMap.set(rate, amt); }
    // Tableau de TVA des tickets : « 3  20%00   7.29   1.46   8.75 » => code, taux, HT, TVA, TTC
    const ticketHT = [];
    if (isTicket) for (const m of t.matchAll(/^\s*(\d)\s+(\d{1,2})%(\d{2})\s+(\d+[.,]\d{2})\s+(\d+[.,]\d{2})\s+(\d+[.,]\d{2})\s*$/gm)) { const rate = Number(m[2] + '.' + m[3]), ht = Acc.parseAmount(m[4]), tva = Acc.parseAmount(m[5]), ttc = Acc.parseAmount(m[6]); if (!vatMap.has(rate)) { vatMap.set(rate, tva); ticketHT.push({ code: m[1], rate, ht, tva, ttc }); } }
    // « VAT 15% : Rs 1,234.56 » (factures mauriciennes, montants à virgule des milliers)
    for (const m of t.matchAll(/\bVAT\s*(?:@|at)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%\s*[:\-]?\s*(?:Rs\.?|MUR)?\s*(-?\d{1,3}(?:,\d{3})*\.\d{2}|-?\d+\.\d{2})/gi)) { const rate = Number(m[1]), amt = Acc.parseAmount(m[2]); if (amt != null && rate > 0 && !vatMap.has(rate)) vatMap.set(rate, amt); }
    for (const re of vatRes) { let m; while ((m = re.exec(t))) { const rate = Acc.parseAmount(m[1]); const amt = Acc.parseAmount(m[2]); if (rate != null && amt != null && rate > 0 && rate <= 30 && !vatMap.has(rate)) vatMap.set(rate, amt); } }
    const vat = mu ? mu.vat : [...vatMap.entries()].map(([rate, amount]) => ({ rate, amount }));
    const vatTotal = (mu && !vat.length) ? null : vat.length ? Acc.sum(vat, v => v.amount) : moneyEn('(?:total\\s*vat|vat\\s*amount)[^-\\d\\n]*AMT') ?? money(/(?:montant\s*)?tva\s*(?:\d+[.,]?\d*\s*%)?[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i);
    // lignes d'articles : « description  qté x PU  [=] total » (correction C-01)
    const items = [];
    for (const l of lines) {
      const m = l.match(/^(.{2,60}?)\s+(\d+(?:[.,]\d+)?)\s*[x×]\s*(-?[\d ]+(?:[.,]\d{2})?)\s*(?:€|EUR)?\s*(?:=|\s)\s*(-?[\d ]+(?:[.,]\d{2})?)\s*(?:€|EUR)?\s*(?:\((\d{1,2}(?:[.,]\d{1,2})?)\s*%\))?/);
      if (m && !/total|tva|facture/i.test(m[1])) {
        const qty = Acc.parseAmount(m[2]), pu = Acc.parseAmount(m[3]), amt = Acc.parseAmount(m[4]);
        if (qty != null && pu != null && amt != null) items.push({ description: m[1].trim(), qty, unitPrice: pu, discount: null, vatRate: m[5] ? Acc.parseAmount(m[5]) : null, amount: amt, confidence: 70 });
      }
    }
    const codeRate = new Map(ticketHT.map(x => [x.code, x.rate]));
    if (isTicket) {
      for (const l of lines) {
        const m = l.match(/^([A-Za-zÀ-ÿ0-9(][^\n]{1,60}?)\s+(\d+[.,]\d{2})\s+(\d)$/);
        if (!m || /^(total|bon d['’]achat|amex|cb|esp|carte|visa|mastercard|code)\b/i.test(m[1])) continue;
        const amt = Acc.parseAmount(m[2]); if (amt == null || !codeRate.has(m[3])) continue;
        items.push({ description: m[1].replace(/,{2,}/g, ' ').trim(), qty: 1, unitPrice: amt, discount: null, vatRate: codeRate.get(m[3]), amount: amt, confidence: 75, ttc: true });
      }
    }
    const currency = /€|EUR/.test(t) ? 'EUR' : (/\bMUR\b|\bRs\b/.test(t) ? 'MUR' : (/\$|USD/.test(t) ? 'USD' : ''));
    if (mu) { items.length = 0; items.push(...mu.items); }
    const totalHTv = totalHT != null ? totalHT : (ticketHT.length ? Acc.sum(ticketHT, x => x.ht) : null);
    const fields = {
      docType: F(isAvoir ? 'Avoir' : cls.label, cls.confidence),
      supplier: Object.assign(F(supplier, supplier ? (supplierGuess ? 50 : 90) : 0), supplierGuess && supplier ? { status: 'a-verifier' } : {}),
      address: F(address && /\d/.test(address) ? address : '', address ? 45 : 0),
      siren: F(cleanId(sirenM && sirenM[1]) || (cleanId(siretM && siretM[1]).length === 14 ? cleanId(siretM[1]).slice(0, 9) : ''), 88),
      siret: F(cleanId(siretM && siretM[1]), 88),
      invoiceNumber: F(numLabeled || numPattern || (mu && mu.trans ? 'Trans ' + mu.trans : ''), numLabeled ? 90 : 72),
      vatNumber: F((mu && mu.vatNumber) || ((t.match(/\bVAT\s*(?:no\.?|number|reg(?:istration)?\.?\s*(?:no\.?)?)?\s*[:.#]?\s*(\d{8})\b/i) || [])[1] || ''), 85),
      issueDate: F(issueDate, issueDate ? 88 : 0),
      dueDate: F(dueDate, dueDate ? 85 : 0),
      validityDate: F(labeled(/(?:validité|valable jusqu['’]au|date de validité)\s*[:\-]?\s*(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i), 80),
      orderRef: F(orderRef, orderRef ? 85 : 0),
      paymentTerms: F(paymentTerms, paymentTerms ? 70 : 0),
      deposit: F(deposit != null ? String(deposit) : '', 75),
      totalHT: F(totalHTv != null ? String(totalHTv) : '', 85),
      vatAmount: F(vatTotal != null ? String(Acc.r2(vatTotal)) : '', 80),
      totalTTC: F(totalTTC != null ? String(totalTTC) : '', 85),
      currency: F(currency, currency ? 80 : 0)
    };
    if (mu) {   // valeurs DÉDUITES des articles : marquées « calculé », jamais présentées comme lues
      if (fields.invoiceNumber.value !== Acc.NR && /^Trans /.test(fields.invoiceNumber.value)) Object.assign(fields.invoiceNumber, { status: 'a-verifier', confidence: 50 });
      for (const k of ['totalHT', 'vatAmount']) if (fields[k].value !== Acc.NR) Object.assign(fields[k], { status: 'calcule', confidence: 70 });
      if (mu.totalSrc === 'calcule' && fields.totalTTC.value !== Acc.NR) Object.assign(fields.totalTTC, { status: 'calcule', confidence: 60 });
    }
    // contrôles de cohérence (valeurs reconnues uniquement, jamais recalculées à la place)
    const controls = [];
    if (totalHTv != null && totalTTC != null && vatTotal != null) {
      const calc = Acc.r2(Acc.sum([totalHTv, vatTotal]));
      const okCtl = Acc.near(calc, totalTTC, 0.05, 0.005);
      controls.push({ label: 'HT + TVA = TTC', status: okCtl ? 'conforme' : 'ecart', ok: okCtl, detail: `Reconnu : ${totalHTv} + ${Acc.r2(vatTotal)} = ${calc} · TTC reconnu : ${totalTTC}`, recalculated: calc });
    }
    if (totalHTv == null || totalTTC == null || vatTotal == null) controls.push(Acc.ctl('HT + TVA = TTC', 'impossible', `Données indispensables manquantes (HT : ${totalHTv == null ? 'non reconnu' : totalHTv} · TVA : ${vatTotal == null ? 'non reconnue' : vatTotal} · TTC : ${totalTTC == null ? 'non reconnu' : totalTTC}) : aucune comparaison effectuée, aucune TVA inventée.`));
    if (items.length && totalHTv != null && !isTicket) {
      const sum = Acc.sum(items, i => i.amount);
      controls.push({ label: 'Somme des lignes = Total HT', ok: Acc.near(sum, totalHTv, 0.05, 0.01), detail: `Lignes : ${sum} · HT reconnu : ${totalHTv}`, recalculated: sum });
    }
    if (isAvoir && totalTTC != null && totalTTC > 0) controls.push({ label: 'Avoir à montants positifs', ok: false, detail: 'Un avoir comporte habituellement des montants négatifs : à vérifier, aucune correction automatique appliquée.', recalculated: null });
    // V2.15 : règles de TVA paramétrables — en cas de doute, validation humaine, jamais de décision fiscale automatique.
    const allowedRates = (typeof Precompta !== 'undefined') ? Precompta.vatRates() : [20, 10, 5.5, 2.1, 0];
    if (vat.length) {
      const odd = vat.filter(v => !allowedRates.includes(v.rate));
      if (odd.length) controls.push(Acc.ctl('Taux de TVA hors liste paramétrée', 'a-controler', 'Taux reconnu(s) : ' + odd.map(v => v.rate + ' %').join(', ') + ' — liste admise du dossier : ' + allowedRates.join(', ') + '. Régime et déductibilité à valider par le comptable ; aucune correction automatique.'));
      const sumRates = Acc.sum(vat, v => v.amount);
      if (totalHTv != null && vatTotal != null) controls.push(Acc.ctl('Ventilation TVA par taux', Acc.near(sumRates, vatTotal, 0.05) ? 'conforme' : 'ecart', 'Somme des TVA par taux : ' + sumRates + ' · TVA totale reconnue : ' + Acc.r2(vatTotal) + ' (' + vat.map(v => v.rate + ' %').join(' + ') + ')'));
    }
    if (!vat.length && totalHTv != null && totalTTC != null && Acc.near(totalHTv, totalTTC, 0.01)) controls.push(Acc.ctl('Facture sans TVA', 'a-controler', 'HT = TTC et aucune TVA reconnue : facture possiblement sans TVA (franchise, exonération, autoliquidation). Traitement fiscal à valider par le comptable — aucune TVA inventée.'));
    if (isTicket) {
      if (items.length && totalTTC != null) { const s = Acc.sum(items, i => i.amount); controls.push(Acc.ctl('Somme des articles = total TTC', Acc.near(s, totalTTC, 0.05) ? 'conforme' : 'ecart', 'Articles reconnus : ' + items.length + ' · somme ' + s + ' · total TTC reconnu : ' + totalTTC)); }
      for (const x of ticketHT) controls.push(Acc.ctl('Code TVA ' + x.code + ' (' + x.rate + ' %) : HT + TVA = TTC', Acc.near(Acc.sum([x.ht, x.tva]), x.ttc, 0.02) ? 'conforme' : 'ecart', 'HT ' + x.ht + ' + TVA ' + x.tva + ' = ' + Acc.sum([x.ht, x.tva]) + ' · TTC imprimé : ' + x.ttc));
      // Règlements imprimés (bons d'achat, carte…) : leur somme doit égaler le total.
      const pays = [...t.matchAll(/^\s*(?:bon d['’]achat|amex|cb|visa|mastercard|esp[èe]ces|carte[^\d\n]*)\s+(\d+[.,]\d{2})\s*$/gim)].map(m => Acc.parseAmount(m[1])).filter(v => v != null);
      if (pays.length && totalTTC != null) { const sp = Acc.sum(pays); controls.push(Acc.ctl('Somme des règlements = total TTC', Acc.near(sp, totalTTC, 0.05) ? 'conforme' : 'ecart', pays.length + ' règlement(s) : ' + sp + ' · total TTC : ' + totalTTC)); }
    }
    if (mu) controls.push(...mu.controls);
    Acc._finishControls(controls);
    return { docType: isAvoir ? 'avoir' : cls.type, proposedType: cls, fields, lines: items, vat, controls, vatBreakdown: mu ? mu.breakdown : undefined,
      disclaimer: 'Extraction locale à vérifier champ par champ. Les valeurs recalculées (contrôles) ne remplacent jamais les montants reconnus.' };
  },
  extractPayroll(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const F = (value, confidence, needle) => {
      const v = value == null || value === '' ? Acc.NR : value;
      return { value: v, confidence: v === Acc.NR ? 0 : confidence, page: 0, zone: v !== Acc.NR ? Acc.findZone(pagesWords, needle || v) : null, status: v === Acc.NR ? 'non-reconnu' : 'reconnu' };
    };
    const money = (res) => { for (const re of res) { const m = t.match(re); if (m) return Acc.parseAmount(m[1] || m[2]); } return null; };
    const labeled = (re) => { for (const l of lines) { const m = l.match(re); if (m && m[1]) return m[1].trim().slice(0, 90); } return ''; };
    // Chaque notion de net a son propre motif : ne jamais les confondre.
    const gross = money([/salaire\s*brut[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i, /total\s*brut[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const netTaxable = money([/net\s*(?:fiscal\s*)?imposable[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i, /cumul\s*imposable[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const netSocial = money([/net\s*social[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const netPayable = money([/net\s*(?:à|a)\s*payer[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const paid = money([/(?:montant\s*(?:versé|verse)|virement\s*(?:de|du))[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const empContrib = money([/(?:total\s*)?cotisations?\s*(?:et\s*contributions?\s*)?salariales?[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i, /charges\s*salariales[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const erContrib = money([/(?:total\s*)?cotisations?\s*(?:et\s*contributions?\s*)?patronales?[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i, /charges\s*patronales[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const base = money([/salaire\s*de\s*base[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const bonuses = money([/(?:prime[s]?\s*(?:exceptionnelle|d['’]ancienneté|diverses)?|primes?)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i]);
    const hoursM = t.match(/(\d{2,3}[.,]?\d{0,2})\s*(?:h|heures?)\s*(?:travaillées|mensuelles|payées)?/i);
    const absM = t.match(/absence[s]?\s*[:\-]?\s*(\d+[.,]?\d{0,2})\s*(?:h|heures?|jour)/i);
    const period = labeled(/(?:période\s*de\s*paie|période|mois\s*de)\s*[:\-]?\s*([A-Za-zÀ-ÿ]+\s*\d{4}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}\s*(?:au|-|à)\s*\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/i);
    const employee = labeled(/(?:salarié|salariée|employé|employée|nom\s*et\s*prénom)\s*[:\-]\s*(.+)$/i);
    const employer = labeled(/(?:employeur|raison\s*sociale|entreprise)\s*[:\-]\s*(.+)$/i);
    const fields = {
      employee: F(employee, 80), employer: F(employer, 80), period: F(period, 80),
      baseSalary: F(base != null ? String(base) : '', 80), hours: F(hoursM ? hoursM[1].replace(',', '.') : '', 60),
      bonuses: F(bonuses != null ? String(bonuses) : '', 65), absences: F(absM ? absM[1].replace(',', '.') : '', 60),
      gross: F(gross != null ? String(gross) : '', 85),
      employeeContributions: F(empContrib != null ? String(empContrib) : '', 80),
      employerContributions: F(erContrib != null ? String(erContrib) : '', 80),
      netTaxable: F(netTaxable != null ? String(netTaxable) : '', 85),
      netSocial: F(netSocial != null ? String(netSocial) : '', 85),
      netPayable: F(netPayable != null ? String(netPayable) : '', 90),
      amountPaid: F(paid != null ? String(paid) : '', 70)
    };
    const controls = [];
    if (gross != null && empContrib != null && netSocial != null) {
      const calc = Acc.r2((gross - Math.abs(empContrib)));
      controls.push({ label: 'Brut − cotisations salariales ≈ Net social', ok: Acc.gap(calc, netSocial) <= Math.max(5, Math.round(Acc.cents(gross) * 0.01)), detail: `Reconnu : ${gross} − ${Math.abs(empContrib)} = ${calc} · Net social reconnu : ${netSocial}`, recalculated: calc });
    }
    if (netPayable != null && gross != null && netPayable > gross) controls.push({ label: 'Net à payer supérieur au brut', ok: false, detail: 'Le net à payer reconnu dépasse le salaire brut reconnu : confusion possible entre les nets, à vérifier sur le bulletin.', recalculated: null });
    if (netTaxable != null && netPayable != null && Acc.gap(netTaxable, netPayable) === 0) controls.push({ label: 'Net imposable = net à payer', ok: false, detail: 'Valeurs identiques reconnues : ces deux notions sont distinctes, vérifier qu\'il ne s\'agit pas d\'une confusion de lignes.', recalculated: null });
    return { docType: 'bulletin_salaire', kind: 'payroll', fields, controls, sensitive: true,
      disclaimer: "Document de paie sensible : traitement 100 % local, aucune télémétrie, aucun envoi externe. Brut, net imposable, net social et net à payer sont des notions distinctes, extraites séparément et jamais confondues." };
  },
  extractFinancial(text, kind, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const isBilan = kind !== 'compte_resultat';
    let section = isBilan ? 'actif' : 'charges';
    const rows = [];
    const amountRe = /-?\(?[\d]{1,3}(?:[ \u00a0\u202f][\d]{3})*(?:[.,]\d{2})\)?|-?\d+(?:[.,]\d{2})/g;
    for (const l of lines) {
      const low = l.toLowerCase();
      if (/^actif\b|total\s*actif/.test(low)) section = 'actif';
      else if (/^passif\b|capitaux propres|total\s*passif/.test(low)) section = 'passif';
      else if (/charges/.test(low) && !/sociales|salariales/.test(low)) section = 'charges';
      else if (/produits/.test(low)) section = 'produits';
      const amounts = [...l.matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null);
      if (!amounts.length) continue;
      if (/^(actif|passif|charges|produits)\s*$/.test(low)) continue;
      const acctM = l.match(/\b(\d{3,6})\b/);
      let label = l.replace(amountRe, ' ').replace(/\b\d{3,6}\b/, ' ').replace(/\s{2,}/g, ' ').replace(/[-–—|:]+$/, '').trim();
      if (!label || label.length < 2) continue;
      if (/^(total|résultat|resultat)/i.test(label) || amounts.length) {
        const isResult = /^(résultat|resultat)/i.test(label);
        rows.push({ section: isResult ? 'resultat' : section, account: acctM ? acctM[1] : '', label, amountN: amounts.length >= 2 ? amounts[amounts.length - 2] : amounts[0], amountN1: amounts.length >= 2 ? amounts[amounts.length - 1] : null, isTotal: /^total/i.test(label) || isResult, confidence: 65 });
      }
    }
    const posRows = Acc.financialFromPositions(pagesWords);
    if (posRows && posRows.length) { rows.length = 0; rows.push(...posRows); }
    const totalOf = (sec) => { const r = [...rows].reverse().find(x => x.section === sec && x.isTotal); return r ? r.amountN : null; };
    const controls = [];
    if (isBilan) {
      const ta = totalOf('actif'), tp = totalOf('passif');
      if (ta != null && tp != null) controls.push(Acc.ctl('Total actif = Total passif', Acc.near(ta, tp, 0.05) ? 'conforme' : 'ecart', `Actif reconnu : ${ta} · Passif reconnu : ${tp}`));
      else controls.push(Acc.ctl('Total actif = Total passif', 'impossible', `Données indispensables manquantes (total actif : ${ta == null ? 'non reconnu' : ta} · total passif : ${tp == null ? 'non reconnu' : tp}) : aucune comparaison effectuée.`));
    } else {
      const tc = totalOf('charges'), tp = totalOf('produits');
      const printed = (() => { const r = [...rows].reverse().find(x => x.section === 'resultat'); return r ? r.amountN : null; })();
      if (tc != null && tp != null) {
        const calc = Acc.r2((tp - tc));
        if (printed != null) controls.push(Acc.ctl('Résultat recalculé vs résultat imprimé', Acc.near(calc, printed, 0.05, 0.005) ? 'conforme' : 'ecart', `Recalculé (produits ${tp} − charges ${tc}) : ${calc} · Résultat imprimé reconnu : ${printed}`, calc));
        else controls.push(Acc.ctl('Résultat recalculé vs résultat imprimé', 'a-controler', `Résultat recalculé : ${calc} (produits ${tp} − charges ${tc}), mais aucun résultat imprimé n'a été reconnu : comparaison impossible, valeur recalculée non certaine.`, calc));
      } else controls.push(Acc.ctl('Résultat recalculé vs résultat imprimé', 'impossible', `Totaux indispensables manquants (charges : ${tc == null ? 'non reconnues' : tc} · produits : ${tp == null ? 'non reconnus' : tp}) : aucune comparaison effectuée.`));
    }
    for (const sec of (isBilan ? ['actif', 'passif'] : ['charges', 'produits'])) {
      const tot = totalOf(sec); if (tot == null) continue;
      const details = rows.filter(x => x.section === sec && !x.isTotal);
      if (details.length >= 2) {
        const sum = Acc.sum(details, x => x.amountN || 0);
        controls.push(Acc.ctl('Somme des lignes ' + sec + ' vs total ' + sec, Acc.near(sum, tot, 0.05, 0.01) ? 'conforme' : 'a-controler', `Lignes reconnues : ${sum} · Total ${sec} reconnu : ${tot} (si des lignes n'ont pas été reconnues, l'écart ne prouve pas une erreur du document)`, sum));
      } else controls.push(Acc.ctl('Somme des lignes ' + sec + ' vs total ' + sec, 'impossible', `Lignes de détail insuffisantes (${details.length}) pour vérifier le total ${sec} reconnu : ${tot}.`));
    }
    return { docType: kind, kind: 'financial', fields: {}, statementRows: rows, controls,
      disclaimer: "Aperçu tabulaire reconnu par OCR : vérifiez lignes, signes et colonnes N / N-1 avant export. Les contrôles arithmétiques n'ont de valeur que si toutes les lignes ont été reconnues." };
  },
  toFinancialCsv(data) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Section', 'Compte', 'Libellé', 'Exercice N', 'Exercice N-1', 'Total']];
    for (const r of data.statementRows || []) rows.push([r.section, r.account, r.label, r.amountN ?? '', r.amountN1 ?? '', r.isTotal ? 'oui' : '']);
    return rows.map(r => r.map(esc).join(';')).join('\n');
  },
  extractLoan(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const F = (value, confidence) => ({ value: value == null || value === '' ? Acc.NR : value, confidence: value == null || value === '' ? 0 : confidence, page: 0, zone: value ? Acc.findZone(pagesWords, value) : null, status: value ? 'reconnu' : 'non-reconnu' });
    const labeledMoney = (re) => { const m = t.match(re); return m ? Acc.parseAmount(m[1]) : null; };
    const loanAmount = labeledMoney(/(?:montant\s*(?:du\s*)?(?:prêt|pret|emprunt|capital\s*emprunté)|capital\s*initial)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i);
    const rateM = t.match(/(?:taux\s*(?:nominal|fixe|d['’]intérêt)?)[^%\d\n]*(\d{1,2}(?:[.,]\d{1,3})?)\s*%/i);
    const fields = {
      lender: F((t.match(/(?:prêteur|preteur|banque|établissement)\s*[:\-]\s*(.+)/i) || [])[1] || '', 70),
      borrower: F((t.match(/(?:emprunteur|client)\s*[:\-]\s*(.+)/i) || [])[1] || '', 70),
      loanAmount: F(loanAmount != null ? String(loanAmount) : '', 85),
      rate: F(rateM ? rateM[1].replace(',', '.') + ' %' : '', 80),
      duration: F((t.match(/(\d{1,3})\s*(?:mois|mensualités|echeances|échéances)/i) || [])[1] || '', 60)
    };
    const amountRe = /-?\(?[\d]{1,3}(?:[ \u00a0\u202f][\d]{3})*(?:[.,]\d{2})\)?|-?\d+(?:[.,]\d{2})/g;
    const rows = [];
    for (const l of lines) {
      const dm = l.match(/^(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\s+(.+)$/);
      if (!dm) continue;
      const amounts = [...dm[2].matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null);
      if (amounts.length < 3) continue;
      // Colonnes usuelles : échéance totale, capital, intérêts, [assurance], capital restant dû
      const [total, capital, interest] = amounts;
      const insurance = amounts.length >= 5 ? amounts[3] : 0;
      const remaining = amounts[amounts.length - 1];
      rows.push({ date: dm[1], total, capital, interest, insurance, remaining, confidence: 65 });
    }
    // Capital restant recalculé, conservé À PART : il ne remplace jamais la valeur reconnue.
    let run = loanAmount;
    for (const r of rows) { if (run != null) { run = Acc.r2((run - r.capital)); r.computedRemaining = run; } }
    const controls = [];
    rows.forEach((r, i) => {
      const sum = Acc.r2((r.capital + r.interest + (r.insurance || 0)));
      if (!Acc.near(sum, r.total, 0.05)) controls.push({ label: 'Échéance ligne ' + (i + 1) + ' incohérente', ok: false, detail: `Capital ${r.capital} + intérêts ${r.interest} + assurance ${r.insurance || 0} = ${sum} ≠ échéance reconnue ${r.total}`, recalculated: sum });
      if (r.computedRemaining != null && !Acc.near(r.computedRemaining, r.remaining, 0.05)) controls.push({ label: 'Capital restant ligne ' + (i + 1) + ' différent du recalculé', ok: false, detail: `Reconnu : ${r.remaining} · Recalculé (montant du prêt − capitaux remboursés) : ${r.computedRemaining} — la valeur reconnue est conservée.`, recalculated: r.computedRemaining });
    });
    if (loanAmount != null && rows.length) {
      const sumCap = Acc.sum(rows, r => r.capital);
      controls.push({ label: 'Somme des capitaux remboursés vs montant du prêt', ok: Acc.near(sumCap, loanAmount, 0.05, 0.01), detail: `Capitaux reconnus : ${sumCap} · Montant du prêt reconnu : ${loanAmount} (écart normal si l'échéancier reconnu est partiel)`, recalculated: sumCap });
    }
    const dec = rows.every((r, i) => i === 0 || r.remaining <= rows[i - 1].remaining);
    if (rows.length > 1) controls.push({ label: 'Capital restant décroissant', ok: dec, detail: dec ? 'Le capital restant dû diminue à chaque échéance reconnue.' : 'Une échéance fait augmenter le capital restant : à vérifier.', recalculated: null });
    return { docType: 'pret_echeancier', kind: 'loan', fields, scheduleRows: rows, controls,
      disclaimer: "Échéancier reconnu dans le document. La colonne « recalculé » est une vérification de l'application : elle ne remplace jamais le capital restant imprimé." };
  },
  extractAssets(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const amountRe = /-?\(?[\d]{1,3}(?:[ \u00a0\u202f][\d]{3})*(?:[.,]\d{2})\)?|-?\d+(?:[.,]\d{2})/g;
    const rows = [];
    for (const l of lines) {
      if (/total|libellé|designation|valeur d['’]origine/i.test(l) && !/\d{3,}/.test(l)) continue;
      const amounts = [...l.matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null);
      if (amounts.length < 3) continue;
      const dateM = l.match(/(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/);
      const durM = l.match(/(\d{1,2})\s*(?:ans|années|annees)/i);
      const rateM = l.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%/);
      let label = l.replace(amountRe, ' ').replace(/(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})/, ' ').replace(/(\d{1,2})\s*(?:ans|années|annees)/i, ' ').replace(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%/, ' ').replace(/\s{2,}/g, ' ').trim();
      if (!label || label.length < 2 || /^total/i.test(label)) continue;
      // Colonnes usuelles : valeur d'origine, dotation annuelle, cumul, VNC (les 4 derniers montants)
      const a = amounts.slice(-4);
      rows.push({ label, originalValue: a.length >= 4 ? a[0] : null, serviceDate: dateM ? dateM[1] : '', durationYears: durM ? Number(durM[1]) : null, rate: rateM ? Acc.parseAmount(rateM[1]) : null, annualDepreciation: a.length >= 4 ? a[1] : amounts[amounts.length - 3], accumulated: a.length >= 2 ? a[a.length - 2] : null, netBookValue: a[a.length - 1], confidence: 60 });
    }
    const controls = [];
    rows.forEach((r, i) => {
      if (r.originalValue != null && r.accumulated != null && r.netBookValue != null) {
        const sum = Acc.r2((r.accumulated + r.netBookValue));
        controls.push({ label: 'Immobilisation ligne ' + (i + 1) + ' : cumul + VNC = valeur d\'origine', ok: Acc.near(sum, r.originalValue, 0.05, 0.01), detail: `Reconnu : cumul ${r.accumulated} + VNC ${r.netBookValue} = ${sum} · Valeur d'origine reconnue : ${r.originalValue}`, recalculated: sum });
      }
    });
    return { docType: 'amort_immobilisation', kind: 'assets', fields: {}, assetRows: rows, controls,
      disclaimer: "Tableau d'amortissement des immobilisations reconnu par OCR. Dotations et VNC reconnues conservées telles quelles ; tout recalcul est signalé dans les contrôles, jamais substitué." };
  },
  toTableCsv(headers, rows) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return [headers, ...rows].map(r => r.map(esc).join(';')).join('\n');
  },
  /* --- Reconstruction par positions OCR (V2.14) : aucune coordonnée fabriquée.
     Si les positions sont absentes, ces fonctions renvoient null et les extracteurs
     retombent sur l'analyse des lignes de texte. */
  groupWordLines(words) {
    const ws = (words || []).filter(w => w && w.t && w.w > 0).slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
    const lines = [];
    for (const w of ws) {
      const cy = w.y + (w.h || 0.02) / 2;
      let line = lines.find(l => Math.abs(l.cy - cy) <= Math.max(0.006, (w.h || 0.02) * 0.6));
      if (!line) { line = { cy, words: [], y: w.y }; lines.push(line); }
      line.words.push(w);
    }
    for (const l of lines) { l.words.sort((a, b) => a.x - b.x); l.text = l.words.map(w => w.t).join(' '); }
    return lines.sort((a, b) => a.cy - b.cy);
  },
  positionRows(pagesWords) {
    const out = [];
    (pagesWords || []).forEach((words, page) => {
      for (const l of Acc.groupWordLines(words)) {
        const cells = l.words.map(w => ({ t: w.t, x: w.x, w: w.w, c: w.c, xc: w.x + w.w / 2 }));
        // Milliers séparés par une espace dans le PDF (« 1 » + « 477,95 », fréquent
        // dans les relevés bancaires) : refusionner en une seule cellule montant.
        const merged = [];
        for (let i = 0; i < cells.length; i++) {
          const c = cells[i], n = cells[i + 1];
          if (n && /^\d{1,3}$/.test(c.t) && /^\d{3}[.,]\d{2}$/.test(n.t) && (n.x - (c.x + c.w)) < 0.03) {
            merged.push({ t: c.t + ' ' + n.t, x: c.x, w: (n.x + n.w) - c.x, c: c.c, xc: c.x + ((n.x + n.w) - c.x) / 2 }); i++;
          } else merged.push(c);
        }
        out.push({ page, y: l.y, text: l.text, cells: merged });
      }
    });
    return out;
  },
  _amountOf(s) { const v = Acc.parseAmount(String(s || '').replace(/[€]/g, '')); return (v != null && /\d/.test(String(s))) ? v : null; },
  bankFromPositions(pagesWords) {
    // Reconstruction par page : en-tête propre à chaque page (jamais un index global),
    // colonnes par INTERVAILLES (frontières entre ancres), date cherchée dans les
    // premières cellules, lignes de continuation rattachées à l'opération précédente,
    // aucun écrasement de montant, affectation ambiguë signalée « à vérifier ».
    if (!pagesWords || !pagesWords.some(w => w && w.length)) return null;
    const rows = Acc.positionRows(pagesWords);
    if (!rows.length) return null;
    const dateRe = /^\d{1,2}[\\/.\-]\d{1,2}/;
    const tx = [];
    let anchors = null, cur = null, ended = false; const meta = { opening: null, closing: null };
    const zonesOf = (a) => {
      const cols = Object.entries(a).sort((x, y) => x[1] - y[1]);
      return cols.map(([k, xc], i) => ({
        k, xc,
        lo: i === 0 ? xc - ((cols[1] ? cols[1][1] : xc + 0.1) - xc) / 2 : (cols[i - 1][1] + xc) / 2,
        hi: i === cols.length - 1 ? xc + (xc - (cols[i - 1] ? cols[i - 1][1] : xc - 0.1)) / 2 : (xc + cols[i + 1][1]) / 2
      }));
    };
    const assign = (target, cell, amt, labelCells) => {
      const zones = zonesOf(anchors);
      const z = zones.find(z2 => cell.xc >= z2.lo && cell.xc < z2.hi);
      if (!z) {
        if ((target.debit != null || target.credit != null) && target.balance == null) { target.balance = amt; target.status = 'a-verifier'; target.confidence = Math.min(target.confidence, 50); target.source += ' · colonne droite sans en-tête : solde supposé, à vérifier'; }
        else labelCells.push(cell.t);
        return;
      }
      const nearBorder = Math.min(Math.abs(cell.xc - z.lo), Math.abs(cell.xc - z.hi)) < 0.02;
      const col = z.k;
      if (target[col] != null) {
        if (col !== 'balance' && target.balance == null) { target.balance = amt; target.status = 'a-verifier'; target.source += ' · second montant dans la colonne ' + col + ' : reporté en solde, à vérifier'; }
        else labelCells.push(cell.t);
        return;
      }
      // V2.21 (R9) — un montant à cheval sur les colonnes débit/crédit ne doit pas être
      // affecté à un sens deviné : on le laisse non affecté et on exige une vérification.
      // La valeur reste lisible dans le texte OCR de l'opération ; aucune écriture n'est proposée.
      if (nearBorder && col !== 'balance') {
        target.status = 'a-verifier'; target.confidence = Math.min(target.confidence, 45);
        target.source += ' · montant ambigu (frontière débit/crédit) : non affecté, à vérifier (' + cell.t + ')';
        return;
      }
      target[col] = col === 'balance' ? amt : Math.abs(amt);
      if (nearBorder) { target.status = 'a-verifier'; target.confidence = Math.min(target.confidence, 45); target.source += ' · colonne ambiguë (montant entre deux colonnes)'; }
    };
    let lastPage = -1;
    for (const r of rows) {
      if (r.page !== lastPage) { lastPage = r.page; ended = false; }
      const low = r.text.toLowerCase();
      if (/débit|debit/.test(low) && /crédit|credit/.test(low)) {
        const a = {};
        for (const c of r.cells) { const lt = c.t.toLowerCase(); if (a.debit == null && /^(?:débit|debit)s?$/.test(lt.replace(/[^a-zéû]/g, ''))) a.debit = c.xc; if (a.credit == null && /^(?:crédit|credit)s?$/.test(lt.replace(/[^a-zéû]/g, ''))) a.credit = c.xc; if (a.balance == null && /^(?:solde|balance)$/.test(lt.replace(/[^a-z]/g, ''))) a.balance = c.xc; }
        if (a.debit != null && a.credit != null) { anchors = a; continue; }
      }
      if (!anchors) continue;
      // V2.22 — la date doit occuper une cellule de GAUCHE (xc < 0,45) : exclut les numéros de page en zone droite.
      const dateIdx = r.cells.findIndex((c, idx) => idx < 3 && dateRe.test(c.t) && c.xc < 0.45);
      if (dateIdx < 0) {
        // V2.22 — ne jamais transformer en opération : les lignes de solde BNP ('SOLDE C REDITEUR AU',
        // glyphes parfois espacés) et les pieds de page de pagination ('Page 1/4') à l'allure de date.
        const compactRow = r.text.toLowerCase().replace(/\s+/g, '');
        // Relevés anglo-mauriciens : « Opening Balance » / « Closing Balance » portent le solde, ne sont pas des opérations,
        // et ce qui suit « Closing Balance » (avis légal, pied de page) n'appartient à aucune opération.
        const balCell = r.cells.slice().reverse().find(c => Acc._amountOf(c.t) != null && /[.,]\d{2}$/.test(c.t));
        if (/^openingbalance|^balancebroughtforward/.test(compactRow)) { if (balCell && meta.opening == null) meta.opening = Acc._amountOf(balCell.t); cur = null; continue; }
        if (/^closingbalance|^balancecarriedforward/.test(compactRow)) { if (balCell) meta.closing = Acc._amountOf(balCell.t); cur = null; ended = true; continue; }
        if (ended) continue;
        if (/totaldesop[eé]rations|nouveausolde|anciensolde|soldecrediteurau|soldedebiteurau|page\d{1,3}\/\d{1,3}/.test(compactRow)) { cur = null; continue; }
        // V2.22 — une ligne sans date ne peut pas se rattacher à une opération d'une AUTRE page :
        // les en-têtes de page (banque, titre, colonnes) ne doivent pas pollir le dernier libellé.
        if (cur && r.page !== cur.page) { cur = null; continue; }
        // Ligne de continuation : elle appartient à l'opération précédente (libellé multi-ligne).
        if (cur) {
          const labelCells = [];
          for (const c of r.cells) {
            const amt = /[.,]\d{2}/.test(c.t) ? Acc._amountOf(c.t) : null;
            if (amt == null) { if (/[0-9A-Za-zÀ-ÿ]/.test(c.t)) labelCells.push(c.t); }
            else if (cur.debit == null && cur.credit == null) assign(cur, c, amt, labelCells);
            else if (cur.balance == null) cur.balance = amt;
            else labelCells.push(c.t);
          }
          cur.label = (cur.label + ' ' + labelCells.join(' ')).replace(/\s{2,}/g, ' ').trim();
        }
        continue;
      }
      const labelCells = [];
      cur = { date: r.cells[dateIdx].t, valueDate: null, label: '', reference: dateIdx > 0 ? r.cells.slice(0, dateIdx).map(c => c.t).join(' ') : null, debit: null, credit: null, balance: null, page: r.page, confidence: 78, status: 'reconnu', source: 'positions OCR (colonnes par intervalles)' };
      tx.push(cur);
      let skippedValueDate = false;
      for (const c of r.cells.slice(dateIdx + 1)) {
        if (!skippedValueDate && cur.valueDate == null && dateRe.test(c.t)) { cur.valueDate = c.t; skippedValueDate = true; continue; }
        const amt = Acc._amountOf(c.t);
        if (amt == null) { if (/[0-9A-Za-zÀ-ÿ]/.test(c.t)) labelCells.push(c.t); continue; }
        assign(cur, c, amt, labelCells);
      }
      cur.label = labelCells.join(' ').trim() || Acc.NR;
    }
    for (const x of tx) if (!x.label) x.label = Acc.NR;
    if (tx.length) tx.meta = meta;
    return tx.length ? tx : null;
  },
  financialFromPositions(pagesWords) {
    const rows = Acc.positionRows(pagesWords);
    if (!rows.length) return null;
    let anchors = null, headerIdx = -1;
    rows.forEach((r, i) => {
      const years = r.cells.filter(c => /^(19|20)\d{2}$/.test(c.t) || /^n(-|−)?1$/i.test(c.t.replace(/\s/g, '')));
      if (years.length >= 2) {
        const sorted = years.slice().sort((a, b) => a.xc - b.xc);
        // L'en-tête décide : la colonne de gauche est celle imprimée en premier (souvent N, parfois N-1)
        const leftIsN1 = /n(-|−)?1/i.test(sorted[0].t) || (sorted[1] && /^(19|20)\d{2}$/.test(sorted[0].t) && /^(19|20)\d{2}$/.test(sorted[1].t) && Number(sorted[0].t) < Number(sorted[1].t));
        anchors = leftIsN1 ? { n1: sorted[0].xc, n: sorted[sorted.length - 1].xc } : { n: sorted[0].xc, n1: sorted[sorted.length - 1].xc };
        headerIdx = i;
      }
    });
    if (!anchors) return null;
    const out = [];
    let section = 'actif';
    rows.forEach((r, i) => {
      if (i <= headerIdx) return;
      const low = r.text.toLowerCase();
      if (/^actif/.test(low)) section = 'actif'; else if (/^passif|capitaux/.test(low)) section = 'passif';
      else if (/charges/.test(low) && !/sociales/.test(low)) section = 'charges'; else if (/produits/.test(low)) section = 'produits';
      let amountN = null, amountN1 = null; const labelCells = [];
      for (const c of r.cells) {
        const amt = Acc._amountOf(c.t);
        if (amt == null) { labelCells.push(c.t); continue; }
        const dN = Math.abs(anchors.n - c.xc), dN1 = Math.abs(anchors.n1 - c.xc);
        if (Math.min(dN, dN1) <= 0.18) { if (dN <= dN1) amountN = amt; else amountN1 = amt; } else labelCells.push(c.t);
      }
      const label = labelCells.join(' ').replace(/\\b\d{3,6}\\b/, '').trim();
      if ((amountN == null && amountN1 == null) || label.length < 2) return;
      const acctM = r.text.match(/\\b(\d{3,6})\\b/);
      const isResult = /^(résultat|resultat)/i.test(label);
      out.push({ section: isResult ? 'resultat' : section, account: acctM ? acctM[1] : '', label, amountN, amountN1, isTotal: /^total/i.test(label) || isResult, confidence: 72, source: 'positions OCR (colonnes en-tête)' });
    });
    return out.length ? out : null;
  },
  extractExpenses(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const cats = [[/train|sncf|taxi|avion|transport|péage|peage|parking/i, 'Transport'], [/hôtel|hotel|hébergement|hebergement|nuit/i, 'Hébergement'], [/restaurant|repas|déjeuner|dejeuner|dîner/i, 'Repas'], [/carburant|essence|gasoil|diesel/i, 'Carburant'], [/fourniture|bureau|logiciel|abonnement/i, 'Fournitures']];
    const amountRe = /-?\(?[\d]{1,3}(?:[ \u00a0\u202f][\d]{3})*(?:[.,]\d{2})\)?|-?\d+(?:[.,]\d{2})/g;
    const rows = [];
    for (const l of lines) {
      if (/^total|note de frais|salarié|date|libellé/i.test(l)) continue;
      const amounts = [...l.matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null);
      if (!amounts.length) continue;
      const dm = l.match(/^(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\s+/);
      let label = l.replace(amountRe, ' ').replace(/^(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\s+/, '').replace(/\s{2,}/g, ' ').trim();
      if (!label || label.length < 2) continue;
      const cat = (cats.find(([re]) => re.test(label)) || [])[1] || 'Divers';
      rows.push({ date: dm ? dm[1] : '', label, category: cat, amount: amounts[amounts.length - 1], vat: amounts.length >= 2 ? amounts[amounts.length - 2] : null, confidence: 60 });
    }
    const total = (() => { const m = t.match(/total[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i); return m ? Acc.parseAmount(m[1]) : null; })();
    const sum = Acc.sum(rows, r => r.amount || 0);
    const controls = [];
    if (total != null && rows.length) controls.push({ label: 'Somme des justificatifs vs total de la note', ok: Acc.near(sum, total, 0.05), detail: `Justificatifs reconnus : ${sum} · Total reconnu : ${total}`, recalculated: sum });
    const F = (v, c) => ({ value: v == null || v === '' ? Acc.NR : v, confidence: v == null || v === '' ? 0 : c, page: 0, zone: null, status: v ? 'reconnu' : 'non-reconnu' });
    const fields = { employee: F((t.match(/(?:salarié|collaborateur|nom)\s*[:\-]\s*(.+)/i) || [])[1] || '', 75), expenseTotal: F(total != null ? String(total) : '', 85), expenseCount: F(rows.length ? String(rows.length) : '', 90), currency: F(/€|EUR/.test(t) ? 'EUR' : '', 80) };
    return { docType: 'note_frais', kind: 'expenses', fields, expenseRows: rows, controls, disclaimer: "Note de frais reconnue localement : catégories proposées par mots-clés, à vérifier avant remboursement." };
  },
  journalEntries(data, docMeta = {}) {
    // Écritures PROPOSÉES depuis le plan comptable et les règles du dossier (PCG par
    // défaut, entièrement configurables dans l'espace Pré-comptabilité). Aucun compte
    // n'est figé dans la logique : seuls les défauts le sont, et ils sont modifiables.
    const R = Precompta.rules();
    const num = (k) => { const f = (data.fields || {})[k]; const n = f ? Acc.parseAmount(f.value) : null; return n; };
    const ht = num('totalHT'), vat = num('vatAmount'), ttc = num('totalTTC');
    if (ht == null || ttc == null) return null;
    if (vat == null && !Acc.near(ttc, ht, 0.01)) return null; // TVA absente et HT != TTC : on n'invente pas de TVA
    const vatAmt = vat != null ? vat : 0;
    const date = (data.fields.issueDate && data.fields.issueDate.value !== Acc.NR) ? data.fields.issueDate.value : '';
    const party = (data.fields.supplier && data.fields.supplier.value !== Acc.NR) ? data.fields.supplier.value : 'Non reconnu';
    const piece = (data.fields.invoiceNumber && data.fields.invoiceNumber.value !== Acc.NR) ? data.fields.invoiceNumber.value : '';
    const source = docMeta && docMeta.name ? docMeta.name : 'Document source non identifié';
    const isSale = data.docType === 'facture_vente';
    const isAvoir = data.docType === 'avoir';
    const sign = ttc < 0 ? -1 : 1;
    const A = (n) => Acc.r2(Math.abs(n) * sign);
    const base = { date, piece, tiers: party, source, status: 'proposée (non validée)' };
    const vatLines = (acct, isDebit) => {
      if (Array.isArray(data.vat) && data.vat.length > 1) return data.vat.map(v => ({ ...base, journal: isSale ? R.journalVente : R.journalAchat, account: acct, label: Precompta.accountLabel(acct) + ' ' + v.rate + ' %', debit: isDebit ? A(v.amount) : 0, credit: isDebit ? 0 : A(v.amount) }));
      return vatAmt ? [{ ...base, journal: isSale ? R.journalVente : R.journalAchat, account: acct, label: Precompta.accountLabel(acct), debit: isDebit ? A(vatAmt) : 0, credit: isDebit ? 0 : A(vatAmt) }] : [];
    };
    const rows = isSale ? [
      { ...base, journal: R.journalVente, account: R.client, label: Precompta.accountLabel(R.client) + ' — ' + party, debit: A(ttc), credit: 0 },
      { ...base, journal: R.journalVente, account: R.venteProduit, label: Precompta.accountLabel(R.venteProduit), debit: 0, credit: A(ht) },
      ...vatLines(R.venteTva, false)
    ] : [
      { ...base, journal: R.journalAchat, account: R.achatCharge, label: Precompta.accountLabel(R.achatCharge), debit: A(ht), credit: 0 },
      ...vatLines(R.achatTva, true),
      { ...base, journal: R.journalAchat, account: R.fournisseur, label: Precompta.accountLabel(R.fournisseur) + ' — ' + party, debit: 0, credit: A(ttc) }
    ];
    if (isAvoir) for (const r of rows) { const d = r.debit; r.debit = r.credit; r.credit = d; r.label = 'Avoir — ' + r.label; }
    const sd = Acc.sum(rows, r => r.debit), sc = Acc.sum(rows, r => r.credit);
    const allowed = Precompta.vatRates();
    let needsHuman = null;
    if (Array.isArray(data.vat) && data.vat.some(v => !allowed.includes(v.rate))) needsHuman = 'taux de TVA hors liste paramétrée (' + data.vat.map(v => v.rate).join(', ') + ' %) — régime et déductibilité à valider par le comptable';
    else if (!vatAmt && ht === ttc) needsHuman = 'facture sans TVA reconnue — vérifier le régime (franchise, exonération, autoliquidation) avant validation';
    else if (Array.isArray(data.vat) && data.vat.length > 1) needsHuman = 'plusieurs taux de TVA : la ventilation du HT par taux n’est pas reconnue — à compléter par le comptable';
    const accList = [...new Set(rows.map(r => r.account))].join('/');
    return { rows, balanced: Acc.near(sd, sc, 0.01), totalDebit: sd, totalCredit: sc, needsHuman,
      warning: 'Écriture PROPOSÉE et ' + (Acc.near(sd, sc, 0.01) ? 'équilibrée' : 'DÉSÉQUILIBRÉE') + ' — un équilibre arithmétique ne signifie pas validée par un comptable. Comptes (' + accList + ') issus du plan comptable configurable, à adapter au plan comptable du dossier et à valider explicitement avant tout import.' };
  },
  extractBank(text, pagesWords) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const F = (value, confidence) => ({ value: value == null || value === '' ? Acc.NR : value, confidence: value == null || value === '' ? 0 : confidence, page: 0, zone: value ? Acc.findZone(pagesWords, value) : null, status: value ? 'reconnu' : 'non-reconnu' });
    const labeled = (re) => { for (const l of lines) { const m = l.match(re); if (m && m[1]) return m[1].trim(); } return ''; };
    const moneyAfter = (re) => { const m = t.match(re); return m ? Acc.parseAmount(m[1]) : null; };
    // IBAN : d'abord un candidat dont la clé de contrôle (mod 97) est valide — tous pays, y compris
    // l'IBAN mauricien de 30 caractères — puis, à défaut, l'ancienne détection par forme.
    const ibanValid = (() => {
      const mod97 = (s) => { const r = s.slice(4) + s.slice(0, 4); let rem = 0; for (const ch of r) { const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55); for (const d of v) rem = (rem * 10 + +d) % 97; } return rem; };
      for (const m of t.matchAll(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{11,34}\b/g)) {
        const cand = m[0].replace(/\s/g, '');
        for (let len = Math.min(34, cand.length); len >= 15; len--) { const c = cand.slice(0, len); if (mod97(c) === 1) return c; }
      }
      return '';
    })();
    const ibanM = ibanValid ? null : t.match(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?\d{1,3})?\b/);
    const iban = ibanValid || (ibanM ? ibanM[0].replace(/\s/g, '') : '');
    const opening0 = moneyAfter(/solde\s*(?:initial|précédent|precedent|d['’]ouverture|de départ)[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i) ?? moneyAfter(/opening\s+balance[^-\d\n]*(-?\d[\d,]*\.\d{2})/i);
    const closing0 = moneyAfter(/(?:nouveau\s*solde|solde\s*final|solde\s*(?:au|de clôture|de cloture))[^-\d\n]*(-?[\d ]+(?:[.,]\d{2})?)/i) ?? moneyAfter(/closing\s+balance[^-\d\n]*(-?\d[\d,]*\.\d{2})/i);
    const currency = (t.match(/\bcurrency\s*[:\-]?\s*([A-Z]{3})\b/i) || [])[1]?.toUpperCase() || (/€|EUR/.test(t) ? 'EUR' : (/\bMUR\b|\bRs\b/.test(t) ? 'MUR' : (/\$|USD/.test(t) ? 'USD' : '')));
    const creditWords = /vir\s*reçu|vir\s*recu|crédit|credit|remise|salaire|remboursement|versement reçu|encaissement|d[ée]p[ôo]t|esp[èe]ces/i;
    const debitWords = /\bcb\b|carte|prlv|prélèvement|prelevement|vir\s*émis|vir\s*emis|paiement|retrait|chèque|cheque|frais|facture\s*n|loyer/i;
    const amountRe = /-?\(?\d{1,3}(?:,\d{3})+\.\d{2}\)?|-?\(?[\d]{1,3}(?:[ \u00a0\u202f][\d]{3})*(?:[.,]\d{2})\)?|-?\d+(?:[.,]\d{2})/g;
    const lastAmountOfLine = (re) => { for (let li = 0; li < lines.length; li++) { if (!re.test(lines[li])) continue; for (const cand of [lines[li], lines[li + 1] || '']) { const clean = cand.replace(/\d{1,2}[.\/]\d{1,2}[.\/]\d{2,4}/g, ' '); const ms = [...clean.matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null); if (ms.length) return ms[ms.length - 1]; } } return null; };
    // V2.22 — BNP et variantes : même libellé 'SOLDE CREDITEUR/DEBITEUR AU <date> <montant>' en
    // tête et en fin de relevé. Première occurrence = ouverture, dernière = clôture ; un solde
    // débiteur est négatif. Les dates intercalaires sont neutralisées avant extraction du montant.
    const bnpBal = (() => {
      // Texte compacté : certains PDF fragmentent les glyphes ('SOLDE C REDITEUR AU').
      const isBnp = (l) => { const c = l.toLowerCase().replace(/\s+/g, ''); return /soldecrediteurau|soldedebiteurau/.test(c); };
      const idxs = lines.map((l, i) => isBnp(l) ? i : -1).filter(i => i >= 0);
      if (!idxs.length) return { open: null, close: null };
      const amtAt = (i) => {
        // Conservateur : le montant doit être sur la MEME ligne que le libellé (jamais récupéré
        // sur une ligne voisine). On analyse les tokens situés APRÈS le mot-clé 'AU' : ils ne
        // peuvent contenir qu'une date, des fragments numériques de milliers et, en fin, une devise.
        // Tout autre texte alphabétique (référence, libellé mêlé aux chiffres) rend la ligne
        // ambiguë -> null : aucune valeur n'est inventée.
        const line = lines[i];
        const isDeb = /soldedebiteurau/.test(line.toLowerCase().replace(/\s+/g, ''));
        const toksAll = line.split(/\s+/).filter(Boolean);
        const auIdx = toksAll.findIndex(t => /^au$/i.test(t));
        if (auIdx < 0) return null;
        // Dates admises : JJ.MM.AA(AA), JJ/MM/AAAA, ISO AAAA-MM-JJ.
        const dateTok = /^\d{1,4}[.\/-]\d{1,2}(?:[.\/-]\d{2,4})?$/;
        let tail = toksAll.slice(auIdx + 1).filter(t => !dateTok.test(t));
        // Une devise strictement terminale est admise (EUR/USD/E/€/$) ; tout autre mot alpha rend la ligne ambiguë.
        if (tail.length && /^(EUR|USD|E|\u20AC|\$)$/i.test(tail[tail.length - 1])) tail = tail.slice(0, -1);
        if (tail.some(t => /[A-Za-zÀ-ÿ]/.test(t))) return null;
        const decs = tail.filter(t => /[.,]\d{2}$/.test(t));
        const ints = tail.filter(t => !/[.,]\d{2}$/.test(t) && /^-?\d+$/.test(t));
        if (decs.length !== 1) return null; // zéro ou plusieurs montants décimaux : non reconnu
        // Fragments de milliers acceptés uniquement selon deux structures sûres :
        //  (a) glyphes fragmentés : au plus deux fragments d'un seul chiffre (ex. '3 3 88,42') ;
        //  (b) groupement français canonique : un premier groupe de 1-3 chiffres puis des
        //      groupes d'exactement 3 chiffres (ex. '12 345 678,90', '1 234,56').
        // Tout autre empilement (numéro de référence, groupes de longueurs mélangées) est rejeté.
        const allSingle = ints.length > 0 && ints.length <= 2 && ints.every(t => /^-?\d$/.test(t));
        const canonical = ints.length > 0 && ints[0].replace('-', '').length <= 3 && ints.slice(1).every(t => /^\d{3}$/.test(t));
        if (ints.length && !allSingle && !canonical) return null;
        const v = Acc.parseAmount(ints.join('') + ' ' + decs[0]);
        if (v == null) return null;
        return isDeb ? -Math.abs(v) : Math.abs(v);
      };
      return { open: amtAt(idxs[0]), close: amtAt(idxs[idxs.length - 1]) };
    })();
    const posMeta = (Acc.bankFromPositions(pagesWords) || {}).meta || {};
    const opening = lastAmountOfLine(/ancien\s+solde|solde\s*(?:initial|précédent|precedent|d['’]ouverture|de départ)/i) ?? opening0 ?? bnpBal.open ?? (posMeta.opening ?? null);
    const closing = lastAmountOfLine(/nouveau\s+solde|solde\s*(?:final|de clôture|de cloture)/i) ?? closing0 ?? bnpBal.close ?? (posMeta.closing ?? null);
    const printedTotals = (() => { for (const l of lines) { if (/total\s+des\s+op[eé]rations/i.test(l)) { const ms = [...l.matchAll(amountRe)].map(m => Acc.parseAmount(m[0])).filter(x => x != null); if (ms.length >= 2) return { debit: ms[ms.length - 2], credit: ms[ms.length - 1] }; } } return null; })();
    const transactions = [];
    // Regroupement préalable : une opération peut s'étaler sur plusieurs lignes
    // (libellé multi-ligne). Les lignes sans date qui suivent une opération lui
    // sont rattachées au lieu d'être perdues.
    const isTotalLine = (l) => /^(?:solde|total|nouveau solde)\b/i.test(l) || /(solde|total)\s*(initial|final|d['’]ouverture|de cl[oô]ture|pr[ée]c[ée]dent)/i.test(l);
    // V2.24 (R11) — les marqueurs de pagination du texte assemblé (« — Page N — »,
    // ajoutés par docRunOcr/editorOcr) portent la véritable origine. En l'absence de
    // géométrie, c'est la seule source fiable : on suit la page courante (base 0).
    const PAGE_MARK_RE = /^\s*[—–-]\s*Page\s+(\d{1,3})\s*[—–-]?\s*$/i;
    const rawOps = []; let curOp = null; let currentPage = null;
    for (const l of lines) {
      const pm = l.match(PAGE_MARK_RE);
      if (pm) { currentPage = parseInt(pm[1], 10) - 1; curOp = null; continue; }
      const dm = l.match(/^(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\s+(?:(\d{1,2}[\/.\-]\d{1,2}(?:[\/.\-]\d{2,4})?)\s+)?(.+)$/);
      if (dm) { curOp = { date: dm[1], valueDate: dm[2] || null, parts: [dm[3]], page: currentPage }; rawOps.push(curOp); continue; }
      if (!curOp) continue;
      if (isTotalLine(l) || /^(iban|bic|swift|titulaire|banque|relevé|extrait|page\s+\d)/i.test(l)) { curOp = null; continue; }
      if (/^(date|libellé|opération|operation)\b/i.test(l) && /(débit|crédit|libellé|montant|solde)/i.test(l)) continue;
      curOp.parts.push(l);
    }
    for (const op of rawOps) {
      const rest = op.parts.join(' ');
      const matches = [...rest.matchAll(amountRe)].map(m => ({ raw: m[0], start: m.index, end: m.index + m[0].length, v: Acc.parseAmount(m[0]) })).filter(x => x.v != null);
      if (!matches.length) continue;
      // Choix du montant d'opération et du solde : JAMAIS « avant-dernier par défaut »
      // sans contrôle. Si un nombre est suivi de texte dans le libellé, il appartient
      // au libellé ; le dernier nombre peut être un solde seulement s'il suit le montant.
      let amountM = null, balanceM = null;
      if (matches.length >= 2) {
        const last = matches[matches.length - 1], prev = matches[matches.length - 2];
        const between = rest.slice(prev.end, last.start).trim();
        if (matches.length === 2 && between.length > 0) { amountM = last; }
        else { amountM = prev; balanceM = last; }
      } else amountM = matches[0];
      const amount = amountM.v, balance = balanceM ? balanceM.v : null;
      let label = rest;
      for (const m of [balanceM, amountM]) if (m) label = label.slice(0, m.start) + ' ' + label.slice(m.end);
      label = label.replace(/[¨þ]/g, ' ').replace(/\s{2,}/g, ' ').replace(/[-–—|:]+$/, '').trim();
      const refM = rest.match(/(?:réf\.?|ref\.?|référence)\s*[:#]?\s*([A-Z0-9\-\/]{3,30})/i);
      const refEmb = !refM ? rest.match(/\b(FR\d{2}ZZZ\d{6,}|[A-Z]{1,4}\d{2,}-[A-Z0-9-]{4,}|\d{7,})\b/) : null;
      let debit = null, credit = null, conf = 70, status = 'reconnu';
      const signed = /-\s?[\d]/.test(rest) || /\([\d ]+[.,]\d{2}\)/.test(rest);
      if (signed || debitWords.test(label)) debit = Math.abs(amount);
      else if (creditWords.test(label) || /\+\s?[\d]/.test(rest)) credit = Math.abs(amount);
      else { status = 'a-verifier'; conf = 40; }
      const normDate = (d) => { const pr = d.replace(/[.\-]/g, '/').split('/'); if (pr.length === 3 && pr[2].length === 2) pr[2] = '20' + pr[2]; return pr.join('/'); };
      // V2.24 (R11) — origine de page : marqueur textuel certain d'abord, puis une seule
      // page physique (certitude structurelle), puis findZone sur la géométrie (héritage),
      // enfin null si rien ne peut être démontré : jamais de fausse certitude (page 0 forcée).
      let txPage = op.page;
      if (txPage == null && Array.isArray(pagesWords)) {
        if (pagesWords.length === 1) txPage = 0;
        else if (pagesWords.some(w => w && w.length)) { const z = Acc.findZone(pagesWords, label || Acc.NR); if (z) txPage = z.page; }
      }
      const txo = { date: normDate(op.date), valueDate: op.valueDate ? normDate(op.valueDate) : null, label: label || Acc.NR, reference: refM ? refM[1] : (refEmb ? refEmb[1] : null), debit, credit, balance, page: txPage, confidence: conf, status };
      transactions.push(txo);
    }
    const posTx = Acc.bankFromPositions(pagesWords);
    if (posTx && posTx.length) {
      // Fusion (jamais de remplacement perdant) : les positions priment quand elles
      // couvrent au moins autant d'opérations ; sinon on ajoute celles du texte
      // absentes des positions (même date + même montant).
      if (!transactions.length || posTx.length >= transactions.length) { transactions.length = 0; transactions.push(...posTx); }
      else {
        const key = (x) => x.date + '|' + (x.debit ?? x.credit ?? x.balance ?? '');
        const seen = new Set(posTx.map(key));
        transactions.push(...posTx);
        // les opérations texte déjà couvertes par les positions sont retirées au profit des positions
        for (let i = transactions.length - posTx.length - 1; i >= 0; i--) if (seen.has(key(transactions[i]))) transactions.splice(i, 1);
      }
    }
    // doublons potentiels : même date + même libellé + même montant
    const seen = new Map(); const duplicates = [];
    transactions.forEach((tx, i) => {
      const key = [tx.date, Acc._norm(tx.label), tx.debit ?? tx.credit ?? ''].join('|');
      if (seen.has(key)) { duplicates.push({ index: i, with: seen.get(key) }); tx.duplicate = true; }
      else seen.set(key, i);
    });
    const sumC = Acc.sum(transactions, x => x.credit || 0);
    const sumD = Acc.sum(transactions, x => x.debit || 0);
    const unknown = transactions.filter(x => x.status === 'a-verifier').length;
    const controls = [];
    if (opening != null && closing != null) {
      const calc = Acc.sum([opening, sumC, -sumD]);
      controls.push({ label: 'Solde d\'ouverture + crédits − débits = clôture', ok: unknown === 0 && Acc.near(calc, closing, 0.05), detail: `Ouverture ${opening} + crédits ${Acc.r2(sumC)} − débits ${Acc.r2(sumD)} = ${calc} · Clôture reconnue : ${closing}` + (unknown ? ` · ${unknown} opération(s) sans sens déterminé exclue(s) du calcul` : ''), recalculated: calc });
    }
    if (opening == null || closing == null) controls.push(Acc.ctl('Solde d\'ouverture + crédits − débits = clôture', 'impossible', `Solde d'ouverture : ${opening == null ? 'non reconnu' : opening} · Solde de clôture : ${closing == null ? 'non reconnu' : closing} : aucune comparaison effectuée.`));
    if (!transactions.length) controls.push(Acc.ctl('Transactions présentes', 'impossible', 'Aucune opération reconnue : relevé non vérifiable.'));
    const lastBal = [...transactions].reverse().find(x => x.balance != null);
    if (lastBal && closing != null) controls.push({ label: 'Dernier solde de ligne = clôture', ok: Acc.near(lastBal.balance, closing, 0.05), detail: `Dernier solde reconnu : ${lastBal.balance} · Clôture : ${closing}`, recalculated: lastBal.balance });
    const withBal = transactions.filter(x => x.balance != null);
    if (withBal.length >= 2) {
      let steps = 0, breaks = 0;
      for (let i = 1; i < withBal.length; i++) {
        const prev = withBal[i - 1], x = withBal[i];
        if (x.debit == null && x.credit == null) continue;
        const expected = Acc.sum([prev.balance, x.credit || 0, -(x.debit || 0)]);
        steps++; if (!Acc.near(expected, x.balance, 0.05)) breaks++;
      }
      if (steps) controls.push(Acc.ctl('Cohérence des soldes ligne à ligne', breaks ? 'ecart' : 'conforme', breaks ? breaks + ' rupture(s) de solde sur ' + steps + ' enchaînement(s) vérifié(s) : un montant, un sens ou un solde est probablement mal lu.' : steps + ' enchaînement(s) de solde vérifié(s) sans rupture (solde précédent + crédit − débit = solde de la ligne).'));
    }
    if (printedTotals) controls.push(Acc.ctl('Totaux imprimés du relevé vs opérations extraites', (Acc.near(sumD, printedTotals.debit, 0.05) && Acc.near(sumC, printedTotals.credit, 0.05)) ? 'conforme' : 'ecart', 'Imprimé : débits ' + printedTotals.debit + ' · crédits ' + printedTotals.credit + ' — Extrait : débits ' + Acc.r2(sumD) + ' · crédits ' + Acc.r2(sumC) + (Math.abs(sumD - printedTotals.debit) > 0.05 || Math.abs(sumC - printedTotals.credit) > 0.05 ? ' : des opérations manquent ou des montants/sens sont erronés.' : '')));
    if (duplicates.length) controls.push({ label: 'Doublons potentiels', ok: false, detail: duplicates.length + ' opération(s) avec même date, libellé et montant : signalées, jamais supprimées automatiquement.', recalculated: null });
    if (unknown) controls.push({ label: 'Opérations à vérifier', ok: false, detail: unknown + ' opération(s) sans sens (débit/crédit) déterminé : à classer manuellement.', recalculated: null });
    const acctNum = (t.match(/compte\s*(?:courant\s*)?n°\s*(\d[\d ]{5,}\d)/i) || t.match(/account\s*number\s*[:\-]?\s*(\d{6,})/i) || [])[1] || '';
    const holderLine = lines.find(l => /compte\s+courant/i.test(l) && / - /.test(l));
    const knownBank = (t.match(/(Crédit Agricole|Credit Agricole|BNP Paribas|Société Générale|Societe Generale|Banque Populaire|Caisse d['’]Epargne|Crédit Mutuel|Credit Mutuel|La Banque Postale|LCL|Qonto|Boursorama|The Mauritius Commercial Bank|Mauritius Commercial Bank|MauBank|SBM Bank|Absa Bank|Bank One|Standard Bank|HSBC|Barclays)/i) || [])[1] || '';
    const fields = {
      bank: F(knownBank || labeled(/(?:banque|établissement|etablissement)\s*[:\-]\s*(.+)$/i), 75),
      holder: F(labeled(/(?:titulaire|nom du compte|compte de)\s*[:\-]\s*(.+)$/i) || ((lines.slice(0, 15).find(l => /^(?:MR|MRS|MS|MISS|DR|M\.|MME)\s+[A-ZÀ-Ý'-]+(?![a-zà-ÿ])(?:\s+[A-ZÀ-Ý'-]+(?![a-zà-ÿ])){1,5}/.test(l) && !/\d{2}[\/.]\d{2}/.test(l.slice(0, 12))) || '').match(/^(?:MR|MRS|MS|MISS|DR|M\.|MME)\s+[A-ZÀ-Ý'-]+(?![a-zà-ÿ])(?:\s+[A-ZÀ-Ý'-]+(?![a-zà-ÿ])){1,5}/) || [''])[0], 70),
      iban: F(iban, 90), bic: F(labeled(/\b(?:bic|swift(?:\s*code)?)\s*[:\-]?\s*([A-Z]{6}[A-Z0-9]{2,5})/i), 85),
      openingBalance: F(opening != null ? String(opening) : '', 85), closingBalance: F(closing != null ? String(closing) : '', 85),
      currency: F(currency, 80),
      accountNumber: F(acctNum.replace(/\s/g, ''), 85),
      holder2: F(holderLine ? holderLine.split(/\s+-\s+\s*Compte/i)[0].trim() : '', 70),
      period: { value: transactions.length ? transactions[0].date + ' → ' + transactions[transactions.length - 1].date : Acc.NR, confidence: transactions.length ? 60 : 0, page: 0, zone: null, status: transactions.length ? 'calcule' : 'non-reconnu' }
    };
    Acc._finishControls(controls); // V2.22 : statut explicite sur tous les contrôles (y compris les contrôles bruts)
    return { docType: 'releve_bancaire', kind: 'bank', fields, transactions, duplicates, controls,
      totals: { credit: Acc.r2(sumC), debit: Acc.r2(sumD), count: transactions.length },
      disclaimer: "Relevé reconnu localement. Contrôles de cohérence uniquement : ceci n'est pas un rapprochement bancaire complet (aucune comparaison avec des écritures comptables)." };
  },
  /* Propositions de comptes pour un relevé bancaire (V2.16) : journal BQ du dossier,
     compte banque 512 configurable (JAMAIS confondu avec l'IBAN), contrepartie par
     règles configurables + apprentissage des corrections validées. Inconnu = en
     attente, jamais d'affectation inventée. */
  bankProposals(data) {
    const R = Precompta.rules(); const chart = Precompta.chart(); const rules = Precompta.bankRules(); const learnedRules = Precompta.learnedRules();
    const acctOf = (num) => chart.find(a => a.num === String(num)) || null;
    const fmtA = (num) => { const a = acctOf(num); return a ? num + ' — ' + a.label : num + ' (absent du plan du dossier : à créer ou corriger)'; };
    const txs = data.transactions || [];
    const benef = txs.map(tx => Precompta.beneficiaryTokens(tx.label || ''));
    const sensOf = (tx) => tx.debit != null ? 'sortie' : (tx.credit != null ? 'entree' : null);
    // V2.18 — Appariement bénéficiaire + SENS + NATURE. La nature stockée dans la
    // règle est désormais réellement comparée à celle de l'opération :
    // natures connues différentes = règle INCOMPATIBLE (jamais appliquée) ;
    // nature de l'opération inconnue face à une règle typée (ou compte sensible
    // 421/425/467 sans nature établie) = SUGGESTION à confirmer, pas d'automatisme.
    // Une règle d'un autre dossier comptable (journal/banque différents) est ignorée.
    const dossierId = (R.journalBanque || 'BQ') + '/' + R.banque;
    const SENSITIVE = /^(421|425|467)/;
    const natures = txs.map(tx => Precompta.natureOf(tx.label || '', sensOf(tx), tx.nature));
    const matchLearned = (i) => {
      const toks = benef[i], sens = sensOf(txs[i]), nat = natures[i];
      const auto = [], suggest = [], blocked = [], partial = [];
      for (const r of learnedRules) {
        if (r.disabled) continue;
        if (r.dossier && r.dossier !== dossierId) continue;
        if (r.direction && sens && r.direction !== sens) continue;
        const rt = new Set(r.tokens || []); if (!rt.size || !toks.length) continue;
        const inter = toks.filter(x => rt.has(x));
        const isExact = inter.length === rt.size && inter.length === toks.length;
        const isSubset = inter.length === rt.size || inter.length === toks.length;
        if (!(isExact || (isSubset && inter.length >= 2))) { if (inter.length >= 1) partial.push(r); continue; }
        const rNat = r.nature ? Precompta.canonNature(r.nature) : 'inconnue';
        if (rNat !== 'inconnue' && nat !== 'inconnue') {
          if (rNat === nat) auto.push(r); else blocked.push(r);
        } else if (rNat !== 'inconnue' && nat === 'inconnue') suggest.push(r);
        else if (rNat === 'inconnue' && nat !== 'inconnue') blocked.push(r);
        else if (SENSITIVE.test(String(r.account))) suggest.push(r);
        else auto.push(r);
      }
      return { auto, suggest, blocked, partial };
    };
    return txs.map((tx, i) => {
      const sens = sensOf(tx);
      const amount = tx.debit ?? tx.credit ?? null;
      const nature = natures[i];
      let counter = tx.account || null, conf = counter ? 65 : 0, why = counter ? 'Compte affecté/corrigé explicitement par l\u2019utilisateur' : null,
        alternatives = [], learnedHit = false, origin = counter ? 'utilisateur' : null, suggestion = null, natureBlocked = [];
      const m = counter ? { auto: [], suggest: [], blocked: [], partial: [] } : matchLearned(i);
      const exact = m.auto; natureBlocked = m.blocked;
      if (!counter && exact.length) {
        const accounts = [...new Set(exact.map(r => r.account))];
        const conflictRule = exact.find(r => r.conflictAccounts && r.conflictAccounts.length > 1);
        if (conflictRule || accounts.length > 1) {
          suggestion = { account: null, accounts: (conflictRule ? conflictRule.conflictAccounts : accounts), confidence: 30, reason: 'Conflit entre règles apprises pour ce bénéficiaire et cette nature : choisir explicitement le bon compte (aucune résolution automatique).' };
        } else {
          counter = exact[0].account; conf = 90; learnedHit = true; origin = 'apprentissage';
          why = 'Règle apprise de vos corrections validées (bénéficiaire « ' + (exact[0].tokens || []).join(' ') + ' »' + (exact[0].direction ? ', sens ' + exact[0].direction : '') + ', nature ' + (exact[0].nature || 'inconnue') + ')';
        }
      }
      if (!counter && !suggestion && m.suggest.length) {
        const accounts = [...new Set(m.suggest.map(r => r.account))];
        if (accounts.length === 1) suggestion = { account: accounts[0], nature: m.suggest[0].nature || null, confidence: 55, reason: 'Bénéficiaire reconnu par une règle apprise, mais la nature de cette opération n\u2019est pas établie par le libellé : confirmez qu\u2019il s\u2019agit bien d\u2019un(e) « ' + (m.suggest[0].nature || 'opération de même nature') + ' » avant d\u2019appliquer le compte ' + accounts[0] + '.' };
      }
      if (!counter && !suggestion) for (const r of rules) {
        if (r.sens && sens && r.sens !== sens) continue;
        if (nature === 'remboursement/avance' && String(r.account) === '421000') continue; // un remboursement/avance n'est pas un salaire net
        let re; try { re = new RegExp(r.pattern, 'i'); } catch (e) { continue; }
        if (re.test(tx.label || '')) { counter = r.account; conf = r.conf || 50; why = r.why || 'Règle configurable du dossier'; alternatives = r.alternatives || []; origin = 'règle du dossier'; break; }
      }
      if (!counter && !suggestion && m.partial.length) {
        const accounts = [...new Set(m.partial.map(r => r.account))];
        suggestion = { account: accounts.length === 1 ? accounts[0] : null, accounts, confidence: 40, reason: 'Correspondance incertaine avec une règle apprise (nom partiellement commun : « ' + (m.partial[0].tokens || []).join(' ') + ' ») : proposition à confirmer explicitement, jamais appliquée automatiquement.' };
      }
      // V2.20 — automatisation désactivable : si l'utilisateur a coupé l'application
      // automatique des règles apprises, une règle apprise devient une suggestion.
      if (learnedHit && typeof Settings !== 'undefined' && Settings.get('accAutomation') === false && counter) {
        suggestion = { account: counter, nature: (exact[0] && exact[0].nature) || null, confidence: conf, reason: 'Automatisation désactivée dans vos réglages : cette règle apprise est proposée mais pas appliquée automatiquement.' };
        counter = null; learnedHit = false; origin = null; conf = 0;
        why = 'Règle apprise correspondante (automatisation désactivée).';
      }
      const acct = counter ? acctOf(counter) : null;
      const issues = [];
      if (!sens || amount == null) issues.push('sens ou montant non reconnu');
      if (!counter && !suggestion) issues.push('aucune contrepartie proposée : à affecter manuellement');
      if (suggestion) issues.push('proposition incertaine à confirmer (non exportée tant qu\u2019elle n\u2019est pas acceptée)');
      if (!counter && natureBlocked.length) issues.push('règle apprise existante pour ce bénéficiaire mais nature différente (' + (natureBlocked[0].nature || 'inconnue') + ' ≠ ' + nature + ') : non appliquée');
      if (counter && !acct) issues.push('compte ' + counter + ' absent du plan du dossier');
      if (counter && acct && !acct.active) issues.push('compte ' + counter + ' inactif dans le plan du dossier');
      const bankNum = R.banque, bankAcct = acctOf(bankNum);
      if (!bankAcct) issues.push('compte banque ' + bankNum + ' absent du plan du dossier');
      else if (!bankAcct.active) issues.push('compte banque ' + bankNum + ' inactif dans le plan du dossier');
      // Écriture : sortie = contrepartie débitée / 512 crédité ; entrée = inverse.
      // Jamais d'écriture si la contrepartie ou la banque est absente/inactive du plan.
      // V2.18 — Similaires « appliquables » : bénéficiaire EXACT, même sens, même
      // nature, et nature établie si le compte est sensible (421/425/467). Les
      // correspondances partielles/homonymes ne sont jamais dans cette liste.
      const similar = counter ? txs.map((o, j) => j).filter(j => j !== i && benef[j].length && benef[i].length
        && benef[j].slice().sort().join(' ') === benef[i].slice().sort().join(' ')
        && sensOf(txs[j]) === sens && natures[j] === nature
        && !(/^(421|425|467)/.test(String(counter)) && nature === 'inconnue')) : [];
      const usable = counter && acct && acct.active && bankAcct && bankAcct.active;
      const entries = (usable && sens && amount != null) ? (sens === 'sortie'
        ? [{ account: counter, debit: amount, credit: 0 }, { account: bankNum, debit: 0, credit: amount }]
        : [{ account: bankNum, debit: amount, credit: 0 }, { account: counter, debit: 0, credit: amount }]) : [];
      const seuilHaut = (typeof Settings !== 'undefined' && +Settings.get('accSeuilHaut')) || 85;
      const seuilMoyen = (typeof Settings !== 'undefined' && +Settings.get('accSeuilMoyen')) || 55;
      const confLevel = !counter && suggestion ? 'faible' : conf >= seuilHaut ? 'élevé' : conf >= seuilMoyen ? 'moyen' : 'faible';
      const tiersName = benef[i].length ? benef[i].map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : null;
      return { index: i, date: tx.date, valueDate: tx.valueDate || null, label: tx.label, reference: tx.reference || null, sens, amount, nature,
        tiers: tiersName, confLevel, validated: !!tx.validated,
        journal: R.journalBanque || 'BQ', bankAccount: bankNum, bankAccountLabel: fmtA(bankNum),
        counterAccount: counter, counterLabel: counter ? fmtA(counter) : 'En attente d\u2019affectation',
        counterExists: !!acct, counterActive: acct ? !!acct.active : false,
        confidence: conf, explanation: why || 'Aucune règle reconnue pour ce libellé : compte laissé en attente (jamais inventé).',
        alternatives: alternatives.map(fmtA), learned: learnedHit, origin, suggestion,
        similarIndexes: similar, similarLabels: similar.map(j => txs[j].label + ' [' + natures[j] + ']'),
        issues, entries,
        status: tx.validated ? 'validée par l\u2019utilisateur' : 'proposée (non validée)' };
    });
  },
  /* V2.20 — Groupes d'imputations à valider : même tiers (bénéficiaire exact),
     même sens, même nature et même compte proposé. Une opération de nature
     différente n'entre JAMAIS dans le groupe d'une autre nature. Les opérations
     déjà validées sont comptées à part et jamais retouchées par un lot. */
  bankGroups(data) {
    const props = Acc.bankProposals(data);
    const map = new Map(); const pending = []; let validated = 0;
    for (const pr of props) {
      if (pr.validated) { validated++; continue; }
      if (!pr.counterAccount) { pending.push(pr.index); continue; }
      const key = [pr.tiers || 'tiers-inconnu', pr.sens, pr.nature, pr.counterAccount].join('|');
      if (!map.has(key)) map.set(key, { key, tiers: pr.tiers, sens: pr.sens, nature: pr.nature, account: pr.counterAccount,
        accountLabel: pr.counterLabel, confidence: pr.confidence, confLevel: pr.confLevel, origin: pr.origin,
        explanation: pr.explanation, indexes: [], total: 0 });
      const g = map.get(key); g.indexes.push(pr.index); g.total = Acc.r2((g.total + (pr.amount || 0)));
      g.confidence = Math.min(g.confidence, pr.confidence);
    }
    const groups = [...map.values()].sort((a, b) => b.indexes.length - a.indexes.length);
    return { groups, pending, validated, total: props.length, remaining: props.length - validated };
  },
  bankEntriesCsv(data, docMeta = {}) {
    // Export d'écritures PROPOSÉES au format CSV générique documenté (une ligne par
    // mouvement comptable) : Date;Journal;Pièce;Compte;Tiers;Libellé;Référence;Débit;Crédit;Statut.
    // V2.23 — colonne Tiers (vide si inconnu : jamais inventé) et virgule décimale
    // pour Excel en locale française (le BOM UTF-8 est ajouté au moment du téléchargement).
    // Aucune compatibilité universelle n'est prétendue : voir le format documenté
    // dans docs/RAPPORT-RELEVE-COMPLET.md (logiciel cible et mapping de colonnes).
    const props = Acc.bankProposals(data);
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const nfr = (n) => (n ? String(n).replace('.', ',') : '');
    const columns = ['Date', 'Journal', 'Pièce', 'Compte', 'Tiers', 'Libellé', 'Référence', 'Débit', 'Crédit', 'Statut validation'];
    const rows = [columns];
    const problems = [];
    const seen = new Map();
    let totalDebit = 0, totalCredit = 0;
    for (const pr of props) {
      const key = [pr.date, Acc._norm(pr.label), pr.amount].join('|');
      if (seen.has(key)) problems.push('Doublon potentiel : ' + pr.date + ' ' + pr.label + ' (' + pr.amount + ')');
      seen.set(key, true);
      if (pr.issues.length) problems.push(pr.date + ' ' + pr.label + ' : ' + pr.issues.join(' · '));
      if (!pr.entries.length) { if (pr.counterAccount && (!pr.counterExists || !pr.counterActive)) problems.push(pr.date + ' ' + pr.label + ' : NON exportée (contrepartie absente ou inactive du plan)'); continue; }
      for (const e of pr.entries) {
        totalDebit = Acc.sum([totalDebit, e.debit || 0]); totalCredit = Acc.sum([totalCredit, e.credit || 0]);
        rows.push([pr.date, pr.journal, pr.reference || (docMeta.invoiceNumber || ''), e.account, pr.tiers || '', pr.label, pr.reference || '', nfr(e.debit), nfr(e.credit), pr.status]);
      }
    }
    totalDebit = Acc.r2(totalDebit); totalCredit = Acc.r2(totalCredit);
    const balanced = Acc.near(totalDebit, totalCredit, 0.01);
    // V2.23 — le déséquilibre est une anomalie explicite du fichier, pas seulement une info du dialogue d'export.
    if (!balanced && rows.length > 1) problems.push('Écritures déséquilibrées : total débit ' + totalDebit + ' ≠ total crédit ' + totalCredit + ' — ne pas importer sans correction');
    return { csv: rows.map(r => r.map(esc).join(';')).join('\n'), columns, problems, balanced, totalDebit, totalCredit, proposals: props };
  },
  /* V2.23 — Tri fiabiliste des opérations d'un relevé, à partir des propositions
     calculées (aucune nouvelle donnée inventée) :
       fiables      : contrepartie calculée (règle dossier, apprentissage ou correction)
       incertaines  : simple suggestion à confirmer, jamais appliquée seule
       nonReconnues : aucune contrepartie ni suggestion (décision manuelle obligatoire)
     Les opérations validées par l'utilisateur sont comptées à part et jamais remodélisées. */
  bankTriage(data) {
    const props = Acc.bankProposals(data);
    const cats = { fiables: [], incertaines: [], nonReconnues: [], validees: [] };
    for (const pr of props) {
      if (pr.validated) { cats.validees.push(pr.index); continue; }
      if (pr.counterAccount) cats.fiables.push(pr.index);
      else if (pr.suggestion) cats.incertaines.push(pr.index);
      else cats.nonReconnues.push(pr.index);
    }
    const counts = { total: props.length, fiables: cats.fiables.length, incertaines: cats.incertaines.length, nonReconnues: cats.nonReconnues.length, validees: cats.validees.length };
    return { cats, counts, pending: counts.incertaines + counts.nonReconnues };
  },
  toBankCsv(data) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Date', 'Date de valeur', 'Libellé', 'Référence', 'Débit', 'Crédit', 'Solde', 'Confiance %', 'À vérifier']];
    for (const x of data.transactions || []) rows.push([x.date, x.valueDate || '', x.label, x.reference || '', x.debit ?? '', x.credit ?? '', x.balance ?? '', x.confidence, x.duplicate ? 'doublon ?' : (x.status === 'a-verifier' ? 'oui' : '')]);
    return rows.map(r => r.map(esc).join(';')).join('\n');
  },
  toCsv(data) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Type', data.docType || ''], ['Champ', 'Valeur', 'Confiance %', 'Page']];
    for (const [k, f] of Object.entries(data.fields || {})) rows.push([k, f.value, f.confidence, (f.page || 0) + 1]);
    rows.push([]);
    rows.push(['Description', 'Quantité', 'Prix unitaire HT', 'Remise', 'TVA %', 'Montant HT']);
    for (const l of data.lines || []) rows.push([l.description, l.qty, l.unitPrice, l.discount ?? '', l.vatRate ?? '', l.amount]);
    rows.push([]);
    rows.push(['Taux TVA %', 'Montant TVA']);
    for (const v of data.vat || []) rows.push([v.rate, v.amount]);
    return rows.map(r => r.map(esc).join(';')).join('\n');
  }
};

/* --------------------------------------------------------- assistant local -- */
const AI = {
  extractInvoice(text) {
    const t = String(text || '');
    const lines = t.split(/\n/).map(x => x.trim()).filter(Boolean);
    const cleanNum = (v) => { const m = String(v || '').replace(/\s/g, '').match(/-?\d+(?:[.,]\d{1,2})?/); return m ? m[0].replace(',', '.') : ''; };
    const findMoney = (patterns) => { for (const re of patterns) { const m = t.match(re); if (m) return cleanNum(m[1] || m[0]); } return ''; };
    const labeled = (labels) => { for (const line of lines) { const m = line.match(new RegExp('(?:' + labels + ')\\s*[:#-]\\s*(.+)$', 'i')); if (m && m[1].trim()) return m[1].trim().slice(0, 90); } return ''; };
    const totalTTC = findMoney([/total\s*(?:ttc|à payer|a payer)[^\d-]*(-?[\d .]+(?:[,.]\d{2})?)/i, /net\s*à payer[^\d-]*(-?[\d .]+(?:[,.]\d{2})?)/i]);
    const totalHT = findMoney([/total\s*(?:ht|hors taxe)[^\d-]*(-?[\d .]+(?:[,.]\d{2})?)/i, /montant\s*ht[^\d-]*(-?[\d .]+(?:[,.]\d{2})?)/i]);
    const tvaAmt = findMoney([/(?:montant\s*)?tva\s*(?:\d+[,.]?\d*\s*%)?[^\d-]*(-?[\d .]+(?:[,.]\d{2})?)\s*(?:€|EUR)?/i]);
    const tvaRateM = t.match(/tva\s*(?:à|a)?\s*(\d{1,2}(?:[,.]\d{1,2})?)\s*%/i);
    const dates = [...t.matchAll(/\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/g)].map(m => m[1]);
    const due = labeled('date d.?échéance|échéance|à régler avant|payable avant');
    const invoiceNo = (t.match(/\bFAC-\d{4}-\d+\b/i) || [''])[0] || labeled('facture\s*(?:n[°o]?|numéro)|n[°o]\s*de facture|numéro de facture|invoice\s*(?:no|number)') || (t.match(/\b(?:FAC|FACT)[- ]\d[A-Z0-9-]{2,20}\b/i) || [''])[0];
    const siretM = t.match(/\b(?:siret|siren)\s*:?\s*(\d[\d ]{8,20})/i);
    const supplier = labeled('fournisseur|émetteur|emetteur|société|entreprise') || (lines.find(l => l.length > 2 && !/facture|devis|date|total|tva/i.test(l)) || '');
    const currency = /€|EUR/.test(t) ? 'EUR' : (/\$|USD/.test(t) ? 'USD' : '');
    const orderRef = labeled('référence\s*(?:de\s*)?commande|bon de commande|commande\s*n[°o]?|référence client');
    const nd = 'Non détecté'; const val = (v) => v && String(v).trim() ? String(v).trim() : nd;
    return { supplier: val(supplier), company: val(supplier), invoiceNumber: val(invoiceNo), issueDate: val(labeled('date') || dates[0]), dueDate: val(due || (dates.length > 1 ? dates[1] : '')), totalHT: val(totalHT), vatRate: val(tvaRateM ? tvaRateM[1].replace(',', '.') + ' %' : ''), vatAmount: val(tvaAmt), totalTTC: val(totalTTC), currency: val(currency), siret: val(siretM ? siretM[1].replace(/\s+/g, ' ') : ''), orderRef: val(orderRef), disclaimer: 'Extraction locale à vérifier. Ce n’est pas une validation comptable officielle.' };
  },
  invoiceCsv(inv) {
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const labels = { supplier: 'Fournisseur', company: 'Entreprise', invoiceNumber: 'Numéro de facture', issueDate: "Date d'émission", dueDate: "Date d'échéance", totalHT: 'Montant HT', vatRate: 'Taux TVA', vatAmount: 'Montant TVA', totalTTC: 'Montant TTC', currency: 'Devise', siret: 'SIREN/SIRET', orderRef: 'Référence commande' };
    return 'Champ;Valeur\n' + Object.keys(labels).map(k => esc(labels[k]) + ';' + esc(inv[k])).join('\n');
  },
  classify(text) {
    const t = (text || '').toLowerCase();
    const rules = [
      { key: 'Facture', icon: 'i-pdf', words: ['facture', 'invoice', 'total ttc', 'tva', 'montant ht', 'à payer', 'échéance', 'numéro de facture', 'siret', 'paiement'] },
      { key: 'Contrat', icon: 'i-file', words: ['contrat', 'clause', 'signataire', 'les parties', 'engagement', 'durée du contrat', 'résiliation', 'bail'] },
      { key: 'Identité', icon: 'i-shield', words: ['passeport', 'carte nationale', 'identité', 'date de naissance', 'nationalité', 'prénom', 'né le', 'permis de conduire', 'séjour'] },
      { key: 'Bulletin de paie', icon: 'i-docs', words: ['bulletin de paie', 'salaire brut', 'net à payer', 'cotisations', 'urssaf', 'cumul imposable', 'employeur', 'salaire net'] },
      { key: 'Courrier', icon: 'i-folder', words: ['madame', 'monsieur', 'objet :', 'cordialement', 'nous vous informons', 'lettre', 'cher client'] }
    ];
    const scores = rules.map(r => {
      let hits = 0; const found = [];
      for (const w of r.words) if (t.includes(w)) { hits += (w.length > 8 ? 2 : 1); found.push(w); }
      return { key: r.key, icon: r.icon, score: hits, found };
    }).sort((a, b) => b.score - a.score);
    const best = scores[0];
    const total = scores.reduce((s, x) => s + x.score, 0) || 1;
    if (best.score < 2) return { label: 'Autre', icon: 'i-file', confidence: Math.min(60, 25 + total * 3), found: [] };
    return {
      label: best.key, icon: best.icon,
      confidence: clamp(Math.round((best.score / total) * 100), 35, 97),
      found: best.found.slice(0, 6),
      others: scores.slice(1, 3).filter(s => s.score > 0)
    };
  },
  entities(text) {
    const t = text || '';
    const grab = (re, transform = (m) => m[0]) => {
      const out = new Set(); let m;
      const r = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
      let guard = 0;
      while ((m = r.exec(t)) && guard++ < 200) { const v = transform(m); if (v) out.add(String(v).trim()); }
      return Array.from(out).slice(0, 8);
    };
    const dates = grab(/\b(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4})\b/);
    grab(/\b(\d{1,2}\s+(?:janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\s+\d{4})\b/i,
      m => m[0]).forEach(d => dates.push(d));
    const amounts = grab(/(?:\d{1,3}(?:[ .]\d{3})+|\d+)(?:[.,]\d{2})?\s?(?:€|EUR|euros?|\$|USD)/i, m => m[0]);
    const refs = grab(/\b(?:fact(?:ure)?|fac|ref|réf|ref|devis|commande|cmd|dossier|contrat|police)[\s:#\-]*([A-Z0-9][A-Z0-9\-\/]{3,20})/gi,
      m => m[0]);
    const siret = grab(/\b(?:siret|siren)\s*:?\s*(\d[\d ]{8,20})/gi, m => m[0]);
    const iban = grab(/\bFR\d{2}(?:[ ]?\d{4}){5}[ ]?\d{3}\b/gi, m => m[0]);
    const mails = grab(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/gi, m => m[0]);
    const phones = grab(/\b(?:0\d(?:[ .\-]?\d{2}){4})\b/g, m => m[0]);
    const names = (() => {
      const lines = t.split('\n').map(l => l.trim()).filter(Boolean);
      const cands = [];
      for (const l of lines) {
        const m = l.match(/\b(?:M\.|Mme|Monsieur|Madame|Client|Nom|Destinataire)\s*:?\s*([A-ZÉÈÀÂÎÔÛ][\wéèàâîôûç'\-]+(?:\s+[A-ZÉÈÀÂÎÔÛ][\wéèàâîôûç'\-]+){0,2})/);
        if (m) cands.push(m[1]);
      }
      return Array.from(new Set(cands)).slice(0, 5);
    })();
    return { dates, amounts, refs, siret, iban, mails, phones, names };
  },
  summary(text, maxSentences = 4) {
    const clean = (text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const sentences = clean.split(/(?<=[.!?])\s+/).filter(s => s.length > 25);
    if (!sentences.length) return clean.slice(0, 400) + (clean.length > 400 ? '…' : '');
    const stop = new Set(('le la les de des du un une et en à au aux pour par sur avec dans est sont a ont ce cette ces que qui quoi dont où il elle ils elles nous vous se sa son ses leur leurs plus moins très être avoir fait comme tout tous toute toutes mais ou donc or ni car si ne pas y d l qu c j n s t m').split(' '));
    const freq = new Map();
    for (const w of clean.toLowerCase().match(/[a-zàâçéèêëîïôûùüÿœæ]{4,}/g) || []) {
      if (stop.has(w)) continue;
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    const top = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e[0]);
    const scored = sentences.map((s, i) => {
      const lw = s.toLowerCase();
      let sc = top.reduce((acc, w) => acc + (lw.includes(w) ? 1 : 0), 0);
      sc += Math.max(0, 6 - i) * 0.6;                    // début de document
      sc += /facture|total|montant|date|contrat|objet|référence/i.test(s) ? 1.5 : 0;
      return { s, sc, i };
    }).sort((a, b) => b.sc - a.sc).slice(0, maxSentences).sort((a, b) => a.i - b.i);
    return scored.map(x => '• ' + x.s.trim()).join('\n');
  },
  search(text, q) {
    if (!q || q.trim().length < 2) return [];
    const t = text || '';
    const needle = q.trim().toLowerCase();
    const out = [];
    let idx = t.toLowerCase().indexOf(needle), guard = 0;
    while (idx !== -1 && guard++ < 25) {
      const start = Math.max(0, idx - 60), end = Math.min(t.length, idx + needle.length + 60);
      out.push({ before: t.slice(start, idx), match: t.substr(idx, needle.length), after: t.slice(idx + needle.length, end) });
      idx = t.toLowerCase().indexOf(needle, idx + needle.length);
    }
    return out;
  }
};

function rerenderAiPanels() {
  const doc = App.doc;
  if (!doc) return;
  const text = doc.text || '';
  const hasText = text.trim().length > 20;
  if (!hasText) return;
  const c = AI.classify(text);
  const elC = $('#aiClass');
  if (elC) elC.innerHTML = `
    <div class="row" style="gap:9px;align-items:center">
      <span class="tag blue" style="font-size:12px;padding:5px 10px">${ICON(c.icon, 'ico sm')} ${escapeHtml(c.label)}</span>
      <span class="tiny muted">confiance estimée ${c.confidence} %</span>
    </div>
    ${c.found && c.found.length ? `<p class="tiny muted mt6 mb0">Indices : ${c.found.map(escapeHtml).join(', ')}</p>` : ''}`;
  const e = AI.entities(text);
  const elE = $('#aiEntities');
  if (elE) {
    const block = (label, arr) => arr && arr.length
      ? `<div class="mt10"><div class="tiny muted mb6" style="font-weight:700;text-transform:uppercase;letter-spacing:.4px">${label}</div>
         <div class="row wrap" style="gap:6px">${arr.map(v => `<span class="tag" style="font-size:11px;padding:4px 8px">${escapeHtml(v)}</span>`).join('')}</div></div>`
      : '';
    const html = block('Dates', e.dates) + block('Montants', e.amounts) + block('Références', e.refs) +
      block('Noms', e.names) + block('E-mails', e.mails) + block('Téléphones', e.phones) +
      block('SIRET / SIREN', e.siret) + block('IBAN', e.iban);
    elE.innerHTML = html || '<p class="small muted mb0">Aucune entité détectée automatiquement dans ce texte.</p>';
  }
  const elS = $('#aiSummary');
  if (elS) elS.innerHTML = `<div class="ai-out">${escapeHtml(AI.summary(text) || '—')}</div>`;
}
