/* =============================================================================
 * ScanPro AI — Paramètres, actions, recherche, navigation inférieure et initialisation
 * (scission de l'ancien ui.js ; mêmes portées globales, chargé après le fichier précédent)
 * ========================================================================== */
'use strict';

/* ============================================================= PARAMÈTRES == */
function settingLangs() {
  const s = openSheet({
    title: 'Langues OCR',
    sub: 'Choisissez les langues à reconnaître. Le pack de langue est téléchargé une seule fois.',
    body: `<div class="sheet-list">
      ${[['fra+eng', 'Français + Anglais', 'recommandé'], ['fra', 'Français', ''], ['eng', 'Anglais', ''], ['spa', 'Espagnol', 'nouveau'], ['deu', 'Allemand', 'nouveau'], ['ita', 'Italien', 'nouveau'], ['por', 'Portugais', 'nouveau'], ['fra+eng+spa', 'Français + Anglais + Espagnol', 'multi'], ['fra+eng+deu', 'Français + Anglais + Allemand', 'multi']].map(([k, l, tag]) =>
        `<button data-lang="${k}"><svg class="ico"><use href="#i-text"/></svg>
          <span class="grow">${l}</span>${tag ? `<span class="tag blue">${tag}</span>` : ''}
          ${Settings.get('ocrLangs') === k ? `<span class="tag ok">actif</span>` : ''}</button>`).join('')}
      </div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }]
  });
  $$('[data-lang]', s).forEach(b => b.addEventListener('click', async () => {
    Settings.set('ocrLangs', b.dataset.lang);
    closeSheet();
    await render();
    toast('Langues OCR mises à jour', 'ok');
  }));
}
/* ---- Profil pays : France (PCG, TVA FR) ou Maurice (codes libres, VAT 15 %) -------------------------- */
function settingCountry() {
  const cur = Settings.get('country') || 'FR';
  const opt = (k, l, d) => `<button data-country="${k}"><svg class="ico"><use href="#i-text"/></svg>
      <span class="grow"><b>${l}</b><br><span class="tiny muted">${d}</span></span>${cur === k ? '<span class="tag ok">actif</span>' : ''}</button>`;
  const s = openSheet({
    title: 'Pays et fiscalité',
    sub: 'Choisit les valeurs PAR DÉFAUT du dossier (taux de TVA, comptes proposés, règles bancaires). Ce que vous avez déjà enregistré n’est jamais écrasé.',
    body: `<div class="sheet-list">
      ${opt('FR', 'France', 'Plan comptable général (PCG), TVA 20 / 10 / 5,5 / 2,1 / 0 %.')}
      ${opt('MU', 'Maurice', 'Aucun plan comptable imposé : courte liste de codes libres modifiables, VAT 15 % (0 % taux zéro), devise MUR.')}
    </div>
    <div class="banner info" style="margin-top:12px">${ICON('i-info', 'ico sm')}<span>À Maurice, le plan de comptes est libre : les codes fournis ne sont qu’un point de départ à adapter avec votre comptable (IFRS pour PME, MRA pour la VAT). Aucune décision fiscale n’est prise automatiquement.</span></div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }]
  });
  $$('[data-country]', s).forEach(b => b.addEventListener('click', async () => {
    Settings.set('country', b.dataset.country); closeSheet(); await render(); toast('Pays mis à jour : ' + (b.dataset.country === 'MU' ? 'Maurice' : 'France'), 'ok');
  }));
}

