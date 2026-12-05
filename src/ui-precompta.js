/* =============================================================================
 * ScanPro AI — Pré-comptabilité : plan, règles, profil pays (France / Maurice)
 * (scission de l'ancien ui.js ; mêmes portées globales, chargé après le fichier précédent)
 * ========================================================================== */
'use strict';

/* --------------------------------------- comptabilité : extraction structurée -- */
/* Règles (audit Phase A) : ne jamais inventer une information absente (« Non reconnu »),
   confiance par champ, TVA multiples, lignes d'articles, lien champ -> zone de la page. */
/* ================= V2.15 : espace de pré-comptabilité française =================
   Plan comptable personnalisable (base PCG), journaux configurables, tiers locaux,
   règles de TVA paramétrables. Tout est local (IndexedDB), modifiable par le
   comptable, et aucune proposition n'est jamais considérée comme validée sans
   action humaine explicite. */
const Precompta = {
  KEYS: { chart: 'scanproAi.planComptable.v1', journals: 'scanproAi.journaux.v1', rules: 'scanproAi.reglesCompta.v1', vat: 'scanproAi.tauxTva.v1', tiers: 'scanproAi.tiers.v1' },
  _CHART_FR: [
    ['101000', 'Capital', 'Capitaux'], ['401000', 'Fournisseurs', 'Tiers'], ['411000', 'Clients', 'Tiers'],
    ['445660', 'TVA déductible sur biens et services', 'TVA'], ['445710', 'TVA collectée', 'TVA'],
    ['512000', 'Banque', 'Trésorerie'], ['531000', 'Caisse', 'Trésorerie'],
    ['601000', 'Achats de matières premières', 'Charge'], ['604000', "Achats d'études et prestations", 'Charge'],
    ['606300', 'Fournitures et petit équipement', 'Charge'], ['607000', 'Achats de marchandises', 'Charge'],
    ['613000', 'Locations', 'Charge'], ['622600', 'Honoraires', 'Charge'], ['625100', 'Voyages et déplacements', 'Charge'],
    ['626000', 'Frais postaux et télécommunications', 'Charge'],
    ['606100', 'Fournitures non stockables (électricité, eau, gaz)', 'Charge'], ['616000', 'Primes d’assurance', 'Charge'],
    ['627000', 'Services bancaires et assimilés (frais)', 'Charge'], ['641000', 'Rémunérations du personnel', 'Charge'],
    ['645000', 'Charges de sécurité sociale et de prévoyance', 'Charge'], ['421000', 'Personnel — rémunérations dues', 'Tiers'],
    ['580000', 'Virements internes', 'Trésorerie'], ['218000', 'Matériel (immobilisation)', 'Immobilisation'],
    ['701000', 'Ventes de produits finis', 'Produit'], ['706000', 'Prestations de services', 'Produit'],
    ['707000', 'Ventes de marchandises', 'Produit']
  ].map(([num, label, cat]) => ({ num, label, cat, active: true })),
  /* ---- Profil pays (V2.27) ---------------------------------------------------------------------------
     France : plan comptable général (PCG) et TVA française par défaut.
     Maurice : AUCUN plan comptable n'est imposé. Le profil fournit seulement une courte liste de codes LIBRES
     (4 chiffres, modifiables, à adapter à chaque dossier), la TVA à 15 % (taux zéro à 0 %), la devise MUR.
     Rien n'est écrasé : un plan, des règles ou des taux enregistrés par l'utilisateur priment toujours. */
  country() { try { return (typeof Settings !== 'undefined' && Settings.get('country')) || 'FR'; } catch (e) { return 'FR'; } },
  _CHART_MU: [
    ['1000', 'Capital et réserves', 'Capitaux'], ['1500', 'Emprunts', 'Capitaux'], ['2000', 'Immobilisations', 'Immobilisation'],
    ['4000', 'Fournisseurs', 'Tiers'], ['4100', 'Clients', 'Tiers'], ['4200', 'Personnel — rémunérations dues', 'Tiers'],
    ['4400', 'VAT récupérable (achats)', 'TVA'], ['4410', 'VAT collectée (ventes)', 'TVA'],
    ['5000', 'Banque', 'Trésorerie'], ['5100', 'Caisse', 'Trésorerie'], ['5800', 'Virements internes', 'Trésorerie'],
    ['6000', 'Achats de marchandises', 'Charge'], ['6100', 'Fournitures et petit équipement', 'Charge'], ['6200', 'Loyers', 'Charge'],
    ['6300', 'Eau, électricité, télécommunications', 'Charge'], ['6400', 'Assurances', 'Charge'], ['6500', 'Frais bancaires', 'Charge'],
    ['6600', 'Salaires', 'Charge'], ['6610', 'Contributions sociales (CSG, NSF)', 'Charge'], ['6700', 'Honoraires', 'Charge'],
    ['6800', 'Voyages et déplacements', 'Charge'], ['7000', 'Ventes de marchandises', 'Produit'], ['7100', 'Prestations de services', 'Produit']
  ].map(([num, label, cat]) => ({ num, label, cat, active: true })),
  _RULES_MU: { achatCharge: '6000', achatTva: '4400', fournisseur: '4000', venteProduit: '7100', venteTva: '4410', client: '4100', banque: '5000', caisse: '5100', journalAchat: 'HA', journalVente: 'VT', journalBanque: 'BQ' },
  _VAT_MU: [15, 0],
  _BANK_MU: [
    { pattern: 'ceb|central electricity|cwa|central water|mauritius telecom|my\\.?t\\b|emtel|chili|cellplus|internet|fibre', account: '6300', conf: 80, why: 'Eau, électricité ou télécommunications reconnus' },
    { pattern: 'swan|sicom|mua\\b|new india|insurance|assurance|jubilee|mcb insurance', account: '6400', conf: 80, why: 'Prime d’assurance reconnue' },
    { pattern: 'csg|nsf|prgf|national pension|national savings fund|mra\\b.*(paye|csg|nps)', account: '6610', conf: 75, why: 'Contribution sociale reconnue (CSG, NSF, PRGF)' },
    { pattern: 'fees?\\b|charges?\\b|commission|bank charge|frais|agios', account: '6500', conf: 70, why: 'Frais bancaires reconnus' },
    { pattern: 'rent\\b|loyer|lease|bail', account: '6200', conf: 75, why: 'Loyer ou location reconnu' },
    { pattern: 'salary|salaire|wages?|payroll|paie', sens: 'sortie', account: '4200', conf: 65, why: 'Salaire net présumé (à confirmer : 6600 brut / 4200 net selon l’écriture de paie)', alternatives: ['6600'] },
    { pattern: 'own account|virement interne|ib own|between accounts', account: '5800', conf: 60, why: 'Virement entre comptes présumé — vérifier le compte d’arrivée' },
    { pattern: 'vat refund|mra.*vat|vat payment', account: '4400', conf: 55, why: 'Mouvement de VAT avec la MRA — nature à confirmer', alternatives: ['4410'] },
    { pattern: 'invoice|facture|supplier|fournisseur', sens: 'sortie', account: '4000', conf: 50, why: 'Paiement fournisseur présumé' },
    { pattern: 'invoice|facture|customer|client|payment received', sens: 'entree', account: '4100', conf: 50, why: 'Encaissement client présumé', alternatives: ['7100'] }
  ],
  get DEFAULT_CHART() { return Precompta.country() === 'MU' ? Precompta._CHART_MU : Precompta._CHART_FR; },
  get DEFAULT_RULES() { return Precompta.country() === 'MU' ? Precompta._RULES_MU : Precompta._RULES_FR; },
  get DEFAULT_VAT_RATES() { return Precompta.country() === 'MU' ? Precompta._VAT_MU : Precompta._VAT_FR; },
  get DEFAULT_BANK_RULES() { return Precompta.country() === 'MU' ? Precompta._BANK_MU : Precompta._BANK_FR; },
  DEFAULT_JOURNALS: [
    { code: 'HA', label: 'Achats', active: true }, { code: 'VT', label: 'Ventes', active: true },
    { code: 'BQ', label: 'Banque', active: true }, { code: 'CA', label: 'Caisse', active: true },
    { code: 'OD', label: 'Opérations diverses', active: true }
  ],
  _RULES_FR: { achatCharge: '607000', achatTva: '445660', fournisseur: '401000', venteProduit: '706000', venteTva: '445710', client: '411000', banque: '512000', caisse: '531000', journalAchat: 'HA', journalVente: 'VT', journalBanque: 'BQ' },
  RULE_LABELS: { achatCharge: 'Compte de charge (achats)', achatTva: 'TVA déductible (achats)', fournisseur: 'Compte fournisseur', venteProduit: 'Compte de produit (ventes)', venteTva: 'TVA collectée (ventes)', client: 'Compte client', banque: 'Compte banque', caisse: 'Compte caisse', journalAchat: "Journal d'achat", journalVente: 'Journal de vente', journalBanque: 'Journal de banque' },
  _VAT_FR: [20, 10, 5.5, 2.1, 0],
  /* ---- Stockage (V2.25) : IndexedDB, avec cache mémoire synchrone ------------------
     Avant la V2.25, ces données vivaient dans localStorage (≈ 5 Mo, écriture synchrone, échec silencieux).
     Elles sont désormais en IndexedDB (store « kv », préfixe « pc: »). L'API reste synchrone :
     init() charge tout en mémoire au démarrage et migre l'ancien contenu de localStorage ;
     _save() met à jour le cache puis écrit en IndexedDB, et signale tout échec d'écriture à l'utilisateur.
     Si IndexedDB est indisponible (navigation privée), repli sur localStorage comme avant. */
  _cache: new Map(), _ready: false, _pending: Promise.resolve(),
  _allKeys() { return [...Object.values(Precompta.KEYS), Precompta.BANK_RULES_KEY, Precompta.LEARNED_KEY]; },
  async init() {
    const legacyOf = (k) => k === Precompta.BANK_RULES_KEY ? [k, Precompta.BANK_RULES_KEY_LEGACY] : [k];
    for (const k of Precompta._allKeys()) {
      let v;
      try { const rec = await Store.get('kv', 'pc:' + k); if (rec && rec.v !== undefined) v = rec.v; } catch (e) {}
      if (v === undefined) {
        for (const lk of legacyOf(k)) {
          let raw = null; try { raw = localStorage.getItem(lk); } catch (e) {}
          if (raw == null) continue;
          let parsed; try { parsed = JSON.parse(raw); } catch (e) { continue; }
          if (parsed == null) continue;
          v = parsed;
          // Migration : on ne supprime l'ancienne copie qu'une fois l'écriture IndexedDB confirmée.
          if (!Store.isFallback && await Store.put('kv', { k: 'pc:' + k, v })) { try { localStorage.removeItem(lk); } catch (e) {} }
          break;
        }
      }
      if (v !== undefined) Precompta._cache.set(k, v);
    }
    Precompta._ready = true;
    // Demande de stockage persistant : réduit le risque d'éviction des données par le navigateur.
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  },
  flush() { return Precompta._pending; },
  _load(key, fallback) {
    const v = Precompta._cache.get(key);
    return v === undefined || v === null ? JSON.parse(JSON.stringify(fallback)) : JSON.parse(JSON.stringify(v));
  },
  _save(key, v) {
    Precompta._cache.set(key, JSON.parse(JSON.stringify(v)));
    Precompta._persist(key, v);
  },
  _remove(key) {
    Precompta._cache.delete(key);
    Precompta._pending = Precompta._pending.then(async () => {
      try { if (!Store.isFallback) await Store.del('kv', 'pc:' + key); } catch (e) {}
      try { localStorage.removeItem(key); if (key === Precompta.BANK_RULES_KEY) localStorage.removeItem(Precompta.BANK_RULES_KEY_LEGACY); } catch (e) {}
    });
  },
  _reset() { for (const k of Precompta._allKeys()) Precompta._remove(k); },
  _persist(key, v) {
    Precompta._pending = Precompta._pending.then(async () => {
      let ok = false;
      if (!Store.isFallback) ok = await Store.put('kv', { k: 'pc:' + key, v });
      if (!ok) { try { localStorage.setItem(key, JSON.stringify(v)); ok = true; } catch (e) {} }
      if (!ok) toast('Échec d’enregistrement des réglages comptables (stockage plein ou refusé). Exportez vos données.', 'err', 6000);
    });
  },
  chart() { return Precompta._load(Precompta.KEYS.chart, Precompta.DEFAULT_CHART); },
  saveChart(c) { Precompta._save(Precompta.KEYS.chart, c); },
  account(num) { return Precompta.chart().find(a => a.num === String(num)) || null; },
  accountLabel(num) { const a = Precompta.account(num); return a ? a.label : 'Compte non référencé (à créer ou corriger)'; },
  journals() { return Precompta._load(Precompta.KEYS.journals, Precompta.DEFAULT_JOURNALS); },
  saveJournals(j) { Precompta._save(Precompta.KEYS.journals, j); },
  rules() { return Object.assign({}, Precompta.DEFAULT_RULES, Precompta._load(Precompta.KEYS.rules, {})); },
  saveRules(r) { Precompta._save(Precompta.KEYS.rules, r); },
  vatRates() { const v = Precompta._load(Precompta.KEYS.vat, Precompta.DEFAULT_VAT_RATES); return Array.isArray(v) && v.length ? v : Precompta.DEFAULT_VAT_RATES.slice(); },
  saveVatRates(r) { Precompta._save(Precompta.KEYS.vat, r); },
  manualTiers() { return Precompta._load(Precompta.KEYS.tiers, []); },
  saveManualTiers(t) { Precompta._save(Precompta.KEYS.tiers, t); },
  normName(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); },
  /* Tiers construits depuis les documents analysés (+ tiers manuels).
     Aucun identifiant n'est inventé : absent = « Non reconnu ». */
  buildTiers(docs) {
    const map = new Map();
    const push = (name, kind, siret, docName) => {
      const key = Precompta.normName(name); if (!key) return;
      if (!map.has(key)) map.set(key, { name, kind, siret: siret || null, account: kind === 'client' ? Precompta.rules().client : Precompta.rules().fournisseur, docs: [] });
      const t = map.get(key);
      if (siret && !t.siret) t.siret = siret;
      if (docName && !t.docs.includes(docName)) t.docs.push(docName);
    };
    for (const d of docs || []) {
      if (!d.acc || !d.acc.data) continue;
      const f = d.acc.data.fields || {};
      const party = f.supplier && f.supplier.value !== Acc.NR ? f.supplier.value : null;
      if (!party) continue;
      const kind = d.acc.data.docType === 'facture_vente' ? 'client' : 'fournisseur';
      push(party, kind, f.siret && f.siret.value !== Acc.NR ? f.siret.value : null, d.name);
    }
    for (const t of Precompta.manualTiers()) push(t.name, t.kind || 'fournisseur', t.siret || null, null);
    const tiers = [...map.values()];
    // Doublons potentiels : même SIRET sous des noms différents, ou noms quasi identiques.
    const dups = [];
    for (let i = 0; i < tiers.length; i++) for (let j = i + 1; j < tiers.length; j++) {
      const a = tiers[i], b = tiers[j];
      if (a.siret && b.siret && a.siret === b.siret) dups.push([a.name, b.name, 'même SIRET ' + a.siret]);
      else {
        const ta = new Set(Precompta.normName(a.name).split(' ')), tb = new Set(Precompta.normName(b.name).split(' '));
        const inter = [...ta].filter(x => tb.has(x)).length, union = new Set([...ta, ...tb]).size;
        if (union && inter / union >= 0.6) dups.push([a.name, b.name, 'noms très proches']);
      }
    }
    return { tiers, duplicates: dups };
  },
  BANK_RULES_KEY: 'scanproAi.reglesBanque.v1',
  // Bug historique (V2.16 → V2.24) : un texte de masquage avait été commité à la place de la vraie clé.
  // Les règles déjà enregistrées par les utilisateurs sont lues sous cette ancienne clé puis migrées.
  BANK_RULES_KEY_LEGACY: '[REDACTED:CREDENTIAL]',
  LEARNED_KEY: 'scanproAi.' + 'apprentissagesBanque.v1',
  _BANK_FR: [
    { pattern: 'edf|engie|électricité|electricite|énergie|energie|veolia|suez', account: '606100', conf: 85, why: 'Libellé énergie/électricité reconnu' },
    { pattern: 'sfr|free|orange|bouygues|télécom|telecom|mobile', account: '626000', conf: 85, why: 'Libellé télécommunications reconnu' },
    { pattern: 'urssaf|ag2r|retraite|cotisation|mutuelle santé|secu|securite sociale', account: '645000', conf: 80, why: 'Cotisation sociale reconnue (compte de charges sociales du plan)', alternatives: ['431000'] },
    { pattern: 'allianz|maif|axa|macif|assurance|gan\\b|matmut', account: '616000', conf: 80, why: 'Prime d’assurance reconnue' },
    { pattern: 'frais|commission|cotis.*compte|offre compte|tenue de compte|carte.*frais|agios|intérêts débiteurs', account: '627000', conf: 75, why: 'Frais bancaires reconnus' },
    { pattern: 'loyer|bail|location(?!.*véhicule)', account: '613000', conf: 75, why: 'Loyer/location reconnu', alternatives: ['612000'] },
    { pattern: 'salaire|paie du|paye|bulletin', sens: 'sortie', account: '421000', conf: 70, why: 'Salaire net présumé (à confirmer : 641 brut / 421 net selon écriture de paie)', alternatives: ['641000'] },
    { pattern: 'matériel|materiel|équipement|equipement|ordinateur|machine', account: '607000', conf: 45, why: 'Achat de matériel : charge ou immobilisation selon montant/durée — arbitrage requis', alternatives: ['218000'] },
    { pattern: 'fac\\s*n|facture.*fournisseur|prlv.*fournisseur', sens: 'sortie', account: '401000', conf: 55, why: 'Paiement fournisseur présumé' },
    { pattern: 'r[èe]glement.*facture|facture.*client|encaissement|vir.*client|client.*facture', sens: 'entree', account: '411000', conf: 55, why: 'Encaissement client présumé', alternatives: ['706000'] },
    { pattern: 'virement interne|vir interne|entre comptes|alimentation compte', account: '580000', conf: 60, why: 'Virement entre comptes présumé — vérifier le compte d’arrivée' },
    { pattern: 'remboursement', account: '401000', conf: 40, why: 'Remboursement : nature exacte à déterminer', alternatives: ['411000', '467000'] }
  ],
  bankRules() { const v = Precompta._load(Precompta.BANK_RULES_KEY, Precompta.DEFAULT_BANK_RULES); return Array.isArray(v) ? v : Precompta.DEFAULT_BANK_RULES.slice(); },
  saveBankRules(r) { Precompta._save(Precompta.BANK_RULES_KEY, r); },
  learned() { const v = Precompta._load(Precompta.LEARNED_KEY, {}); return v && !Array.isArray(v) && typeof v === 'object' ? v : {}; },
  /* V2.17 — Apprentissage fiabilisé. Une règle apprise est rattachée à un
     BÉNÉFICIAIRE normalisé (jetons triés : l'ordre prénom/nom est indifférent),
     au SENS de l'opération et à la nature détectée. Les mots génériques
     (« virement », « vers », « carte »…) et les mots de nature (« salaire »,
     « remboursement »…) ne font jamais partie de l'identité du bénéficiaire :
     impossible d'apprendre une règle « tous les virements ». */
  LEARN_STOP: new Set('vir virement inst instantane web carte cb prlv prelevement sepa vers de du des la le les pour par ref reference n numero eur chez au aux en'.split(' ')),
  LEARN_NATURE: new Set('salaire salaires paie paye remuneration appointements remboursement rembourse avance acompte pret facture reglement encaissement fournisseur client interne alimentation compte frais cotisation loyer prime echeance mensuel mensuelle janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(' ')),
  beneficiaryTokens(label) {
    return [...new Set(Precompta.normName(label).split(' ')
      .filter(w => w.length >= 2 && !/^\d+$/.test(w) && !Precompta.LEARN_STOP.has(w) && !Precompta.LEARN_NATURE.has(w)))].slice(0, 5);
  },
  NATURES: ['salaire', 'remboursement/avance', 'virement interne', 'encaissement client', 'paiement fournisseur', 'autre virement'],
  canonNature(n) {
    const s = Precompta.normName(n);
    if (/salaire|paie|paye/.test(s)) return 'salaire';
    if (/remboursement|avance|acompte/.test(s)) return 'remboursement/avance';
    if (/interne|entre comptes/.test(s)) return 'virement interne';
    if (/encaissement|client/.test(s)) return 'encaissement client';
    if (/fournisseur/.test(s)) return 'paiement fournisseur';
    if (/autre/.test(s)) return 'autre virement';
    return 'inconnue';
  },
  natureOf(label, sens, explicit) {
    if (explicit && Precompta.canonNature(explicit) !== 'inconnue') return Precompta.canonNature(explicit);
    return Precompta.detectNature(label, sens);
  },
  learnKey(label, direction, nature) {
    const toks = Precompta.beneficiaryTokens(label).slice().sort();
    if (!toks.length) return '';
    if (toks.length === 1 && toks[0].length < 3) return ''; // identité trop faible
    // V2.18 : la nature (quand elle est établie) fait partie de l'identité de la règle :
    // « salaire » et « remboursement » du même bénéficiaire sont DEUX règles distinctes.
    const nat = nature && Precompta.canonNature(nature) !== 'inconnue' ? Precompta.canonNature(nature) : null;
    return (direction || 'tout-sens') + '|' + (nat ? nat + '|' : '') + toks.join(' ');
  },
  detectNature(label, sens) {
    const s = ' ' + Precompta.normName(label) + ' ';
    // V2.18 : « avance sur salaire » et « remboursement » priment sur le mot « salaire »
    if (/remboursement|avance|acompte|note de frais/.test(s)) return 'remboursement/avance';
    if (/virement interne|vir interne|entre comptes|alimentation/.test(s)) return 'virement interne';
    if (/salaire|paie|paye|remuneration|appointements/.test(s)) return 'salaire';
    if (sens === 'entree' && /facture|reglement|encaissement|client/.test(s)) return 'encaissement client';
    if (sens === 'sortie' && /fournisseur|facture/.test(s)) return 'paiement fournisseur';
    return 'inconnue';
  },
  learnedRules() {
    // Normalise l'ancien format (chaîne) et le format V2.17 (objet).
    return Object.entries(Precompta.learned()).map(([key, v]) => {
      if (typeof v === 'string') return { key, account: v, direction: null, tokens: key.split('|').slice(1).join(' ').split(' ').filter(Boolean), nature: null, legacy: true };
      return { key, account: v.account || null, direction: v.direction || null, tokens: v.tokens || [], nature: v.nature || null, label: v.label || '', dossier: v.dossier || null, disabled: !!v.disabled, conflictAccounts: v.conflictAccounts || null };
    });
  },
  _saveLearned(map) { Precompta._save(Precompta.LEARNED_KEY, map); },
  learnFromLabel(label, account, opts = {}) {
    const direction = opts.direction || null;
    const toks = Precompta.beneficiaryTokens(label);
    const nature = opts.nature ? Precompta.canonNature(opts.nature) : Precompta.detectNature(label, direction);
    const key = Precompta.learnKey(label, direction, nature);
    if (!account) return { ok: false, reason: 'compte absent' };
    if (!key) return { ok: false, reason: 'bénéficiaire non identifiable (libellé trop générique) : règle non apprise' };
    const map = Precompta.learned();
    const prev = map[key];
    const prevAccount = typeof prev === 'string' ? prev : (prev && prev.account);
    if (prevAccount && prevAccount !== String(account) && !opts.force) {
      // Conflit signalé, jamais résolu silencieusement : l'ancienne règle est conservée
      // et le conflit est exposé dans les propositions tant qu'il n'est pas corrigé.
      const base = typeof prev === 'object' ? prev : { account: prevAccount, tokens: toks, direction };
      map[key] = Object.assign({}, base, { conflictAccounts: [...new Set([prevAccount, String(account)])] });
      Precompta._saveLearned(map);
      return { ok: false, conflict: true, key, reason: 'conflit avec la règle apprise existante (' + prevAccount + ' ≠ ' + account + ') : correction explicite requise' };
    }
    map[key] = { account: String(account), direction, tokens: toks.slice().sort(), nature, label: String(label || '').slice(0, 90), updatedAt: Date.now(), dossier: (Precompta.rules().journalBanque || 'BQ') + '/' + Precompta.rules().banque };
    Precompta._saveLearned(map);
    return { ok: true, key };
  },
  forgetLearned(key) { const map = Precompta.learned(); if (map[key] !== undefined) { delete map[key]; Precompta._saveLearned(map); return true; } return false; },
  setLearnedDisabled(key, disabled) { const map = Precompta.learned(); const prev = map[key]; if (prev === undefined) return false; const base = typeof prev === 'object' ? prev : { account: prev, tokens: key.split('|').filter(s => !/^(sortie|entree|tout-sens)$/.test(s)).join(' ').split(' ').filter(Boolean) }; map[key] = Object.assign({}, base, { disabled: !!disabled }); Precompta._saveLearned(map); return true; },
  correctLearned(key, account) {
    const map = Precompta.learned(); const prev = map[key]; if (prev === undefined || !account) return false;
    const base = typeof prev === 'object' ? prev : { tokens: key.split('|').slice(1).join(' ').split(' ').filter(Boolean), direction: null };
    map[key] = Object.assign({}, base, { account: String(account), conflictAccounts: null, updatedAt: Date.now() });
    Precompta._saveLearned(map); return true;
  },
  validateEntries(j, data) {
    const issues = [];
    if (!j || !j.rows || !j.rows.length) return ['Aucune ligne d\u2019écriture proposée'];
    const chart = Precompta.chart(), journals = Precompta.journals();
    for (const [i, r] of j.rows.entries()) {
      const n = i + 1;
      if (!r.date || !/^\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}$/.test(r.date) || isNaN(Date.parse(r.date.replace(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/, '$3-$2-$1')))) issues.push('Ligne ' + n + ' : date absente ou invalide');
      if (!r.journal || !journals.some(x => x.code === r.journal && x.active)) issues.push('Ligne ' + n + ' : journal inconnu ou inactif (' + (r.journal || 'absent') + ')');
      const acc = chart.find(a => a.num === r.account);
      if (!acc) issues.push('Ligne ' + n + ' : compte ' + r.account + ' absent du plan comptable du dossier');
      else if (!acc.active) issues.push('Ligne ' + n + ' : compte ' + r.account + ' inactif dans le plan du dossier');
      if (!(r.debit >= 0) || !(r.credit >= 0)) issues.push('Ligne ' + n + ' : montant négatif ou invalide');
      if (r.debit > 0 && r.credit > 0) issues.push('Ligne ' + n + ' : débit et crédit simultanés');
      if (!r.piece) issues.push('Ligne ' + n + ' : numéro de pièce manquant (à compléter, jamais inventé)');
    }
    if (!j.balanced) issues.push('Écriture déséquilibrée : débits ' + j.totalDebit + ' ≠ crédits ' + j.totalCredit);
    if (j.needsHuman) issues.push('Validation humaine requise : ' + j.needsHuman);
    return issues;
  }
};