/* ---- OCR renforcé (PaddleOCR) : choix du moteur, installation du pack ---------------------------- */
async function settingOcrEngine() {
  const mo = (n) => (n / 1048576).toFixed(0) + ' Mo';
  const supported = PaddlePack.supported(), installed = supported && await PaddlePack.installed();
  const size = supported ? await PaddlePack.totalBytes() : 0;
  const cur = Settings.get('ocrEngine') || 'tesseract';
  const opt = (k, l, d) => `<button data-engine="${k}" ${k !== 'tesseract' && !installed ? 'disabled' : ''}><svg class="ico"><use href="#i-text"/></svg>
      <span class="grow"><b>${l}</b><br><span class="tiny muted">${d}</span></span>${cur === k ? '<span class="tag ok">actif</span>' : ''}</button>`;
  const s = openSheet({
    title: 'OCR renforcé (PaddleOCR)',
    sub: 'Moteur complémentaire, installé à la demande, qui lit mieux les pages floues, bruitées ou de mauvaise qualité. Tout reste sur cet appareil.',
    body: `<div class="sheet-list">
      ${opt('tesseract', 'Standard — Tesseract', 'Rapide (1 à 2 s par page). Par défaut.')}
      ${opt('hybrid', 'Hybride (recommandé)', `Tesseract d’abord ; relecture par PaddleOCR seulement si la confiance est sous ${OcrHybrid.threshold()} %.`)}
      ${opt('paddle', 'Renforcé seul', 'Toujours PaddleOCR : plus précis sur les pages difficiles, 5 à 10 fois plus lent.')}
    </div>
    <div class="banner ${installed ? 'ok' : 'info'}" style="margin-top:12px">${ICON('i-info', 'ico sm')}
      <span>${!supported ? 'Ce navigateur ne permet pas le pack renforcé (Web Worker, WebAssembly et cache requis, application ouverte en HTTPS).'
        : installed ? '<b>Pack installé</b> — fonctionne hors-ligne.'
        : `Pack à installer : <b>${size ? mo(size) : '≈ 52 Mo'}</b> (téléchargement unique, de préférence en Wi-Fi). Les documents ne sont jamais envoyés.`}
        <br><span class="tiny">Limites : texte manuscrit et colonnes très serrées restent difficiles ; PaddleOCR peut coller des mots entre eux.</span></span></div>
    <div id="packProgress" class="tiny muted" style="margin-top:8px"></div>`,
    actions: [
      ...(supported && !installed ? [{ label: 'Installer le pack', cls: 'primary', act: 'ocr-pack-install', close: false }] : []),
      ...(installed ? [{ label: 'Supprimer le pack', cls: 'ghost', act: 'ocr-pack-remove', close: false }] : []),
      { label: 'Fermer', cls: 'ghost' }]
  });
  $$('[data-engine]', s).forEach(b => b.addEventListener('click', async () => {
    if (b.disabled) return;
    Settings.set('ocrEngine', b.dataset.engine); closeSheet(); await render(); toast('Moteur OCR mis à jour', 'ok');
  }));
}
function settingQuality() {
  const s = openSheet({
    title: 'Qualité des exports',
    sub: 'Elle influe sur la netteté du PDF et la taille du fichier.',
    body: `<div class="sheet-list">
      ${[['high', 'Élevée', '2400 px · fichiers plus lourds'], ['standard', 'Standard', '1600 px · plus rapide']].map(([k, l, d]) =>
        `<button data-q="${k}"><svg class="ico"><use href="#i-image"/></svg>
          <span class="grow"><b>${l}</b><br><span class="tiny muted">${d}</span></span>
          ${Settings.get('quality') === k ? `<span class="tag ok">actif</span>` : ''}</button>`).join('')}
      </div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }]
  });
  $$('[data-q]', s).forEach(b => b.addEventListener('click', async () => {
    Settings.set('quality', b.dataset.q); closeSheet(); await render();
    toast('Qualité enregistrée', 'ok');
  }));
}
function showInfoSheet(kind) {
  const content = {
    roadmap: `<h3 style="font-size:15px">V2 — Capture avancée</h3>
      <p class="small muted">Détection automatique des contours (vision), correction de perspective à 4 points,
      filtres avancés, réorganisation des pages par glisser-déposer.</p>
      <h3 style="font-size:15px">V3 — Assistant IA</h3>
      <p class="small muted">Résumé par modèle de langage, extraction structurée de factures, classement automatique
      et recherche sémantique. <b>Nécessite un backend</b> : la clé API ne doit jamais être dans le navigateur.</p>
      <h3 style="font-size:15px">V4 — Application Android native</h3>
      <p class="small muted">Kotlin + CameraX + ML Kit Text Recognition + PdfDocument/Ghostscript, APK signé,
      stockage scoped, partage Android, mode hors-ligne complet.</p>`,
    permissions: `<div class="sheet-list" style="gap:10px">
      <div><b>Caméra</b><span class="tiny muted">Demandée uniquement au clic sur « Scanner avec la caméra ».
      Refus possible : l'import depuis la galerie reste disponible.</span></div>
      <div><b>Fichiers</b><span class="tiny muted">Le sélecteur du navigateur ne donne accès qu'aux fichiers
      que vous choisissez explicitement.</span></div>
      <div><b>Presse-papiers</b><span class="tiny muted">Uniquement lors d'un clic sur « Copier ».</span></div>
      <div><b>Réseau</b><span class="tiny muted">Nécessaire au premier chargement des bibliothèques et du pack de
      langue OCR. Aucun document n'est transmis.</span></div></div>`,
    help: `<ul class="small" style="padding-left:18px;margin:0;line-height:1.7">
      <li>Éclairez uniformément, évitez les ombres et les reflets.</li>
      <li>Cadrez le document entier, sans doigts sur le texte.</li>
      <li>Utilisez le mode <b>Document</b> pour un contraste net.</li>
      <li>Gardez le téléphone parallèle à la feuille (moins de perspective).</li>
      <li>Pour les factures, un scan droit améliore beaucoup l'extraction.</li>
      <li>Le français et l'anglais sont reconnus ; les autres langues ne sont pas encore incluses.</li></ul>`,
    ia: `<p class="small">Pour activer l'assistant IA avancé, il faut :</p>
      <ul class="small" style="padding-left:18px;line-height:1.7">
        <li>un backend (Node, Python ou serverless) qui détient la clé API ;</li>
        <li>une politique claire de consentement affichée avant tout envoi ;</li>
        <li>un mode « traitement local uniquement » par défaut.</li></ul>
      <p class="small muted">Aucune clé API n'est intégrée dans cette version.</p>`
  }[kind] || '';
  const titles = { roadmap: 'Feuille de route', permissions: 'Permissions', help: 'Aide & bonnes pratiques', ia: 'Activer l\'IA avancée' };
  openSheet({ title: titles[kind], body: content, actions: [{ label: 'Fermer', cls: 'ghost' }] });
}

/* ================================================================ ACTIONS == */
Object.assign(Actions, {
  /* navigation */
  'go-home': () => go('home'),
  'go-docs': () => { App.search = ''; go('docs'); },
  'go-settings': () => go('settings'),
  'go-acc': () => go('acc'),
  'go-back': () => {
    if (App.route === 'detail') go('docs'); else go('home');
  },
  'filter-docs': (el) => { App.docFilter = el.dataset.key; render(); },
  'clear-search': () => { App.search = ''; render(); },
  'open-doc': (el) => { if (App.selectionMode) { const id=el.dataset.id; App.selectedDocs.has(id) ? App.selectedDocs.delete(id) : App.selectedDocs.add(id); render(); return; } App.detailTab = 'preview'; go('detail', el.dataset.id); },
  'doc-menu': (el, e) => { e.stopPropagation(); openDocMenu(el.dataset.id); },

  /* scan */
  'scan-camera': () => openCamera(),
  'import-image': () => importImages(),
  'import-pdf': () => importPdf(),
  'merge-pdfs': () => mergePdfs(),

  /* caméra */
  'camera-close': () => { closeCamera(); $('#captureRoot').innerHTML = ''; App.draft = null; go('home'); },
  'camera-shoot': () => capturePhoto(),
  'burst-toggle': () => toggleBurst(),
  'camera-done': async () => {
    closeCamera();
    if (!App.draft || !App.draft.pages.length) { toast('Aucune page capturée', 'err'); $('#captureRoot').innerHTML = ''; go('home'); return; }
    renderEditor();
  },
  'camera-import-gallery': async () => {
    const files = await pickFiles({ accept: 'image/*', multiple: true });
    if (!files.length) return;
    const n = await importImagesToDraft(files);
    if (n) toast(plural(n, 'page ajoutée', 'pages ajoutées'), 'ok');
  },
  'camera-torch': async () => {
    const track = App.camera.stream && App.camera.stream.getVideoTracks()[0];
    if (!track) return;
    try {
      App.camera.torch = !App.camera.torch;
      await track.applyConstraints({ advanced: [{ torch: App.camera.torch }] });
      $('#torchBtn').style.background = App.camera.torch ? 'rgba(255,255,255,.35)' : '';
    } catch (e) { toast('Torche non disponible sur cet appareil', 'err'); }
  },

  /* éditeur */
  'editor-exit': () => editorExit(),
  'editor-save': async () => {
    const doc = await saveDraft();
    if (!doc) return;
    App.draft = null;
    $('#captureRoot').innerHTML = '';
    App.detailTab = 'preview';
    go('detail', doc.id);
  },
  'editor-select-page': (el) => { App.draft.active = +el.dataset.i; App.draft.cropMode = false; renderEditor(); },
  'editor-remove-page': async (el, e) => {
    e.stopPropagation();
    const i = +el.dataset.i;
    App.draft.pages.splice(i, 1);
    App.draft.active = clamp(App.draft.active, 0, Math.max(0, App.draft.pages.length - 1));
    renderEditor();
  },
  'editor-delete-page': async () => {
    const d = App.draft;
    if (d.pages.length <= 1) { toast('Un document doit conserver au moins une page', 'err'); return; }
    d.pages.splice(d.active, 1);
    d.active = clamp(d.active, 0, d.pages.length - 1);
    renderEditor();
  },
  'editor-add-page': () => editorAddPage(),
  'editor-rotate': () => editorRotate(),
  'editor-corners': () => editorCorners(),
  'editor-deskew': () => editorDeskew(),
  'editor-crop': () => {
    App.draft.cropMode = true;
    App.draft.cropRect = Object.assign({}, App.draft.pages[App.draft.active].crop);
    drawEditorCanvas();
  },
  'editor-adjust': () => editorAdjust(),
  'editor-clean': () => openCleanStudio(),
  'editor-modes': () => openScanModes(),
  'editor-find-dup': () => findDraftDuplicates(),
  'toggle-theme': async (el) => { const next = (Settings.get('theme') === 'dark') ? 'light' : 'dark'; Settings.set('theme', next); document.documentElement.dataset.theme = next; el.classList.toggle('on', next==='dark'); el.setAttribute('aria-checked', next==='dark'); toast('Mode ' + (next==='dark'?'sombre':'clair') + ' activé', 'ok'); },
  'ai-ask': () => answerLocalAssistant(),
  'ai-chip': (el) => { const i=$('#aiAsk'); if(i){ i.value=el.dataset.q || ''; } answerLocalAssistant(); },
  'doc-history': () => { const h=(App.doc.history||[]); openSheet({ title:'Historique des modifications', body: h.length ? h.slice().reverse().map(x=>`<div class="row" style="justify-content:space-between;padding:7px 0"><span>${escapeHtml(x.action)}</span><span class="tiny muted">${fmtDate(x.at)}</span></div>`).join('') : '<p class="small muted">Aucun historique enregistré pour ce document.</p>', actions:[{label:'Fermer',cls:'ghost'}] }); },
  'editor-filter': (el) => editorSetFilter(el.dataset.f),
  'editor-duplicate': async () => {
    const d = App.draft, p = d.pages[d.active];
    d.pages.splice(d.active + 1, 0, Object.assign({}, p, { id: uid('pg') }));
    d.active++;
    renderEditor();
    toast('Page dupliquée', 'ok');
  },
  'editor-ocr': () => editorOcr(),
  'editor-pdf': () => editorGeneratePdf(),

  /* détail */
  'detail-tab': async (el) => {
    App.detailTab = el.dataset.tab;
    await render();
    if (App.detailTab === 'ai') rerenderAiPanels();
  },
  'preview-prev': async () => { App.detailPage = Math.max(0, App.detailPage - 1); await render(); showFullPreview(); },
  'preview-next': async () => { App.detailPage = Math.min(App.docPages.length - 1, App.detailPage + 1); await render(); showFullPreview(); },
  'doc-pdf-download': () => docDownloadPdf(App.doc.id),
  'doc-share-pdf': () => openShareSheet(App.doc.id),
  'doc-share-as': (el) => shareDocumentAs(App.doc.id, el.dataset.fmt),
  'doc-print': () => docPrint(App.doc.id),
  'doc-export-images': () => docExportImages(App.doc.id),
  'doc-ocr': () => docRunOcr(App.doc.id),
  'acc-select': async (el) => { App.accDocId = el.dataset.id; const d = (App.docs||[]).find(x=>x.id===el.dataset.id); if (d) { const full = await Repo.doc(d.id); if (full) { const i = App.docs.findIndex(x=>x.id===d.id); App.docs[i]=full; } } await render(); const anchor = document.querySelector('#accDetail'); if (anchor && anchor.textContent.trim()) { anchor.scrollIntoView({ behavior: 'smooth', block: 'start' }); anchor.style.transition = 'box-shadow .3s'; anchor.style.boxShadow = '0 0 0 2px var(--go, #2563eb)'; setTimeout(() => { anchor.style.boxShadow = ''; }, 1600); } },
  'acc-analyze': () => accAnalyze(App.accDocId),
  'acc-reanalyze-confirm': () => accAnalyze(App.accDocId, { confirmed: true }),
  'acc-entries-confirm': () => { window.__accEntriesConfirmed = true; accExport(App.accDocId, 'entries'); },
  'acc-bankentries-confirm': () => { window.__accBankConfirmed = true; accExport(App.accDocId, 'bankentries'); },
  'acc-accept-suggestion': (el) => accAcceptSuggestion(App.accDocId, +el.dataset.idx, el.dataset.account),
  'acc-apply-similar': (el) => accApplySimilar(App.accDocId, +el.dataset.idx),
  'acc-rule-forget': (el) => { Precompta.forgetLearned(el.dataset.key); render(); toast('Règle apprise annulée (les autres règles sont conservées)', 'ok'); },
  'acc-rule-correct': (el) => { const inp = document.getElementById('learnfix-' + el.dataset.key.replace(/[^a-z0-9]+/gi, '_')); if (inp && inp.value.trim()) { Precompta.correctLearned(el.dataset.key, inp.value.trim()); render(); toast('Règle corrigée : ' + el.dataset.key + ' → ' + inp.value.trim(), 'ok'); } },
  'acc-group-validate': (el) => accGroupConfirm(App.accDocId, el.dataset.idxs, 'validate'),
  'acc-group-validate-rule': (el) => accGroupConfirm(App.accDocId, el.dataset.idxs, 'validate-rule'),
  'acc-group-correct': (el) => accGroupConfirm(App.accDocId, el.dataset.idxs, 'correct'),
  'acc-validate-tx': (el) => accValidateTx(App.accDocId, +el.dataset.idx),
  'acc-filter': (el) => { App.accFilter = el.dataset.f; render(); },
  'acc-triage': (el) => { App.accTriage = el.dataset.f; render(); },
  'acc-automation': () => { Settings.set('accAutomation', Settings.get('accAutomation') === false ? true : false); render(); toast('Automatisation des règles apprises ' + (Settings.get('accAutomation') ? 'activée' : 'désactivée : les règles deviennent des suggestions à confirmer'), 'ok', 5000); },
  'acc-thresholds': () => { const h = document.getElementById('seuilHaut'), m = document.getElementById('seuilMoyen'); if (h && m) { Settings.set('accSeuilHaut', Math.min(99, Math.max(1, +h.value || 85))); Settings.set('accSeuilMoyen', Math.min(98, Math.max(0, +m.value || 55))); render(); toast('Seuils de confiance enregistrés', 'ok'); } },
  'acc-rule-disable': (el) => { Precompta.setLearnedDisabled(el.dataset.key, el.dataset.off !== '1'); render(); toast(el.dataset.off === '1' ? 'Règle réactivée' : 'Règle désactivée (elle reste consultable et peut être réactivée ou supprimée)', 'ok', 5000); },
  'acc-save': () => accSave(App.accDocId),
  'acc-export': (el) => accExport(App.accDocId, el.dataset.fmt),
  'acc-zone': (el) => accShowZone(el),
  'acc-analyze-all': () => accAnalyzeAll(),
  'acc-verify': () => accVerify(App.accDocId),
  'acc-validate': () => accSetValidation(App.accDocId, 'validée'),
  'acc-reject': () => accSetValidation(App.accDocId, 'rejetée'),
  'pc-toggle': (el) => { const c = Precompta.chart(); const a = c.find(x => x.num === el.dataset.num); if (a) { a.active = !a.active; Precompta.saveChart(c); render(); } },
  'pc-rules': () => pcEditRules(),
  'pc-add': () => pcAddAccount(),
  'pc-reset': () => { Precompta._remove(Precompta.KEYS.chart); Precompta._remove(Precompta.KEYS.rules); Precompta._remove(Precompta.KEYS.journals); Precompta._remove(Precompta.KEYS.vat); render(); toast('Plan comptable, journaux et règles réinitialisés aux propositions PCG par défaut', 'ok'); },
  'pc-rules-save': () => pcSaveRules(),
  'pc-add-save': () => pcSaveAccount(),
  'acc-open-doc': async () => { if (App.accDocId) { App.detailTab = 'preview'; go('detail', App.accDocId); } },
  'doc-rename': () => docRename(App.doc.id),
  'doc-delete': () => docDelete(App.doc.id),
  'doc-edit': () => docEdit(App.doc.id),
  'doc-to-images': () => docToImages(App.doc.id),
  'doc-ocr-zone': async () => {
    const p = App.docPages[App.detailPage];
    if (!p) { toast('Aucune page affichable', 'err'); return; }
    const c = await ImageOps.render(p, { maxPx: 2000 });
    ocrZone({ src: c.toDataURL('image/jpeg', 0.95) });
  },
  'editor-ocr-zone': async () => {
    const p = App.draft.pages[App.draft.active];
    if (!p) return;
    const c = await ImageOps.render(p, { maxPx: 2000 });
    ocrZone({ src: c.toDataURL('image/jpeg', 0.95) });
  },
  'toggle-autodetect': async (el) => {
    const v = !(Settings.get('autoDetect') !== false);
    Settings.set('autoDetect', v);
    el.classList.toggle('on', v);
    el.setAttribute('aria-checked', v);
    toast('Détection des contours ' + (v ? 'activée' : 'désactivée'), 'ok');
  },

  /* texte */
  'text-copy': () => copyText(($('#ocrEditor') || {}).value || App.doc.text || ''),
  'text-share': () => shareText(($('#ocrEditor') || {}).value || App.doc.text || ''),
  'text-save': async () => {
    const ta = $('#ocrEditor');
    if (!ta) return;
    App.doc.text = ta.value;
    if (App.doc.ocr && App.doc.ocr.status === 'done') App.doc.ocr.at = App.doc.ocr.at || Date.now();
    await Repo.update(App.doc);
    toast('Texte enregistré', 'ok');
  },
  'text-find': () => {
    const ta = $('#ocrEditor');
    const q = prompt('Rechercher dans le texte :');
    if (!q) return;
    const hay = (ta.value || '').toLowerCase();
    const i = hay.indexOf(q.toLowerCase());
    if (i === -1) { toast('« ' + q + ' » introuvable dans ce texte', 'err'); return; }
    ta.focus();
    ta.setSelectionRange(i, i + q.length);
    const line = ta.value.slice(0, i).split('\n').length;
    ta.scrollTop = Math.max(0, (line - 3) * 22);
    toast('Trouvé (ligne ' + line + ')', 'ok');
  },

  /* IA locale */
  'ai-classify': () => { rerenderAiPanels(); toast('Analyse locale effectuée', 'ok'); },
  'ai-entities': () => { rerenderAiPanels(); toast('Entités extraites', 'ok'); },
  'ai-summary': () => {
    const el = $('#aiSummary');
    if (el) el.innerHTML = `<div class="ai-out">${escapeHtml(AI.summary(App.doc.text) || '—')}</div>`;
    toast('Résumé généré (extractif, hors-ligne)', 'ok');
  },
  'ai-search': () => {
    const q = ($('#aiQuery') || {}).value || '';
    const out = $('#aiSearchOut');
    const hits = AI.search(App.doc.text || '', q);
    if (!out) return;
    if (!hits.length) { out.innerHTML = `<div class="banner info">${ICON('i-info', 'ico sm')}
      <span>Aucune occurrence${q ? ' pour « ' + escapeHtml(q) + ' »' : ''}.</span></div>`; return; }
    out.innerHTML = `<div class="tiny muted mb6">${plural(hits.length, 'occurrence', 'occurrences')}</div>` +
      hits.slice(0, 8).map(h => `<div class="ai-out" style="margin-bottom:6px;font-size:12.5px">…${escapeHtml(h.before)}
        <b style="background:#FEF3C7">${escapeHtml(h.match)}</b>${escapeHtml(h.after)}…</div>`).join('');
  },
  'text-export-txt': () => exportDocText('txt'),
  'text-export-docx': () => exportDocText('docx'),
  'doc-pdf-tools': () => openPdfTools(),
  'doc-favorite': async () => { App.doc.favorite = !App.doc.favorite; App.doc.history = [...(App.doc.history||[]), { at: Date.now(), action: App.doc.favorite ? 'Ajouté aux favoris' : 'Retiré des favoris' }]; await Repo.update(App.doc); await render(); },
  'doc-meta': () => { const d = App.doc; promptSheet({ title: 'Catégorie et étiquettes', label: 'Catégorie', value: d.category || '', sub: 'Après validation, modifiez les étiquettes via le champ suivant.', onOk: async (v) => { d.category = v; d.history=[...(d.history||[]),{at:Date.now(),action:'Catégorie modifiée'}]; await Repo.update(d); await render(); setTimeout(() => promptSheet({ title:'Étiquettes', label:'Étiquettes séparées par des virgules', value:(d.tags||[]).join(', '), onOk: async (tv) => { d.tags = tv.split(',').map(x=>x.trim()).filter(Boolean); await Repo.update(d); await render(); } }), 80); } }); },
  'ai-invoice-demo': () => renderInvoicePanel(),
  'show-ia-requirements': () => showInfoSheet('ia'),

  'docs-sort': () => { const order=['date-desc','date-asc','name','pages','size','type']; App.docSort=order[(order.indexOf(App.docSort)+1)%order.length]; render(); },
  'docs-select-mode': () => { App.selectionMode=!App.selectionMode; if(!App.selectionMode) App.selectedDocs.clear(); render(); },
  'docs-duplicates': () => findDocumentDuplicates(),
  'docs-batch-rename': () => { const docs=selectedDocs(); if(!docs.length) return toast('Sélectionnez au moins un document','err'); promptSheet({ title:'Renommer par lots', label:'Préfixe commun', value:'Document', sub:'Les documents seront nommés Préfixe 01, Préfixe 02…', onOk: async (v) => { for(let i=0;i<docs.length;i++){ docs[i].name=v+' '+String(i+1).padStart(2,'0'); docs[i].history=[...(docs[i].history||[]),{at:Date.now(),action:'Renommé par lots'}]; await Repo.update(docs[i]); } App.selectionMode=false; App.selectedDocs.clear(); await render(); toast('Renommage par lots terminé','ok'); } }); },
  'docs-batch-fav': async () => { const docs=selectedDocs(); if(!docs.length) return toast('Sélectionnez au moins un document','err'); for(const d of docs){ d.favorite=true; await Repo.update(d); } await render(); toast('Favoris mis à jour','ok'); },
  'docs-batch-cat': () => { const docs=selectedDocs(); if(!docs.length) return toast('Sélectionnez au moins un document','err'); promptSheet({ title:'Catégorie par lots', label:'Catégorie', value:'', onOk: async (v) => { for(const d of docs){ d.category=v; await Repo.update(d); } App.selectionMode=false; App.selectedDocs.clear(); await render(); } }); },
  'docs-batch-delete': () => { const docs=selectedDocs(); if(!docs.length) return toast('Sélectionnez au moins un document','err'); confirmSheet({ title:'Supprimer '+docs.length+' document(s) ?', sub:'Suppression définitive du stockage local.', okLabel:'Supprimer', danger:true, onOk: async () => { for(const d of docs) await Repo.remove(d.id); App.selectedDocs.clear(); App.selectionMode=false; await render(); toast('Documents supprimés','ok'); } }); },
  'backup-export': () => exportLibraryBackup(),
  'backup-import': () => importLibraryBackup(),

  'go-tools': () => go('tools'),
  'tool-burst': async () => { await openCamera(); setTimeout(() => { if (!Burst.active) toggleBurst(); }, 1800); },
  'tool-modes': async () => { if (App.draft && App.draft.pages.length) openScanModes(); else { toast('Scannez ou importez une page, puis choisissez un mode', 'err', 4500); await openCamera(); } },
  'tool-doc-pdf': () => openToolDocPicker('pdf', 'Convertir en PDF'),
  'tool-doc-images': () => openToolDocPicker('images', 'Exporter en images'),
  'tool-doc-docx': () => openToolDocPicker('docx', 'Exporter au format Word'),
  'tool-doc-txt': () => openToolDocPicker('txt', 'Exporter le texte'),
  'tool-pdf-pages': () => openToolDocPicker('pdf-tools', 'Extraire des pages PDF'),
  'tool-pdf-signature': () => openToolDocPicker('pdf-tools', 'Signature et filigrane'),
  'tool-doc-clean': () => openToolDocPicker('clean', 'Nettoyage magique'),
  'tool-doc-edit': () => openToolDocPicker('edit', 'Modifier et réorganiser'),
  'tool-doc-zone': () => openToolDocPicker('zone', 'OCR d’une zone'),
  'tool-doc-ocr': () => openToolDocPicker('ocr', 'Extraire le texte OCR'),
  'tool-doc-print': () => openToolDocPicker('print', 'Imprimer un document'),
  'tool-assistant': () => openToolDocPicker('assistant', 'Assistant documentaire local'),

  /* paramètres */
  'set-langs': () => settingLangs(),
  'set-ocr-engine': () => settingOcrEngine(),
  'set-country': () => settingCountry(),
  'ocr-pack-install': async () => {
    const box = $('#packProgress'); const btn = $('[data-act="ocr-pack-install"]'); if (btn) btn.disabled = true;
    try {
      await PaddlePack.install((f, name) => { if (box) box.textContent = 'Téléchargement… ' + Math.round(f * 100) + ' % (' + name + ')'; });
      toast('Pack OCR renforcé installé', 'ok'); closeSheet(); await render(); settingOcrEngine();
    } catch (e) { if (btn) btn.disabled = false; if (box) box.textContent = ''; toast('Installation impossible : ' + (e.message || e), 'err', 7000); }
  },
  'ocr-pack-remove': async () => { await PaddlePack.remove(); if (Settings.get('ocrEngine') !== 'tesseract') Settings.set('ocrEngine', 'tesseract'); toast('Pack supprimé', 'ok'); closeSheet(); await render(); },
  'doc-ocr-boost': async () => {
    if (!(await PaddlePack.installed())) { settingOcrEngine(); toast('Installez d’abord le pack OCR renforcé.', 'info', 4500); return; }
    OcrHybrid.forceNext = 'paddle'; docRunOcr(App.doc.id);
  },
  'set-quality': () => settingQuality(),
  'toggle-autoocr': async (el) => {
    Settings.set('autoOcr', !Settings.get('autoOcr'));
    el.classList.toggle('on', Settings.get('autoOcr'));
    el.setAttribute('aria-checked', Settings.get('autoOcr'));
    toast('OCR automatique ' + (Settings.get('autoOcr') ? 'activé' : 'désactivé'), 'ok');
  },
  'clear-all': () => confirmSheet({
    title: 'Tout supprimer ?',
    sub: 'Tous les documents, pages et textes stockés dans ce navigateur seront effacés définitivement.',
    okLabel: 'Tout supprimer', danger: true,
    onOk: async () => {
      await Store.clearAll();
      App.docs = [];
      toast('Stockage local vidé', 'ok');
      go('home');
    }
  }),
  'show-permissions': () => showInfoSheet('permissions'),
  'show-roadmap': () => showInfoSheet('roadmap'),
  'show-help': () => showInfoSheet('help')
});

/* ------------------------------------------- modes de scan et doublons -- */
const SCAN_MODES = {
  facture: { label: 'Facture / reçu', apply: p => { p.filter = 'doc'; p.cleanup = { enabled: true, strength: .65, denoise: true, sharpen: true, illumination: true }; } },
  carte: { label: 'Carte de visite', apply: p => { p.filter = 'vivid'; p.cleanup = { enabled: true, strength: .3, denoise: true, sharpen: true, illumination: true }; p.adj = { b: 1.02, c: 1.12 }; } },
  tableau: { label: 'Tableau blanc', apply: p => { p.filter = 'shadow'; p.cleanup = { enabled: true, strength: .45, denoise: true, sharpen: true, illumination: true }; } },
  admin: { label: 'Document administratif', apply: p => { p.filter = 'doc'; p.cleanup = { enabled: true, strength: .4, denoise: true, sharpen: true, illumination: true }; } },
  photo: { label: 'Photo / couleur', apply: p => { p.filter = 'vivid'; p.cleanup = null; } }
};
function openScanModes() {
  const d = App.draft, p = d && d.pages[d.active]; if (!p) return;
  const s = openSheet({ title: 'Modes de numérisation', sub: 'Applique un préréglage réel à la page active. Le mode livre avec correction de courbure n’est pas disponible.', body: `<div class="sheet-list">${Object.entries(SCAN_MODES).map(([k,v])=>`<button data-mode="${k}"><span class="grow">${v.label}</span>${ICON('i-chevron','ico sm')}</button>`).join('')}</div>`, actions: [{ label: 'Fermer', cls: 'ghost' }] });
  $$('[data-mode]', s).forEach(b => b.addEventListener('click', async () => { SCAN_MODES[b.dataset.mode].apply(p); p.thumb = await ImageOps.thumb(await ImageOps.render(p,{maxPx:400}).then(c=>c.toDataURL('image/jpeg',.7))); closeSheet(); renderEditor(); toast('Mode appliqué : ' + SCAN_MODES[b.dataset.mode].label, 'ok'); }));
}
async function findDraftDuplicates() {
  const d = App.draft; if (!d || d.pages.length < 2) { toast('Ajoutez au moins deux pages pour détecter les doublons'); return; }
  busyBar(true);
  const fps = [];
  for (const p of d.pages) fps.push(await Vision.fingerprint(p.src));
  busyBar(false);
  const pairs = [];
  for (let i=0;i<fps.length;i++) for (let j=i+1;j<fps.length;j++) { const dist = Vision.hamming(fps[i].bits, fps[j].bits); if (dist <= 10) pairs.push({ i, j, dist }); }
  const s = openSheet({ title: 'Pages en double', sub: pairs.length ? 'Pages visuellement très proches détectées. Vérifiez avant suppression.' : 'Aucune page en double détectée.', body: pairs.length ? pairs.map(x=>`<div class="row" style="justify-content:space-between;padding:8px 0"><span>Page ${x.i+1} ≈ Page ${x.j+1} <span class="tiny muted">(distance ${x.dist})</span></span><button class="btn xs danger" data-del-dup="${x.j}">Supprimer la page ${x.j+1}</button></div>`).join('') : '<p class="small muted">Les empreintes perceptuelles des pages ne correspondent pas.</p>', actions: [{ label: 'Fermer', cls: 'ghost' }] });
  $$('[data-del-dup]', s).forEach(b => b.addEventListener('click', () => { const idx=+b.dataset.delDup; d.pages.splice(idx,1); d.active=clamp(d.active,0,d.pages.length-1); closeSheet(); renderEditor(); toast('Page en double supprimée', 'ok'); }));
}
async function answerLocalAssistant() {
  const q = ($('#aiAsk') || {}).value || ''; const doc = App.doc; if (!doc) return;
  const out = $('#aiAnswer'); if (!out) return;
  const text = doc.text || ''; const low = q.toLowerCase();
  if (!text.trim()) { out.innerHTML = 'Lancez d’abord l’OCR : l’assistant local travaille uniquement sur le texte réellement extrait.'; return; }
  if (/tradu|translate|anglais|english/.test(low)) { out.innerHTML = '<b>Traduction non disponible localement.</b> Elle nécessiterait un service distant avec consentement explicite ; aucun texte n’a été envoyé.'; return; }
  if (/facture|numéro|numero|montant|tva|total/.test(low)) { const inv = AI.extractInvoice(text); out.innerHTML = `<b>Extraction facture locale :</b><br>` + Object.entries(inv).filter(([k])=>k!=='disclaimer').map(([k,v])=>`${escapeHtml(k)} : ${escapeHtml(v)}`).join('<br>'); return; }
  if (/date|échéance|echeance/.test(low)) { const e = AI.entities(text); out.innerHTML = '<b>Dates détectées :</b> ' + escapeHtml(e.dates.join(', ') || 'Non détecté'); return; }
  if (/résume|resume|synthèse|synthese/.test(low)) { out.innerHTML = '<b>Résumé local extractif :</b><br>' + escapeHtml(AI.summary(text)); return; }
  if (/classe|type|catégorie|categorie/.test(low)) { const c = AI.classify(text); out.innerHTML = `<b>Classification locale :</b> ${escapeHtml(c.label)} (confiance estimée ${c.confidence} %)`; return; }
  const hits = AI.search(text, q.replace(/^(trouve|recherche|cherche|où est|ou est)\s+/i,''));
  out.innerHTML = hits.length ? hits.slice(0,5).map(h=>`…${escapeHtml(h.before)}<b>${escapeHtml(h.match)}</b>${escapeHtml(h.after)}…`).join('<br><br>') : 'Aucun passage correspondant trouvé dans le texte OCR.';
}

/* --------------------------------------- V2.4 sauvegarde / bibliothèque -- */
async function blobToDataUrl(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); }); }
async function exportLibraryBackup() {
  if (typeof JSZip === 'undefined') { toast('JSZip indisponible pour la sauvegarde', 'err'); return; }
  try {
    busyBar(true);
    const docs = await Store.all('docs'); const pages = await Store.all('pages'); const rawFiles = await Store.all('files');
    const files = [];
    for (const f of rawFiles) if (f.blob) files.push({ id: f.id, name: f.name, dataUrl: await blobToDataUrl(f.blob) });
    const manifest = { app: 'ScanPro AI', kind: 'scanpro-backup', version: 1, exportedAt: new Date().toISOString(), docs, pages, files };
    const zip = new JSZip(); zip.file('scanpro-backup.json', JSON.stringify(manifest));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    busyBar(false); downloadBlob(blob, 'scanpro-sauvegarde-' + new Date().toISOString().slice(0,10) + '.zip');
    toast('Sauvegarde exportée : ' + plural(docs.length, 'document', 'documents'), 'ok');
  } catch (e) { busyBar(false); toast('Sauvegarde impossible : ' + e.message, 'err', 6000); }
}
async function importLibraryBackup() {
  const files = await pickFiles({ accept: '.zip,application/zip', multiple: false });
  if (!files.length) return;
  try {
    if (typeof JSZip === 'undefined') throw new Error('JSZip indisponible');
    busyBar(true);
    const zip = await JSZip.loadAsync(files[0]);
    const entry = zip.file('scanpro-backup.json');
    if (!entry) throw new Error('archive invalide : scanpro-backup.json introuvable');
    const manifest = JSON.parse(await entry.async('string'));
    if (manifest.kind !== 'scanpro-backup' || !Array.isArray(manifest.docs) || !Array.isArray(manifest.pages)) throw new Error('archive ScanPro non reconnue');
    const idMap = new Map();
    for (const d of manifest.docs) idMap.set(d.id, uid('doc'));
    let imported = 0;
    for (const old of manifest.docs) {
      const doc = { ...old, id: idMap.get(old.id), history: [...(old.history || []), { at: Date.now(), action: 'Restauré depuis une sauvegarde' }] };
      await Store.put('docs', doc); imported++;
    }
    for (const pg of manifest.pages) if (idMap.has(pg.docId)) await Store.put('pages', { ...pg, id: uid('pg'), docId: idMap.get(pg.docId) });
    for (const f of manifest.files || []) if (idMap.has(f.id) && f.dataUrl) await Store.put('files', { id: idMap.get(f.id), name: f.name, blob: dataUrlToBlob(f.dataUrl) });
    App.docs = await Repo.list(); busyBar(false);
    toast('Sauvegarde restaurée : ' + plural(imported, 'document ajouté', 'documents ajoutés'), 'ok', 5000);
    go('docs');
  } catch (e) { busyBar(false); toast('Restauration impossible : ' + e.message, 'err', 7000); }
}
async function findDocumentDuplicates() {
  const entries = [];
  busyBar(true);
  for (const d of App.docs) {
    const ps = await Repo.pages(d.id);
    const src = ps[0]?.src || d.thumb;
    if (src) { try { entries.push({ doc: d, fp: await Vision.fingerprint(src) }); } catch (e) {} }
  }
  busyBar(false);
  const pairs = [];
  for (let i=0;i<entries.length;i++) for (let j=i+1;j<entries.length;j++) { const dist=Vision.hamming(entries[i].fp.bits, entries[j].fp.bits); if (dist<=10) pairs.push({a:entries[i].doc,b:entries[j].doc,dist}); }
  const sh = openSheet({ title:'Documents en double', sub:pairs.length?'Documents dont la première page est visuellement très proche.':'Aucun document en double détecté.', body:pairs.length?pairs.map((x,i)=>`<div class="row" style="justify-content:space-between;gap:8px;padding:8px 0"><span>« ${escapeHtml(x.a.name)} » ≈ « ${escapeHtml(x.b.name)} » <span class="tiny muted">(distance ${x.dist})</span></span><button class="btn xs danger" data-del-doc-dup="${i}">Supprimer le 2e</button></div>`).join(''):'<p class="small muted">Comparaison effectuée sur la première page de chaque document.</p>', actions:[{label:'Fermer',cls:'ghost'}] });
  $$('[data-del-doc-dup]', sh).forEach(b=>b.addEventListener('click', async () => { const x=pairs[+b.dataset.delDocDup]; await Repo.remove(x.b.id); App.selectedDocs.delete(x.b.id); closeSheet(); await render(); toast('Document en double supprimé', 'ok'); }));
}
function selectedDocs() { return App.docs.filter(d => App.selectedDocs.has(d.id)); }

/* ------------------------------------------------------- menu Outils V2.6 -- */
function openToolDocPicker(kind, title) {
  if (!App.docs.length) { toast('Créez ou importez d’abord un document', 'err'); go('docs'); return; }
  const sh = openSheet({ title, sub:'Choisissez le document à traiter. L’original reste conservé.', body:`<div class="sheet-list">${App.docs.map(d=>`<button data-tool-doc="${escapeHtml(d.id)}"><span class="grow">${escapeHtml(d.name)}</span><span class="tiny muted">${plural(d.pageCount||0,'page','pages')}</span></button>`).join('')}</div>`, actions:[{label:'Annuler',cls:'ghost'}] });
  $$('[data-tool-doc]', sh).forEach(btn => btn.addEventListener('click', async () => {
    const id = btn.dataset.toolDoc; closeSheet();
    const doc = await Repo.doc(id); if (!doc) return;
    if (kind === 'pdf') return docDownloadPdf(id);
    if (kind === 'images') return docExportImages(id);
    if (kind === 'print') return docPrint(id);
    if (kind === 'ocr') return docRunOcr(id);
    if (kind === 'edit' || kind === 'modes') { await docEdit(id); if (kind === 'modes') setTimeout(() => openScanModes(), 450); return; }
    if (kind === 'docx' || kind === 'txt') {
      App.doc = doc; App.detailTab = 'text'; await go('detail', id);
      if (!doc.text || !doc.text.trim()) { toast('Lancez d’abord l’OCR depuis l’onglet Texte', 'err', 4500); return; }
      return exportDocText(kind);
    }
    await go('detail', id);
    setTimeout(async () => {
      if (kind === 'clean') { await docEdit(id); setTimeout(() => openCleanStudio(), 450); }
      else if (kind === 'pdf-tools') openPdfTools();
      else if (kind === 'zone') { const el = document.querySelector('[data-act="doc-ocr-zone"]'); if (el) el.click(); }
      else if (kind === 'assistant') { App.detailTab = 'ai'; await render(); }
    }, 80);
  }));
}

/* ---------------------------------------------- exports texte / facture -- */
async function makeDocxBlob(text, title = 'Document ScanPro AI') {
  if (typeof JSZip === 'undefined') throw new Error('JSZip indisponible pour le DOCX');
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const paras = String(text || '').split(/\n/).map(line => `<w:p><w:r><w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.folder('_rels').file('.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.folder('word').file('document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:b/><w:t>${esc(title)}</w:t></w:r></w:p>${paras}</w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
async function exportDocText(format) {
  const text = ($('#ocrEditor') || {}).value || (App.doc && App.doc.text) || '';
  if (!text.trim()) { toast('Aucun texte à exporter', 'err'); return; }
  const base = slugify((App.doc && App.doc.name) || 'document');
  try {
    if (format === 'docx') downloadBlob(await makeDocxBlob(text, App.doc ? App.doc.name : 'Document'), base + '.docx');
    else downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), base + '.txt');
    toast('Export ' + format.toUpperCase() + ' téléchargé', 'ok');
  } catch (e) { toast('Export impossible : ' + e.message, 'err'); }
}
function renderInvoicePanel() {
  const out = $('#aiInvoiceOut'); if (!out || !App.doc) return;
  const inv = AI.extractInvoice(App.doc.text || '');
  const labels = { supplier: 'Fournisseur', company: 'Entreprise', invoiceNumber: 'Numéro de facture', issueDate: "Date d'émission", dueDate: "Date d'échéance", totalHT: 'Montant HT', vatRate: 'Taux TVA', vatAmount: 'Montant TVA', totalTTC: 'Montant TTC', currency: 'Devise', siret: 'SIREN / SIRET', orderRef: 'Référence commande' };
  out.innerHTML = `<div class="invoice-grid">${Object.keys(labels).map(k => `<label>${labels[k]}<input data-inv="${k}" value="${escapeHtml(inv[k])}"></label>`).join('')}</div>
    <p class="tiny muted">${escapeHtml(inv.disclaimer)} Les champs absents affichent « Non détecté » et ne sont jamais inventés.</p>
    <div class="btn-row"><button class="btn xs soft" id="invCsv">Exporter CSV</button><button class="btn xs soft" id="invJson">Exporter JSON</button></div>`;
  const read = () => Object.fromEntries($$('[data-inv]', out).map(i => [i.dataset.inv, i.value]));
  $('#invCsv', out).addEventListener('click', () => downloadBlob(new Blob([AI.invoiceCsv(read())], { type: 'text/csv;charset=utf-8' }), slugify(App.doc.name) + '-facture.csv'));
  $('#invJson', out).addEventListener('click', () => downloadBlob(new Blob([JSON.stringify(read(), null, 2)], { type: 'application/json' }), slugify(App.doc.name) + '-facture.json'));
}

async function accLoadPagesWords(doc) {
  try {
    const pages = await Repo.pages(doc.id);
    if (pages && pages.length && pages.some(p => p.ocrWords)) return pages.map(p => p.ocrWords || []);
  } catch (e) {}
  return doc.ocrWordBoxes || null;
}
function accSnapshot(doc) { return String(doc.text || '').slice(0, 400); }
function accMergeCorrections(oldData, newData) {
  if (!oldData || !newData) return newData;
  for (const [k, f] of Object.entries(oldData.fields || {})) {
    if (f && f.status === 'corrige' && newData.fields && newData.fields[k]) newData.fields[k] = { ...newData.fields[k], value: f.value, status: 'corrige', confidence: f.confidence };
  }
  return newData;
}
async function accAnalyze(docId, opts = {}) {
  const doc = await Repo.doc(docId);
  if (doc && doc.acc && !opts.confirmed && !opts.batch) {
    const sh = openSheet({ title: 'Réanalyser ce document ?', sub: 'La reconnaissance sera relancée. Les champs que vous avez corrigés manuellement seront conservés ; les autres seront recalculés.',
      body: '<p class="small muted">Dernière analyse : ' + (doc.acc.at ? new Date(doc.acc.at).toLocaleString('fr-FR') : 'Non reconnu') + (doc.acc.edited ? ' · contient des corrections manuelles' : '') + '</p>',
      actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Réanalyser', cls: 'go', act: 'acc-reanalyze-confirm', close: true }] });
    return;
  }
  if (!doc) return;
  if (!doc.text || !doc.text.trim()) { toast("Lancez d'abord l'OCR depuis le document (onglet Texte OCR), puis revenez dans Comptabilité.", 'err', 5000); App.accDocId = docId; await render(); return; }
  const pagesWords = await accLoadPagesWords(doc);
  const typeSel = $('#accTypeSel'); const forced = (typeSel && typeSel.value !== 'auto') ? typeSel.value : (App.accType && App.accType !== 'auto' ? App.accType : null);
  const autoType = Acc.classifyType(doc.text).type;
  const effType = forced || autoType;
  let data;
  if (effType === 'releve_bancaire') data = Acc.extractBank(doc.text, pagesWords);
  else if (effType === 'bulletin_salaire') data = Acc.extractPayroll(doc.text, pagesWords);
  else if (effType === 'bilan' || effType === 'compte_resultat') data = Acc.extractFinancial(doc.text, effType, pagesWords);
  else if (effType === 'pret_echeancier' || effType === 'amort_emprunt') data = Acc.extractLoan(doc.text, pagesWords);
  else if (effType === 'amort_immobilisation') data = Acc.extractAssets(doc.text, pagesWords);
  else if (effType === 'note_frais') data = Acc.extractExpenses(doc.text, pagesWords);
  else data = Acc.extractInvoice(doc.text, pagesWords);
  data.requestedType = effType;
  if (!data.fields) data.fields = {};
  if (!data.fields.docType && data.docType) data.fields.docType = { value: (Acc.TYPES.find(x => x[0] === data.docType) || [])[1] || data.docType, confidence: data.proposedType ? data.proposedType.confidence : 70, page: 0, zone: null, status: 'reconnu' };
  if (forced) {
    data.docType = forced;
    data.fields.docType = { value: (Acc.TYPES.find(x => x[0] === forced) || [])[1] || forced, confidence: 100, page: 0, zone: null, status: 'corrige' };
  }
  for (const f of Object.values(data.fields || {})) if (f && !f.source) f.source = 'OCR Tesseract (local)';
  const merged = doc.acc ? accMergeCorrections(doc.acc.data, data) : data;
  doc.acc = { version: 2, firstAt: doc.acc ? (doc.acc.firstAt || doc.acc.at) : Date.now(), at: Date.now(), edited: !!(doc.acc && doc.acc.edited), textSnapshot: accSnapshot(doc), data: merged };
  doc.history = doc.history || []; doc.history.push({ at: Date.now(), action: 'Analyse comptable (' + ((Acc.TYPES.find(x => x[0] === data.docType) || [])[1] || data.docType) + ')' });
  await Repo.update(doc);
  App.docs = await Repo.list();
  App.accDocId = docId;
  await render();
  toast('Reconnaissance structurée terminée — vérifiez les champs avant export', 'ok', 4000);
}
async function accReadForm(doc) {
  const data = JSON.parse(JSON.stringify(doc.acc.data));
  $$('[data-acc-field]').forEach(i => {
    const k = i.dataset.accField;
    const prev = data.fields[k] || {};
    const v = i.value.trim();
    data.fields[k] = { ...prev, value: v ? v : Acc.NR, status: v ? 'corrige' : 'non-reconnu', confidence: v ? Math.max(prev.confidence || 0, 0) : 0 };
    if (k !== 'docType' && prev.zone) data.fields[k].zone = prev.zone;
  });
  const sel = $('#accTypeSel'); if (sel) { data.docType = sel.value; data.fields.docType.value = (Acc.TYPES.find(x => x[0] === sel.value) || [])[1] || sel.value; }
  $$('[data-acc-loan]').forEach(i => {
    const [idx, field] = i.dataset.accLoan.split(':');
    const r = (data.scheduleRows || [])[+idx]; if (!r) return;
    r[field] = field === 'date' ? i.value : Acc.parseAmount(i.value); r.status = 'corrige';
  });
  $$('[data-acc-asset]').forEach(i => {
    const [idx, field] = i.dataset.accAsset.split(':');
    const r = (data.assetRows || [])[+idx]; if (!r) return;
    r[field] = (field === 'label' || field === 'serviceDate') ? i.value : Acc.parseAmount(i.value); r.status = 'corrige';
  });
  $$('[data-acc-fin]').forEach(i => {
    const [idx, field] = i.dataset.accFin.split(':');
    const r = (data.statementRows || [])[+idx]; if (!r) return;
    r[field] = (field === 'label' || field === 'account' || field === 'section') ? i.value : Acc.parseAmount(i.value);
    r.status = 'corrige';
  });
  $$('[data-acc-tx]').forEach(i => {
    const [idx, field] = i.dataset.accTx.split(':');
    const x = (data.transactions || [])[+idx]; if (!x) return;
    x[field] = (field === 'label' || field === 'date' || field === 'valueDate' || field === 'account' || field === 'nature') ? i.value : Acc.parseAmount(i.value);
    x.status = 'corrige';
  });
  $$('[data-acc-line]').forEach(i => {
    const [idx, field] = i.dataset.accLine.split(':');
    const l = data.lines[+idx]; if (!l) return;
    l[field] = field === 'description' ? i.value : Acc.parseAmount(i.value);
    l.status = 'corrige';
  });
  return data;
}
/* V2.23 — Apprentissage CONTRÔLÉ. On calcule d'abord, sans rien persister, les règles
   que les corrections explicites feraient mémoriser (mêmes conditions qu'en V2.17/V2.18 :
   compte différent de la proposition automatique, ou nature explicitement corrigée).
   L'utilisateur voit chaque règle avant de choisir de la mémoriser ou non. */
function accRuleCandidates(prevDataSnapshot, data) {
  if (!data || data.kind !== 'bank') return { candidates: [], notices: [] };
  const baseline = Acc.bankProposals(Object.assign({}, prevDataSnapshot, { transactions: (prevDataSnapshot.transactions || []).map(x => Object.assign({}, x, { account: undefined })) }));
  const candidates = [], notices = [];
  const learned = Precompta.learned();
  (data.transactions || []).forEach((tx, i) => {
    const prevTx0 = (prevDataSnapshot.transactions || [])[i] || {};
    if (tx.validated && prevTx0.account && tx.account !== prevTx0.account) {
      tx.validated = false; delete tx.validatedAt;
      notices.push('Imputation validée modifiée (ligne ' + (i + 1) + ') : elle repasse en proposition');
    }
    if (!tx.account) return;
    const auto = baseline[i] && baseline[i].counterAccount;
    const prevTx = (prevDataSnapshot.transactions || [])[i] || {};
    // V2.18 : classer explicitement la nature est aussi un acte de validation
    // qui fonde une règle bénéficiaire+nature, même si le compte proposé était déjà le bon.
    const explicitNature = tx.nature && Precompta.canonNature(tx.nature) !== 'inconnue' && tx.nature !== prevTx.nature;
    if (auto && String(auto) === String(tx.account) && !explicitNature) { delete tx.account; return; } // proposition automatique non modifiée : elle reste une proposition, pas une affectation utilisateur
    const direction = tx.debit != null ? 'sortie' : (tx.credit != null ? 'entree' : null);
    const nature = Precompta.natureOf(tx.label, direction, tx.nature);
    const key = Precompta.learnKey(tx.label, direction, nature);
    const acct = Precompta.account(tx.account);
    const prev = learned[key];
    const prevAccount = prev ? (typeof prev === 'string' ? prev : prev.account) : null;
    // Une règle identique (même clé, même compte, active) existe déjà : inutile de la redemander.
    if (prev && prevAccount === String(tx.account) && !(typeof prev === 'object' && prev.disabled)) return;
    candidates.push({
      line: i + 1, label: String(tx.label || '').slice(0, 90), account: String(tx.account),
      accountLabel: acct ? acct.label : 'absent du plan du dossier',
      tokens: Precompta.beneficiaryTokens(tx.label).slice().sort(), direction, nature, key,
      learnable: !!key,
      conflict: !!(prevAccount && prevAccount !== String(tx.account)),
      previousAccount: prevAccount
    });
  });
  return { candidates, notices };
}
/* Rendu de l'aperçu des règles, utilisé par la fiche de mémorisation (aucun effet de bord). */
function accRulePreviewHtml(candidates) {
  const learnable = candidates.filter(c => c.learnable);
  const blocked = candidates.filter(c => !c.learnable);
  const item = (c) => '<li class="small" style="margin:4px 0"><b>' + escapeHtml(c.account) + ' — ' + escapeHtml(c.accountLabel) + '</b><br>'
    + '<span class="tiny muted">Bénéficiaire : ' + escapeHtml(c.tokens.join(' ') || '—') + ' · sens : ' + escapeHtml(c.direction || 'tout sens') + ' · nature : ' + escapeHtml(c.nature || 'inconnue') + '</span><br>'
    + '<span class="tiny muted">Opération ligne ' + c.line + ' : « ' + escapeHtml(c.label) + ' »</span>'
    + (c.conflict ? '<br><span class="chip err">conflit avec la règle existante ' + escapeHtml(c.previousAccount) + ' : non résolu automatiquement</span>' : '') + '</li>';
  return (learnable.length ? '<p class="small muted">Règle(s) qui seraient mémorisées sur cet appareil :</p><ul style="padding-left:18px;margin:6px 0;max-height:220px;overflow:auto">' + learnable.map(item).join('') + '</ul>' : '')
    + (blocked.length ? '<div class="banner warn"><span>' + blocked.length + ' correction(s) ne peuvent pas fonder de règle (bénéficiaire non identifiable, libellé trop générique) : l’affectation est conservée, aucune règle n’est créée.</span></div>' : '');
}
async function accSave(docId) {
  const doc = await Repo.doc(docId);
  if (!doc || !doc.acc) return;
  const prevType = doc.acc.data.docType;
  const prevFields = JSON.parse(JSON.stringify((doc.acc.data && doc.acc.data.fields) || {}));
  const prevDataSnapshot = JSON.parse(JSON.stringify(doc.acc.data || {}));
  doc.acc.data = await accReadForm(doc);
  // Historique des corrections (V2.15) : ancienne -> nouvelle valeur, daté, par champ.
  doc.acc.history = doc.acc.history || [];
  for (const [k, f] of Object.entries(doc.acc.data.fields || {})) {
    const before = prevFields[k] ? prevFields[k].value : undefined;
    if (before !== undefined && String(before) !== String(f.value)) doc.acc.history.push({ at: Date.now(), field: k, old: before, new: f.value });
  }
  if (doc.acc.history.length > 200) doc.acc.history = doc.acc.history.slice(-200);
  const { candidates, notices } = accRuleCandidates(prevDataSnapshot, doc.acc.data);
  // Contexte conservé pour la fiche : les données lues du formulaire et l'historique préparé
  // sont transportés tels quels (aucun Repo.update avant le choix de l'utilisateur : annuler
  // ne doit rien persister ; aucune relecture de formulaire ni mutation n'est refaite ensuite).
  App._pendingSave = { docId, prevType, prevDataSnapshot, candidates, notices, hasRule: candidates.some(c => c.learnable),
    preparedData: doc.acc.data, preparedHistory: doc.acc.history };
  if (!candidates.some(c => c.learnable)) { await accSaveFinalize(docId, false); return; }
  openSheet({
    title: 'Mémoriser une règle pour ces corrections ?',
    sub: candidates.filter(c => c.learnable).length + ' règle(s) candidate(s). Aucune n’est mémorisée sans votre choix explicite.',
    body: accRulePreviewHtml(candidates)
      + (notices.length ? '<div class="banner info"><span>' + notices.map(escapeHtml).join('<br>') + '</span></div>' : '')
      + '<p class="tiny muted">Vos corrections de comptes sont enregistrées dans les deux cas. « Sans mémoriser » n’crée aucune règle ; les prochaines opérations similaires redeviendront de simples propositions.</p>',
    actions: [
      { label: 'Annuler', cls: 'ghost' },
      { label: 'Enregistrer sans mémoriser', cls: 'soft', act: 'acc-save-no-memo', close: false },
      { label: 'Enregistrer et mémoriser', cls: 'go', act: 'acc-save-memo', close: false }
    ],
    onMount: (sheet) => {
      sheet.querySelector('[data-act="acc-save-no-memo"]').addEventListener('click', async () => { closeSheet(); await accSaveFinalize(docId, false); }, { once: true });
      sheet.querySelector('[data-act="acc-save-memo"]').addEventListener('click', async () => { closeSheet(); await accSaveFinalize(docId, true); }, { once: true });
    }
  });
}
async function accSaveFinalize(docId, memorize) {
  const pending = App._pendingSave || {};
  const doc = await Repo.doc(docId);
  if (!doc || !doc.acc) { App._pendingSave = null; return; }
  // Les données lues du formulaire et les candidats ont été préparés par accSave.
  if (pending.docId !== docId || !pending.preparedData) { App._pendingSave = null; return; }
  // Application des corrections préparées (identiques quel que soit le choix de mémorisation).
  doc.acc.data = pending.preparedData;
  doc.acc.history = pending.preparedHistory || doc.acc.history;
  const learnLog = [];
  if (memorize && doc.acc.data && doc.acc.data.kind === 'bank') {
    for (const c of pending.candidates || []) {
      if (!c.learnable) continue;
      const r = Precompta.learnFromLabel(c.label, c.account, { direction: c.direction, nature: c.nature });
      if (r && (r.ok || r.conflict)) learnLog.push(r);
    }
  }
  if (pending.prevType && doc.acc.data.docType !== pending.prevType) toast('Type modifié : pensez à « Réanalyser » pour recalculer les champs compatibles avec le nouveau type.', 'err', 6000);
  doc.acc.edited = true;
  doc.acc.savedAt = Date.now();
  if (learnLog.length) { doc.acc.history = doc.acc.history || []; for (const r of learnLog) doc.acc.history.push({ at: Date.now(), field: 'apprentissage', old: '', new: (r.conflict ? 'CONFLIT ' : 'règle apprise ') + r.key }); }
  if (pending.notices && pending.notices.length) { doc.acc.history = doc.acc.history || []; pending.notices.forEach(n => doc.acc.history.push({ at: Date.now(), field: 'apprentissage', old: '', new: n })); }
  doc.history = doc.history || []; doc.history.push({ at: Date.now(), action: memorize ? 'Correction comptable enregistrée (avec mémorisation de règle)' : 'Correction comptable enregistrée (sans mémorisation)' });
  await Repo.update(doc);
  App._pendingSave = null;
  App.docs = await Repo.list();
  await render();
  toast(memorize
    ? 'Corrections enregistrées — ' + learnLog.filter(r => r.ok).length + ' règle(s) mémorisée(s)' + (learnLog.some(r => r.conflict) ? ', conflit signalé à corriger' : '')
    : 'Corrections enregistrées — aucune règle mémorisée (vous pourrez le faire ultérieurement)', memorize && learnLog.some(r => r.conflict) ? 'err' : 'ok', 5500);
}


async function accAcceptSuggestion(docId, idx, account) {
  const doc = await Repo.doc(docId); if (!doc || !doc.acc || !account) return;
  const tx = (doc.acc.data.transactions || [])[idx]; if (!tx) return;
  tx.account = account;
  const direction = tx.debit != null ? 'sortie' : (tx.credit != null ? 'entree' : null);
  const prop = Acc.bankProposals(doc.acc.data)[idx];
  if (prop && prop.suggestion && prop.suggestion.nature && Precompta.canonNature(tx.nature || '') === 'inconnue') tx.nature = prop.suggestion.nature;
  const nature = Precompta.natureOf(tx.label, direction, tx.nature);
  const key = Precompta.learnKey(tx.label, direction, nature);
  const acct = Precompta.account(account);
  doc.acc.edited = true; doc.history = doc.history || [];
  doc.history.push({ at: Date.now(), action: 'Suggestion comptable acceptée explicitement (' + account + ')' });
  await Repo.update(doc); App.docs = await Repo.list(); await render();
  // V2.23 — la mémorisation devient un choix explicite avec aperçu de la règle.
  if (!key) { toast('Suggestion acceptée : ' + account + ' affecté (libellé trop générique : aucune règle mémorisable)', 'ok', 5500); return; }
  const candidate = { line: idx + 1, label: String(tx.label || '').slice(0, 90), account: String(account), accountLabel: acct ? acct.label : 'absent du plan du dossier', tokens: Precompta.beneficiaryTokens(tx.label).slice().sort(), direction, nature, key, learnable: true, conflict: false };
  openSheet({
    title: 'Mémoriser cette règle ?',
    sub: 'L’affectation est déjà enregistrée. La règle ne sera créée que si vous le confirmez.',
    body: accRulePreviewHtml([candidate]),
    actions: [
      { label: 'Garder l’affectation sans mémoriser', cls: 'ghost', act: 'acc-sugg-no-memo', close: false },
      { label: 'Mémoriser la règle', cls: 'go', act: 'acc-sugg-memo', close: false }
    ],
    onMount: (sheet) => {
      sheet.querySelector('[data-act="acc-sugg-no-memo"]').addEventListener('click', async () => { closeSheet(); toast('Affectation conservée, aucune règle mémorisée', 'ok', 4500); }, { once: true });
      sheet.querySelector('[data-act="acc-sugg-memo"]').addEventListener('click', async () => {
        closeSheet();
        const fresh = await Repo.doc(docId);
        const r = Precompta.learnFromLabel(tx.label, account, { direction, nature });
        if (fresh) { fresh.acc.history = fresh.acc.history || []; fresh.acc.history.push({ at: Date.now(), field: 'apprentissage', old: '', new: (r.conflict ? 'CONFLIT ' : 'règle apprise ') + r.key }); await Repo.update(fresh); }
        App.docs = await Repo.list(); await render();
        toast(r.ok ? 'Règle mémorisée pour ce bénéficiaire, ce sens et cette nature' : 'Conflit avec une règle existante : aucune résolution automatique (voir « Règles apprises »)', r.ok ? 'ok' : 'err', 6000);
      }, { once: true });
    }
  });
}
async function accApplySimilar(docId, idx) {
  const doc = await Repo.doc(docId); if (!doc || !doc.acc) return;
  const props = Acc.bankProposals(doc.acc.data); const pr = props[idx];
  if (!pr || !pr.counterAccount) return;
  // V2.18 — Revérification ligne par ligne au moment de l'application (l'aperçu
  // affiché peut être obsolète) : bénéficiaire EXACT (jetons triés identiques),
  // même sens, même nature, et nature établie pour les comptes sensibles.
  const P = Precompta, A = Acc;
  const toksOf = (label) => P.beneficiaryTokens(label || '').slice().sort().join(' ');
  const sensOf = (tx) => tx.debit != null ? 'sortie' : (tx.credit != null ? 'entree' : null);
  const refToks = toksOf(pr.label), sensitive = /^(421|425|467)/.test(String(pr.counterAccount));
  let n = 0, skipped = 0;
  (doc.acc.data.transactions || []).forEach((tx, j) => {
    if (j === idx || tx.account) return;
    const nat = P.natureOf(tx.label || '', sensOf(tx), tx.nature);
    const okLine = refToks && toksOf(tx.label) === refToks && sensOf(tx) === pr.sens && nat === pr.nature && !(sensitive && nat === 'inconnue');
    if (okLine) { tx.account = pr.counterAccount; if (tx.nature == null && nat !== 'inconnue') tx.nature = nat; n++; } else skipped++;
  });
  doc.acc.edited = true; doc.history = doc.history || [];
  doc.history.push({ at: Date.now(), action: 'Règle appliquée à ' + n + ' opération(s) vérifiée(s) similaire(s) (' + pr.counterAccount + ', nature ' + pr.nature + '), ' + skipped + ' écartée(s)' });
  await Repo.update(doc); App.docs = await Repo.list(); await render();
  toast('Compte ' + pr.counterAccount + ' appliqué à ' + n + ' opération(s) réellement similaire(s) (bénéficiaire + sens + nature ' + pr.nature + ')' + (skipped ? ' — ' + skipped + ' ligne(s) écartée(s) après revérification' : ''), 'ok', 6000);
}

/* V2.22 — Récapitulatif AVANT application d'une action groupée : l'utilisateur voit
   exactement le compte, le nombre d'opérations traitées, celles déjà validées qui ne
   seront pas touchées, le motif et le niveau de confiance, puis confirme ou annule. */
const GROUP_MODE_LABEL = {
  validate: { title: 'Valider le groupe', ok: 'Confirmer la validation', verb: 'validée(s)' },
  'validate-rule': { title: 'Valider + créer une règle', ok: 'Valider et mémoriser la règle', verb: 'validée(s)' },
  correct: { title: 'Corriger le compte du groupe', ok: 'Confirmer la correction', verb: 'corrigée(s) sans validation' }
};
async function accGroupConfirm(docId, idxsCsv, mode) {
  const doc = await Repo.doc(docId); if (!doc || !doc.acc) return;
  const idxs = String(idxsCsv || '').split(',').map(Number).filter(n => !isNaN(n));
  if (!idxs.length) return;
  const props = Acc.bankProposals(doc.acc.data);
  const applicable = [], skipped = [];
  for (const j of idxs) { const tx = doc.acc.data.transactions[j]; if (!tx) continue; (tx.validated ? skipped : applicable).push(j); }
  // V2.22 — cas entièrement validé détecté avant toute recherche de compte : message précis, aucun effet.
  if (!applicable.length) { toast('Aucun compte à traiter : ' + skipped.length + ' opération(s) de ce lot sont déjà validées et n’ont pas été touchées.', 'err', 5000); return; }
  const inp = document.getElementById('grpacc-' + idxs[0]);
  if (inp && !inp.value.trim()) { toast('Aucun compte saisi pour ce groupe : renseignez un compte avant de continuer (aucune opération n’a été modifiée).', 'err'); return; }
  const corrected = inp && inp.value.trim() ? inp.value.trim() : null;
  const fallbackIdx = applicable[0];
  const account = corrected || (fallbackIdx != null && props[fallbackIdx] && props[fallbackIdx].counterAccount) || null;
  if (!account) { toast('Aucun compte disponible pour ce groupe : aucune opération n’a été modifiée (les écritures validées ne sont jamais touchées).', 'err'); return; }
  const sample = props[applicable[0]] || {};
  const acct = Precompta.account(account);
  const rows = applicable.slice(0, 6).map(j => { const t = doc.acc.data.transactions[j]; const pr = props[j] || {};
    return '<li>' + escapeHtml(t.date || '') + ' — ' + escapeHtml(t.label || '') + ' <span class="tiny muted">(' + escapeHtml(pr.sens === 'sortie' ? 'débit ' : pr.sens === 'entree' ? 'crédit ' : '') + (t.debit ?? t.credit ?? '') + ' · ' + escapeHtml(pr.nature || 'inconnue') + ')</span></li>'; }).join('');
  const extra = applicable.length > 6 ? '<li class="tiny muted">… et ' + (applicable.length - 6) + ' autre(s) opération(s)</li>' : '';
  const ml = GROUP_MODE_LABEL[mode] || GROUP_MODE_LABEL.validate;
  const body =
    '<div class="banner info"><span><b>Compte appliqué : ' + escapeHtml(account) + (acct ? ' — ' + escapeHtml(acct.label) : '') + '</b><br>' +
    '<b>' + applicable.length + '</b> opération(s) ' + ml.verb + (skipped.length ? ' · <b>' + skipped.length + '</b> déjà validée(s), non touchée(s)' : '') + '</span></div>' +
    '<p class="small muted">Motif : ' + escapeHtml(sample.explanation || 'Aucune règle reconnue') + '<br>Origine : <b>' +
    escapeHtml(sample.origin === 'apprentissage' ? 'apprentissage (vos corrections validées)' : sample.origin === 'utilisateur' ? 'votre affectation' : sample.origin ? 'règle du dossier / plan comptable' : '—') +
    '</b> · confiance : ' + escapeHtml(sample.confLevel || '—') + ' (' + (sample.confidence ?? 0) + ' %)</p>' +
    '<ul class="small" style="margin:6px 0;padding-left:18px;max-height:180px;overflow:auto">' + rows + extra + '</ul>' +
    (mode === 'validate-rule' ? '<p class="banner warn"><span>Une règle va être mémorisée pour ce bénéficiaire, ce sens et cette nature ; les prochaines opérations correspondantes recevront ce compte en proposition. Une règle désactivée ou une ambiguïté restera sans application automatique.</span></p>' : '') +
    (mode === 'correct' ? '<p class="tiny muted">La correction change le compte proposé mais ne valide pas les opérations.</p>' : '');
  openSheet({ title: ml.title + ' — récapitulatif', sub: 'Vérifiez avant d’appliquer. Aucune écriture n’est modifiée tant que vous ne confirmez pas.', body,
    actions: [{ label: 'Annuler', cls: 'ghost' }, { label: ml.ok, cls: 'go', act: 'acc-group-confirm', close: false }],
    onMount: (sheet) => {
      const btn = sheet.querySelector('[data-act="acc-group-confirm"]');
      btn.dataset.doc = docId; btn.dataset.idxs = idxs.join(','); btn.dataset.mode = mode;
      btn.addEventListener('click', async () => { closeSheet(); await accGroupApply(docId, idxs.join(','), mode); }, { once: true });
    }
  });
}

/* V2.20 — Validation par lots : n'agit que sur les opérations NON validées,
   trace chaque changement (ancienne -> nouvelle imputation, règle, origine).
   mode 'validate' : affecte + valide ; 'validate-rule' : idem + apprend la règle ;
   'correct' : change le compte proposé du groupe sans valider. */
async function accGroupApply(docId, idxsCsv, mode) {
  const doc = await Repo.doc(docId); if (!doc || !doc.acc) return;
  const idxs = String(idxsCsv || '').split(',').map(Number).filter(n => !isNaN(n));
  if (!idxs.length) return;
  const props = Acc.bankProposals(doc.acc.data);
  const inp = document.getElementById('grpacc-' + idxs[0]);
  // V2.21 — un champ rendu puis volontairement vidé est une erreur explicite : pas de
  // repli silencieux sur la proposition, qui ferait croire à un compte choisi par l'utilisateur.
  if (inp && !inp.value.trim()) { toast('Aucun compte saisi pour ce groupe : renseignez un compte avant de continuer (aucune opération n’a été modifiée).', 'err'); return; }
  const corrected = inp && inp.value.trim() ? inp.value.trim() : null;
  // V2.21 — le compte de repli est lu sur une ligne NON validée du lot : une écriture déjà
  // validée (éventuellement sur un autre compte) ne doit jamais imposer son compte aux autres.
  const fallbackIdx = idxs.find(j => { const t = doc.acc.data.transactions[j]; return t && !t.validated; });
  const account = corrected || (fallbackIdx != null && props[fallbackIdx] && props[fallbackIdx].counterAccount) || null;
  if (!account) { toast('Aucun compte disponible pour ce groupe : aucune opération n’a été modifiée (les écritures validées ne sont jamais touchées).', 'err'); return; }
  let n = 0, skipped = 0, firstTx = null;
  doc.acc.history = doc.acc.history || [];
  for (const j of idxs) {
    const tx = doc.acc.data.transactions[j]; if (!tx) continue;
    if (tx.validated) { skipped++; continue; } // jamais de modification silencieuse d'une écriture validée
    firstTx = firstTx || tx;
    const old = tx.account || 'en attente';
    // V2.21 — ne tracer que les changements réels : aucune entrée d'historique old === new.
    if (old !== account) {
      tx.account = account;
      doc.acc.history.push({ at: Date.now(), field: 'imputation', old, new: account, rule: (props[j] && (props[j].origin || 'groupe')) + ' · nature ' + ((props[j] || {}).nature || 'inconnue'), origin: mode === 'correct' ? 'correction de groupe (utilisateur)' : 'validation groupée (utilisateur)' });
    }
    if (mode !== 'correct') { tx.validated = true; tx.validatedAt = Date.now(); }
    n++;
  }
  if (!n) { // toutes les lignes du lot étaient déjà validées : aucun enregistrement, message clair
    toast('Aucune opération à traiter : ' + skipped + ' opération(s) de ce lot sont déjà validées et n’ont pas été touchées.', 'err', 5000);
    return;
  }
  let learnedMsg = '';
  if (mode === 'validate-rule' && firstTx) {
    const direction = firstTx.debit != null ? 'sortie' : (firstTx.credit != null ? 'entree' : null);
    const r = Precompta.learnFromLabel(firstTx.label, account, { direction, nature: Precompta.natureOf(firstTx.label, direction, firstTx.nature) });
    learnedMsg = r && r.ok ? ' Règle apprise pour les prochaines opérations correspondantes.' : (r && r.conflict ? ' Conflit de règle signalé (voir Règles apprises).' : ' Règle non apprise (libellé trop générique).');
  }
  doc.acc.edited = true; doc.history = doc.history || [];
  doc.history.push({ at: Date.now(), action: 'Validation par lots : ' + n + ' opération(s), compte ' + account + ' (' + mode + ')' });
  await Repo.update(doc); App.docs = await Repo.list(); await render();
  toast(n + ' opération(s) ' + (mode === 'correct' ? 'corrigée(s) vers le compte ' : 'validée(s) au compte ') + account + (skipped ? ' — ' + skipped + ' déjà validée(s) non touchée(s)' : '') + learnedMsg, 'ok', 6000);
}
async function accValidateTx(docId, idx) {
  const doc = await Repo.doc(docId); if (!doc || !doc.acc) return;
  const tx = (doc.acc.data.transactions || [])[idx]; if (!tx) return;
  const pr = Acc.bankProposals(doc.acc.data)[idx];
  const account = tx.account || (pr && pr.counterAccount);
  if (!account) { toast('Aucun compte à valider pour cette opération : corrigez d\u2019abord le compte', 'err'); return; }
  doc.acc.history = doc.acc.history || [];
  doc.acc.history.push({ at: Date.now(), field: 'imputation', old: tx.account || 'en attente', new: account, rule: (pr && pr.origin) || 'utilisateur', origin: 'validation individuelle (utilisateur)' });
  tx.account = account; tx.validated = true; tx.validatedAt = Date.now();
  doc.acc.edited = true; await Repo.update(doc); App.docs = await Repo.list(); await render();
  toast('Imputation validée : ' + account, 'ok');
}
async function accSetValidation(docId, status) {
  const doc = await Repo.doc(docId);
  if (!doc || !doc.acc) return;
  const j = Acc.journalEntries(doc.acc.data, doc);
  const issues = j ? Precompta.validateEntries(j, doc.acc.data) : ['Écritures impossibles à générer'];
  doc.acc.validation = { status, at: Date.now(), issues };
  doc.acc.history = doc.acc.history || [];
  doc.acc.history.push({ at: Date.now(), field: 'validation', old: 'proposée (non validée)', new: status });
  doc.history = doc.history || []; doc.history.push({ at: Date.now(), action: 'Proposition comptable ' + status + ' par le comptable' });
  await Repo.update(doc); App.docs = await Repo.list(); await render();
  toast(status === 'validée' ? 'Proposition marquée VALIDÉE par vous' + (issues.length ? ' — points ouverts : ' + issues[0] : '') : 'Proposition rejetée', status === 'validée' ? (issues.length ? 'err' : 'ok') : 'err', 6000);
}
function pcEditRules() {
  const R = Precompta.rules(), chart = Precompta.chart(), journals = Precompta.journals();
  const opts = (sel, list, val, lab) => '<option value="">—</option>' + list.map(a => '<option value="' + val(a) + '"' + (val(a) === sel ? ' selected' : '') + '>' + lab(a) + '</option>').join('');
  openSheet({ title: 'Règles de proposition du dossier', sub: 'Comptes et journaux proposés automatiquement (modifiables, jamais imposés).',
    body: Object.keys(Precompta.RULE_LABELS).map(k => '<label class="small muted">' + Precompta.RULE_LABELS[k] + '<select id="pcr-' + k + '">' + (/journal/.test(k) ? opts(R[k], journals, j => j.code, j => j.code + ' — ' + j.label) : opts(R[k], chart, a => a.num, a => a.num + ' — ' + a.label)) + '</select></label>').join('') +
      '<label class="small muted">Taux de TVA admis (%, séparés par des virgules)<input id="pcr-vat" value="' + Precompta.vatRates().join(', ') + '"></label>' +
      '<p class="tiny muted">Un taux reconnu hors de cette liste déclenche une demande de validation humaine, jamais une correction automatique.</p>',
    actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Enregistrer les règles', cls: 'go', act: 'pc-rules-save', close: false }] });
}
function pcSaveRules() {
  const R = Precompta.rules();
  for (const k of Object.keys(Precompta.RULE_LABELS)) { const el = document.querySelector('#pcr-' + k); if (el && el.value) R[k] = el.value; }
  Precompta.saveRules(R); closeSheet();
  const vatEl = document.querySelector('#pcr-vat');
  if (vatEl) { const rates = vatEl.value.split(',').map(x => parseFloat(x.replace('%', '').trim().replace(',', '.'))).filter(x => !isNaN(x) && x >= 0 && x <= 40); if (rates.length) Precompta.saveVatRates(rates); }
  render(); toast('Règles du dossier enregistrées', 'ok');
}
function pcAddAccount() {
  openSheet({ title: 'Ajouter un compte au plan du dossier', sub: 'Base PCG proposée, adaptable à chaque dossier client.',
    body: '<label class="small muted">Numéro de compte<input id="pca-num" placeholder="ex : 615000"></label><label class="small muted">Libellé<input id="pca-label" placeholder="ex : Entretien et réparations"></label><label class="small muted">Catégorie<input id="pca-cat" placeholder="Charge, Produit, Tiers, TVA, Trésorerie…"></label>',
    actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Ajouter le compte', cls: 'go', act: 'pc-add-save', close: false }] });
}
function pcSaveAccount() {
  const num = (document.querySelector('#pca-num') || {}).value, label = (document.querySelector('#pca-label') || {}).value, cat = (document.querySelector('#pca-cat') || {}).value;
  if (!num || !/^\d{3,}$/.test(num.trim())) { toast('Numéro de compte invalide (chiffres uniquement)', 'err'); return; }
  const c = Precompta.chart();
  if (c.some(a => a.num === num.trim())) { toast('Ce compte existe déjà dans le plan du dossier', 'err'); return; }
  c.push({ num: num.trim(), label: (label || '').trim() || 'Compte sans libellé (à compléter)', cat: (cat || '').trim() || 'À classer', active: true });
  Precompta.saveChart(c); closeSheet(); render(); toast('Compte ' + num.trim() + ' ajouté au plan du dossier', 'ok');
}
async function accExport(docId, fmt) {
  const doc = await Repo.doc(docId);
  if (!doc || !doc.acc) return;
  const data = await accReadForm(doc);
  const base = slugify(doc.name) + '-comptabilite';
  try {
    if (fmt === 'bankentries') {
      const ex = Acc.bankEntriesCsv(data, doc);
      if (!window.__accBankConfirmed) {
        openSheet({ title: 'Exporter les écritures bancaires proposées ?', sub: 'Journal BQ du dossier · compte banque ' + Precompta.rules().banque + ' · format CSV générique documenté (voir rapport)', body: '<p class="small">Écritures <b>proposées, non validées</b> : équilibre débit/crédit ' + (ex.balanced ? 'OK (' + ex.totalDebit + ')' : 'NON ATTEINT') + '.<br>' + (ex.problems.length ? '<b>' + ex.problems.length + ' point(s) à traiter avant import :</b><br>' + ex.problems.slice(0, 8).map(escapeHtml).join('<br>') : 'Aucun problème détecté (doublons, comptes, complétude).') + '</p><p class="tiny muted">Export CSV générique (Date;Journal;Pièce;Compte;Tiers;Libellé;Référence;Débit;Crédit;Statut validation), séparateur « ; », virgule décimale et BOM UTF-8 pour Excel. La colonne Tiers reste vide quand le tiers n’est pas identifié (jamais inventé). Mappez ces colonnes dans l’import de votre logiciel — aucune compatibilité universelle n’est prétendue.</p>', actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Exporter ces propositions', cls: 'go', act: 'acc-bankentries-confirm', close: true }] });
        return;
      }
      window.__accBankConfirmed = false;
      downloadBlob(new Blob(['\ufeff' + ex.csv], { type: 'text/csv;charset=utf-8' }), base + '-ecritures-banque.csv');
      toast('Écritures bancaires proposées exportées — ' + ex.proposals.filter(x => x.entries.length).length + ' opération(s), équilibré : ' + (ex.balanced ? 'oui' : 'NON'), ex.balanced ? 'ok' : 'err', 5000); return;
    }
    if (fmt === 'entries') {
      const j = Acc.journalEntries(data, doc);
      if (!j) { toast("Écritures impossibles : TVA non reconnue ou totaux HT/TTC insuffisants (aucune TVA n'est inventée)", 'err', 6000); return; }
      if (!window.__accEntriesConfirmed) {
        openSheet({ title: 'Exporter des écritures proposées ?', sub: j.warning, body: '<p class="small">Cette écriture est <b>équilibrée</b> (débits = crédits : ' + j.totalDebit + '), mais <b>non validée par un comptable</b>. Elle ne doit pas être importée comme écriture définitive sans votre validation explicite.</p>', actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Je valide cet export proposé', cls: 'go', act: 'acc-entries-confirm', close: true }] });
        return;
      }
      window.__accEntriesConfirmed = false;
      const issuesE = Precompta.validateEntries(j, data);
      const statutExp = (doc.acc && doc.acc.validation && doc.acc.validation.status) || 'proposée (non validée)';
      const csvE = ['Date;Journal;Pièce;Compte;Libellé;Tiers;Débit;Crédit;Document source;Statut validation;Points à vérifier', ...j.rows.map(r => [r.date, r.journal, r.piece || '', r.account, '"' + String(r.label).replace(/"/g, '""') + '"', '"' + String(r.tiers || '').replace(/"/g, '""') + '"', String(r.debit).replace('.', ','), String(r.credit).replace('.', ','), '"' + String(r.source || '').replace(/"/g, '""') + '"', statutExp, '"' + issuesE.join(' · ').replace(/"/g, '""') + '"'].join(';'))].join('\n');
      downloadBlob(new Blob(['\ufeff' + csvE], { type: 'text/csv;charset=utf-8' }), base + '-ecritures.csv');
      toast('Écritures proposées exportées (à vérifier) — équilibrées : ' + (j.balanced ? 'oui' : 'NON'), j.balanced ? 'ok' : 'err', 5000); return;
    }
    if (fmt === 'csv') downloadBlob(new Blob(['\ufeff' + ((data.transactions && data.transactions.length) ? Acc.toBankCsv(data) : (data.statementRows && data.statementRows.length) ? Acc.toFinancialCsv(data) : (data.scheduleRows && data.scheduleRows.length) ? Acc.toTableCsv(['Date','Échéance totale','Capital remboursé','Intérêts','Assurance','Capital restant dû (reconnu)','Capital restant (recalculé)','Confiance %'], data.scheduleRows.map(r => [r.date, r.total, r.capital, r.interest, r.insurance, r.remaining, r.computedRemaining ?? '', r.confidence])) : (data.assetRows && data.assetRows.length) ? Acc.toTableCsv(['Immobilisation','Valeur d\'origine','Date de mise en service','Durée (ans)','Taux %','Dotation annuelle','Amortissements cumulés','Valeur nette comptable'], data.assetRows.map(r => [r.label, r.originalValue, r.serviceDate, r.durationYears, r.rate, r.annualDepreciation, r.accumulated, r.netBookValue])) : Acc.toCsv(data))], { type: 'text/csv;charset=utf-8' }), base + '.csv');
    else if (fmt === 'json') downloadBlob(new Blob([JSON.stringify({ document: doc.name, exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' }), base + '.json');
    else if (fmt === 'xlsx') downloadBlob(await accXlsxBlob(doc, data), base + '.xlsx');
    toast('Export ' + fmt.toUpperCase() + ' téléchargé', 'ok');
  } catch (e) { toast('Export impossible : ' + e.message, 'err'); }
}
async function accBuildXlsx(rows, esc) {
  const cell = (v, r, c) => {
    const ref = String.fromCharCode(65 + c) + r;
    return (typeof v === 'number' && Number.isFinite(v)) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const sheet = rows.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => cell(c, i + 1, j)).join('')}</row>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.folder('_rels').file('.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.folder('xl').file('workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Comptabilite" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.folder('xl').folder('_rels').file('workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  zip.folder('xl').folder('worksheets').file('sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function accXlsxBlob(doc, data) {
  if (typeof JSZip === 'undefined') throw new Error('JSZip indisponible');
  const esc = (x) => String(x ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cell = (v, r, c) => {
    const ref = String.fromCharCode(65 + c) + r;
    return (typeof v === 'number' && Number.isFinite(v)) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  if (data.scheduleRows && data.scheduleRows.length) {
    const rowsL = [['Document', doc.name], ['Type', 'Échéancier de prêt'], [], ['Date', 'Échéance totale', 'Capital remboursé', 'Intérêts', 'Assurance', 'Capital restant dû (reconnu)', 'Capital restant (recalculé)']];
    for (const r of data.scheduleRows) rowsL.push([r.date, r.total, r.capital, r.interest, r.insurance, r.remaining, r.computedRemaining]);
    return accBuildXlsx(rowsL, esc);
  }
  if (data.assetRows && data.assetRows.length) {
    const rowsA = [['Document', doc.name], ['Type', 'Amortissement des immobilisations'], [], ['Immobilisation', "Valeur d'origine", 'Mise en service', 'Durée (ans)', 'Taux %', 'Dotation annuelle', 'Cumulés', 'VNC']];
    for (const r of data.assetRows) rowsA.push([r.label, r.originalValue, r.serviceDate, r.durationYears, r.rate, r.annualDepreciation, r.accumulated, r.netBookValue]);
    return accBuildXlsx(rowsA, esc);
  }
  if (data.statementRows && data.statementRows.length) {
    const rowsF = [['Document', doc.name], ['Type', data.docType], [], ['Section', 'Compte', 'Libellé', 'Exercice N', 'Exercice N-1']];
    for (const r of data.statementRows) rowsF.push([r.section, r.account, r.label, r.amountN, r.amountN1]);
    return accBuildXlsx(rowsF, esc);
  }
  if (data.transactions && data.transactions.length) {
    const rowsB = [['Document', doc.name], ['Type', 'Relevé bancaire'], ['IBAN', data.fields.iban ? data.fields.iban.value : ''], [],
      ['Date', 'Date de valeur', 'Libellé', 'Référence', 'Débit', 'Crédit', 'Solde', 'Confiance %']];
    for (const x of data.transactions) rowsB.push([x.date, x.valueDate || '', x.label, x.reference || '', x.debit, x.credit, x.balance, x.confidence]);
    return accBuildXlsx(rowsB, esc);
  }
  const rows = [['Document', doc.name], ['Type', data.docType], [], ['Champ', 'Valeur', 'Confiance %', 'Page']];
  const numKeys = new Set(['totalHT', 'vatAmount', 'totalTTC', 'deposit']);
  for (const [k, f] of Object.entries(data.fields || {})) rows.push([k, numKeys.has(k) && Acc.parseAmount(f.value) != null ? Acc.parseAmount(f.value) : f.value, f.confidence, (f.page || 0) + 1]);
  rows.push([]); rows.push(['Description', 'Quantité', 'Prix unitaire HT', 'Remise', 'TVA %', 'Montant HT']);
  for (const l of data.lines || []) rows.push([l.description, l.qty, l.unitPrice, l.discount, l.vatRate, l.amount]);
  rows.push([]); rows.push(['Taux TVA %', 'Montant TVA']);
  for (const v of data.vat || []) rows.push([v.rate, v.amount]);
  return accBuildXlsx(rows, esc);
}
async function accAnalyzeAll() {
  let done = 0, skipped = 0;
  for (const meta of (App.docs || [])) {
    const doc = await Repo.doc(meta.id);
    if (!doc || !doc.text || !doc.text.trim()) { skipped++; continue; }

    const pagesWords = await accLoadPagesWords(doc);
    const type = Acc.classifyType(doc.text).type;
    let data;
    if (type === 'releve_bancaire') data = Acc.extractBank(doc.text, pagesWords);
    else if (type === 'bulletin_salaire') data = Acc.extractPayroll(doc.text, pagesWords);
    else if (type === 'bilan' || type === 'compte_resultat') data = Acc.extractFinancial(doc.text, type, pagesWords);
    else if (type === 'pret_echeancier' || type === 'amort_emprunt') data = Acc.extractLoan(doc.text, pagesWords);
    else if (type === 'amort_immobilisation') data = Acc.extractAssets(doc.text, pagesWords);
    else if (type === 'note_frais') data = Acc.extractExpenses(doc.text, pagesWords);
    else data = Acc.extractInvoice(doc.text, pagesWords);
    if (!data.fields) data.fields = {};
    if (!data.fields.docType) data.fields.docType = { value: (Acc.TYPES.find(x => x[0] === data.docType) || [])[1] || data.docType, confidence: 60, page: 0, zone: null, status: 'reconnu' };
    for (const f of Object.values(data.fields || {})) if (f && !f.source) f.source = 'OCR Tesseract (local)';
  const merged = doc.acc ? accMergeCorrections(doc.acc.data, data) : data;
  doc.acc = { version: 2, firstAt: doc.acc ? (doc.acc.firstAt || doc.acc.at) : Date.now(), at: Date.now(), edited: !!(doc.acc && doc.acc.edited), textSnapshot: accSnapshot(doc), data: merged };
    doc.history = doc.history || []; doc.history.push({ at: Date.now(), action: 'Analyse comptable en lot' });
    await Repo.update(doc); done++;
  }
  App.docs = await Repo.list();
  await render();
  toast(done + ' document(s) analysé(s)/réanalysé(s) (corrections conservées), ' + skipped + ' ignoré(s) (sans OCR)', 'ok', 5000);
}
async function accVerify(docId) {
  const doc = await Repo.doc(docId);
  if (!doc || !doc.acc) { toast("Lancez d'abord la reconnaissance", 'err'); return; }
  const data = doc.acc.data;
  const pages = await Repo.pages(docId);
  const fields = Object.entries(data.fields || {});
  const uncertain = fields.filter(([, f]) => !f || f.value === Acc.NR || (f.confidence || 0) < 80);
  const corrected = fields.filter(([, f]) => f && f.status === 'corrige');
  const sh = openSheet({ title: 'Vérification — ' + doc.name, sub: 'Document original et données extraites. Touchez un champ pour retrouver sa zone (quand les coordonnées OCR existent).', full: true,
    body: `
    <div class="zone-wrap" id="verifyWrap" style="margin-bottom:10px">${pages.length && pages[0].src ? `<img src="${pages[0].src}" style="width:100%;border-radius:8px"><div class="zone-box" id="verifyBox" style="display:none"></div>` : '<p class="small muted">Page d\'origine non disponible pour ce document.</p>'}</div>
    <p class="tiny muted" id="verifyPage">${pages.length ? 'Page 1 sur ' + pages.length : ''}</p>
    <h4>Champs incertains (${uncertain.length})</h4>
    ${uncertain.length ? uncertain.map(([k, f]) => `<button class="btn xs ${f && f.zone ? 'soft' : 'ghost'}" data-verify-field="${k}" style="margin:2px">${k} : ${escapeHtml(f ? f.value : 'Non reconnu')} (${f ? f.confidence : 0} %)${f && f.zone ? ' · zone p.' + (f.zone.page + 1) : ' · pas de zone'}</button>`).join('') : '<p class="small muted">Aucun champ incertain.</p>'}
    <h4>Tous les champs</h4>
    ${fields.map(([k, f]) => `<button class="btn xs ghost" data-verify-field="${k}" style="margin:2px">${k} : ${escapeHtml(f ? f.value : 'Non reconnu')}${f && f.status === 'corrige' ? ' (corrigé)' : ''}</button>`).join('')}
    <h4>Contrôles arithmétiques</h4>
    ${(data.controls || []).map(c => `<div class="banner ${c.status === 'conforme' ? 'ok' : c.status === 'ecart' ? 'err' : 'warn'}"><span><b>${escapeHtml(c.label)}</b> — ${escapeHtml(c.detail)}</span></div>`).join('') || '<p class="small muted">Aucun contrôle.</p>'}
    <h4>Corrections manuelles (${corrected.length})</h4>
    ${corrected.length ? corrected.map(([k, f]) => `<div class="row"><span class="grow">${k}</span><b>${escapeHtml(f.value)}</b></div>`).join('') : '<p class="small muted">Aucune correction manuelle enregistrée.</p>'}`,
    actions: [{ label: 'Fermer', cls: 'go' }] });
  const box = $('#verifyBox', sh), wrap = $('#verifyWrap', sh), pageLbl = $('#verifyPage', sh);
  $$('[data-verify-field]', sh).forEach(btn => btn.addEventListener('click', async () => {
    const f = (data.fields || {})[btn.dataset.verifyField];
    if (!f || !f.zone) { toast('Aucune coordonnée OCR pour ce champ : zone non fabricable', 'err', 3500); return; }
    const pg = pages[f.zone.page || 0];
    if (!pg || !pg.src) { toast("Page d'origine introuvable", 'err'); return; }
    const img = wrap.querySelector('img'); if (img) img.src = pg.src;
    if (pageLbl) pageLbl.textContent = 'Page ' + ((f.zone.page || 0) + 1) + ' sur ' + pages.length + ' — zone du champ « ' + btn.dataset.verifyField + ' »';
    if (box) { box.style.display = 'block'; box.style.left = (f.zone.x * 100) + '%'; box.style.top = (f.zone.y * 100) + '%'; box.style.width = (f.zone.w * 100) + '%'; box.style.height = (f.zone.h * 100) + '%'; }
    wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
}
async function accShowZone(el) {
  const doc = await Repo.doc(App.accDocId);
  if (!doc) return;
  const pages = await Repo.pages(doc.id);
  const pg = pages[+el.dataset.page || 0];
  const src = pg ? pg.src : doc.thumb;
  if (!src) { toast("Page d'origine introuvable pour cette zone", 'err'); return; }
  openSheet({ title: 'Zone reconnue — page ' + ((+el.dataset.page || 0) + 1), sub: "Le cadre rouge indique la zone de la page d'origine ayant produit la valeur.",
    body: `<div class="zone-wrap"><img src="${src}" style="width:100%;border-radius:8px"><div class="zone-box" style="left:${(+el.dataset.x * 100).toFixed(1)}%;top:${(+el.dataset.y * 100).toFixed(1)}%;width:${(+el.dataset.w * 100).toFixed(1)}%;height:${(+el.dataset.h * 100).toFixed(1)}%"></div></div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }] });
}

/* ---------------------------------------------------- outils PDF avancés -- */
function openPdfTools() {
  const doc = App.doc; if (!doc) return;
  let signature = '';
  const s = openSheet({
    title: 'Outils PDF avancés', sub: 'Les originaux sont conservés. Les options ci-dessous créent un nouveau PDF.',
    body: `<label class="row" style="gap:8px"><input type="checkbox" id="pdfNums"> Ajouter les numéros de page</label>
      <div class="field"><label>Compression PDF</label><select id="pdfQuality"><option value="low">Légère (fichier plus petit)</option><option value="med" selected>Équilibrée</option><option value="high">Qualité maximale</option></select><span class="tiny muted" id="pdfSizeHint">La taille réelle sera affichée après génération.</span></div>
      <div class="field"><label>Filigrane (optionnel)</label><input id="pdfWatermark" placeholder="Ex. CONFIDENTIEL"></div>
      <div class="field"><label>Signature manuscrite</label><canvas id="sigCanvas" width="520" height="160" style="width:100%;background:#fff;border:1px solid var(--line);border-radius:10px;touch-action:none"></canvas></div>
      <div class="btn-row"><button class="btn xs ghost" id="sigClear">Effacer la signature</button><button class="btn xs primary" id="pdfToolsGo">Créer le PDF enrichi</button></div>
      ${doc.kind === 'pdf' && doc.fileId ? `<hr><div class="field"><label>Extraire des pages du PDF importé</label><input id="pdfExtractSel" placeholder="Ex. 1-2, 4"><span class="tiny muted">Crée un nouveau document, sans modifier l'original.</span></div><button class="btn xs soft" id="pdfExtractGo">Extraire ces pages</button>` : '<p class="tiny muted">Pour extraire des pages d’un PDF importé, ouvrez un document de type PDF importé.</p>'}
      <hr><div class="field"><label>Extraire des pages d’un scan</label><input id="scanExtractSel" placeholder="Ex. 1, 3"><span class="tiny muted">Crée un nouveau document à partir des pages choisies, sans modifier l’original.</span></div><button class="btn xs soft" id="scanExtractGo">Extraire les pages du scan</button>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }]
  });
  const cv = $('#sigCanvas', s); let drawing = false;
  if (cv) { const ctx = cv.getContext('2d'); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#123';
    const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX-r.left)*cv.width/r.width, y: (e.clientY-r.top)*cv.height/r.height }; };
    cv.addEventListener('pointerdown', e => { drawing = true; const p = pt(e); ctx.beginPath(); ctx.moveTo(p.x,p.y); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drawing) return; const p = pt(e); ctx.lineTo(p.x,p.y); ctx.stroke(); });
    cv.addEventListener('pointerup', () => { drawing = false; signature = cv.toDataURL('image/png'); });
    $('#sigClear', s).addEventListener('click', () => { ctx.clearRect(0,0,cv.width,cv.height); signature=''; });
  }
  $('#pdfToolsGo', s).addEventListener('click', async () => {
    try { const pages = await Repo.pages(doc.id); if (!pages.length) throw new Error('Convertissez d’abord ce PDF en pages modifiables pour appliquer ces options.');
      const qv=$('#pdfQuality', s).value; const qmap={low:{quality:.62,maxPx:1200},med:{quality:.82,maxPx:1800},high:{quality:.94,maxPx:2600}}; busyBar(true); const { blob } = await PDF.build(pages, { name: doc.name, ...qmap[qv], pageNumbers: $('#pdfNums', s).checked, watermark: $('#pdfWatermark', s).value.trim(), signature }); busyBar(false); const hint=$('#pdfSizeHint', s); if(hint) hint.textContent='Taille générée : '+fmtBytes(blob.size); downloadBlob(blob, slugify(doc.name) + '-enrichi.pdf'); toast('PDF enrichi téléchargé ('+fmtBytes(blob.size)+')', 'ok');
    } catch (e) { busyBar(false); toast(e.message, 'err', 5000); }
  });
  const scanEx = $('#scanExtractGo', s);
  if (scanEx) scanEx.addEventListener('click', async () => {
    try { const pages = await Repo.pages(doc.id); if (!pages.length) throw new Error('Ce document n’a pas de pages image extractibles.');
      const idx = PDF.parsePageSelection($('#scanExtractSel', s).value, pages.length); if (!idx.length) throw new Error('Sélection de pages vide ou invalide.');
      const chosen = idx.map(i => ({ ...pages[i], id: uid('pg') }));
      const nd = await Repo.create({ name: doc.name + ' — pages extraites', pages: chosen, source: 'extract-pages' });
      toast('Document créé avec ' + chosen.length + ' page(s)', 'ok'); closeSheet(); go('detail', nd.id);
    } catch (e) { toast('Extraction impossible : ' + e.message, 'err', 6000); }
  });
  const ex = $('#pdfExtractGo', s);
  if (ex) ex.addEventListener('click', async () => {
    try { const blob0 = await Repo.file(doc.id); if (!blob0) throw new Error('PDF original introuvable');
      const info = await PDF.inspect(new File([blob0], doc.name + '.pdf', { type: 'application/pdf' }));
      const idx = PDF.parsePageSelection($('#pdfExtractSel', s).value, info.pageCount || doc.pageCount);
      busyBar(true); const { blob, pageCount } = await PDF.extractPages(blob0, idx, { name: doc.name + ' extrait' }); busyBar(false);
      const file = new File([blob], slugify(doc.name) + '-extrait.pdf', { type: 'application/pdf' });
      const inf2 = await PDF.inspect(file); const nd = await Repo.create({ name: doc.name + ' — extrait', pages: [], file, thumb: inf2.thumb, source: 'extract' }); nd.kind='pdf'; nd.pageCount=pageCount; await Repo.update(nd); toast('Extraction créée : ' + pageCount + ' page(s)', 'ok'); closeSheet(); go('detail', nd.id);
    } catch (e) { busyBar(false); toast('Extraction impossible : ' + e.message, 'err', 6000); }
  });
}

/* aperçu : rendu HD (recadrage + filtre appliqués) */
async function showFullPreview() {
  const p = App.docPages[App.detailPage];
  const img = $('#previewImg');
  if (!img || !p) return;
  try {
    const token = (App._previewToken = (App._previewToken || 0) + 1);
    const c = await ImageOps.render(p, { maxPx: 1300, quality: 0.92 });
    if (token !== App._previewToken) return;
    img.src = c.toDataURL('image/jpeg', 0.92);
  } catch (e) { img.src = p.src || p.thumb; }
}

/* ============================================================== RECHERCHE == */
let searchTimer = null;
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t || (t.id !== 'homeSearch' && t.id !== 'docsSearch')) return;
  App.search = t.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (App.route === 'home') {
      const box = $('#searchResults');
      if (box) box.innerHTML = App.search ? searchResultsHtml(App.search) : '';
    } else {
      render();
      const inp = $('#docsSearch');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
  }, 220);
});

/* ============================================ navigation inférieure / FAB == */
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    e.preventDefault();
    App.search = '';
    App.detailTab = 'preview';
    go(nav.dataset.nav);
    return;
  }
  if (e.target.closest('#fabScan')) { e.preventDefault(); openCamera(); }
});

/* =================================================================== INIT == */
async function init() {
  window.__scanproBackupExport = () => exportLibraryBackup();
  Settings.load();
  document.documentElement.dataset.theme = Settings.get('theme') || 'light';
  await Store.open();
  if (Store.isFallback || Store._writeError) Store._notifyStorage();
  await Precompta.init();
  App.docs = await Repo.list();
  // Service worker : vérifier activement les mises à jour et signaler l'état hors-ligne
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        reg.update().catch(() => {});
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Nouvelle version de ScanPro AI disponible : rechargez la page pour l\'appliquer.', 'ok', 7000); });
        });
      }
      // Complétude du cache hors-ligne : inspecter le VRAI cache de version
      // (jamais 'scanpro-ai-meta', qui ne contient que l'état), puis réparer
      // automatiquement en ligne ce qui manque avant d'alerter.
      if ('caches' in window) {
        const keys = await caches.keys();
        const versionCaches = keys.filter(k => /^scanpro-ai-v/.test(k));
        if (versionCaches.length) {
          let cache = null, cacheName = null;
          for (const name of versionCaches.slice().reverse()) {
            const c = await caches.open(name);
            if (await c.match('./', { ignoreSearch: true })) { cache = c; cacheName = name; break; }
          }
          if (!cache) { cacheName = versionCaches[versionCaches.length - 1]; cache = await caches.open(cacheName); }
          const needed = ['./', './vendor/tesseract.min.js', './vendor/jspdf.umd.min.js', './vendor/lang/fra.traineddata.gz'];
          const findMissing = async () => { const m = []; for (const n of needed) { if (!(await cache.match(n, { ignoreSearch: true }))) m.push(n); } return m; };
          let missing = await findMissing();
          if (missing.length && navigator.onLine) {
            for (const n of missing) {
              try { const res = await fetch(n, { cache: 'reload' }); if (res && res.ok) await cache.put(n, res.clone()); } catch (e) {}
            }
            missing = await findMissing();
            if (!missing.length) toast('Mode hors-ligne complété automatiquement : toutes les ressources essentielles sont en cache.', 'ok', 5000);
          }
          if (missing.length) toast('Mode hors-ligne incomplet (' + missing.length + ' ressource(s) essentielle(s) manquante(s)) : vérifiez votre connexion puis rechargez la page.', 'err', 8000);
        }
      }
    } catch (e) {}
  }
  if (!location.hash) { try { history.replaceState({ route: 'home' }, '', '#home'); } catch (e) {} }
  await go('home', null, { push: false });
  App.ready = true;

  if (!Settings.get('seenOnboarding')) {
    Settings.set('seenOnboarding', true);
    openSheet({
      title: 'Bienvenue dans ScanPro AI',
      sub: 'Votre scanner de documents, 100 % sur cet appareil.',
      body: `<div class="sheet-list">
        <div class="row" style="align-items:flex-start;gap:10px;padding:6px 2px">
          ${ICON('i-camera', 'ico')}<span class="small"><b>Scannez ou importez</b><br>
          Caméra live, galerie ou PDF existant.</span></div>
        <div class="row" style="align-items:flex-start;gap:10px;padding:6px 2px">
          ${ICON('i-text', 'ico')}<span class="small"><b>Extrayez le texte (OCR)</b><br>
          Français et anglais, exécuté localement par Tesseract.</span></div>
        <div class="row" style="align-items:flex-start;gap:10px;padding:6px 2px">
          ${ICON('i-pdf', 'ico')}<span class="small"><b>Exportez en PDF</b><br>
          Téléchargement, partage ou impression.</span></div>
        <div class="row" style="align-items:flex-start;gap:10px;padding:6px 2px">
          ${ICON('i-shield', 'ico')}<span class="small"><b>Aucun compte, aucun serveur</b><br>
          Vos documents restent dans le stockage du navigateur.</span></div>
      </div>`,
      actions: [{ label: 'Commencer', cls: 'primary' }]
    });
  }
}

document.addEventListener('DOMContentLoaded', init);
