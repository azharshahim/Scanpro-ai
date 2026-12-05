/* =============================================================================
 * ScanPro AI — Actions sur les documents : OCR, export PDF, détail
 * (scission de l'ancien ui.js ; mêmes portées globales, chargé après le fichier précédent)
 * ========================================================================== */
'use strict';

/* ====================================================== ACTIONS DOCUMENTS = */
async function openDocMenu(id) {
  const doc = App.docs.find(d => d.id === id) || await Repo.doc(id);
  if (!doc) return;
  const s = openSheet({
    title: doc.name,
    sub: `${plural(doc.pageCount, 'page', 'pages')} · ${fmtBytes(doc.bytes)} · ${doc.kind === 'pdf' ? 'PDF importé' : 'Scan'}`,
    body: `<div class="sheet-list">
      <button data-act="doc-open"><svg class="ico"><use href="#i-eye"/></svg>Ouvrir</button>
      <button data-act="doc-download"><svg class="ico"><use href="#i-download"/></svg>Télécharger le PDF</button>
      <button data-act="doc-share"><svg class="ico"><use href="#i-share"/></svg>Partager le PDF</button>
      <button data-act="doc-print-sheet"><svg class="ico"><use href="#i-printer"/></svg>Imprimer</button>
      <button data-act="doc-images"><svg class="ico"><use href="#i-image"/></svg>Exporter les images</button>
      <button data-act="doc-rename-sheet"><svg class="ico"><use href="#i-edit"/></svg>Renommer</button>
      <button data-act="doc-edit-sheet"><svg class="ico"><use href="#i-crop"/></svg>Modifier les pages</button>
      <button data-act="doc-ocr-sheet"><svg class="ico"><use href="#i-text"/></svg>${doc.ocr && doc.ocr.status === 'done' ? 'Relancer l\'OCR' : 'Extraire le texte (OCR)'}</button>
      <button class="danger" data-act="doc-delete-sheet"><svg class="ico"><use href="#i-trash"/></svg>Supprimer</button>
    </div>`
  });
  const bind = (act, fn) => $(`[data-act="${act}"]`, s).addEventListener('click', () => { closeSheet(); setTimeout(fn, 10); });
  bind('doc-open', () => { App.detailTab = 'preview'; go('detail', doc.id); });
  bind('doc-download', () => docDownloadPdf(doc.id));
  bind('doc-share', () => openShareSheet(doc.id));
  bind('doc-print-sheet', () => docPrint(doc.id));
  bind('doc-images', () => docExportImages(doc.id));
  bind('doc-rename-sheet', () => docRename(doc.id));
  bind('doc-edit-sheet', () => docEdit(doc.id));
  bind('doc-ocr-sheet', () => docRunOcr(doc.id));
  bind('doc-delete-sheet', () => docDelete(doc.id));
}

async function withPdf(docId) {
  const doc = await Repo.doc(docId);
  if (!doc) throw new Error('Document introuvable');
  busyBar(true);
  try {
    const { blob, original } = await buildDocPdf(doc);
    return { doc, blob, original };
  } finally { busyBar(false); }
}

async function docDownloadPdf(docId) {
  try {
    const { doc, blob } = await withPdf(docId);
    downloadBlob(blob, pdfName(doc));
    toast('PDF téléchargé (' + fmtBytes(blob.size) + ')', 'ok');
  } catch (e) { toast('Export impossible : ' + e.message, 'err', 5000); }
}
async function docSharePdf(docId) {
  try {
    const { doc, blob } = await withPdf(docId);
    await shareFile(blob, pdfName(doc), doc.name);
    toast('PDF partagé', 'ok');
  } catch (e) {
    if (String(e.name) === 'AbortError') return;
    toast(e.message + ' — utilisez « Télécharger ».', 'err', 5000);
  }
}
async function docPrint(docId) {
  try {
    const { blob } = await withPdf(docId);
    printPdf(blob);
  } catch (e) { toast('Impression impossible : ' + e.message, 'err', 5000); }
}
async function docExportImages(docId) {
  try {
    const doc = await Repo.doc(docId);
    const pages = await Repo.pages(docId);
    if (!pages.length) throw new Error('aucune page');
    busyBar(true);
    if (pages.length === 1) {
      const c = await ImageOps.render(pages[0], { maxPx: 2400 });
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
      downloadBlob(blob, slugify(doc.name) + '-page1.jpg');
    } else if (typeof JSZip !== 'undefined') {
      const zip = new JSZip();
      for (let i = 0; i < pages.length; i++) {
        const c = await ImageOps.render(pages[i], { maxPx: 2400 });
        const data = c.toDataURL('image/jpeg', 0.92).split(',')[1];
        zip.file(`${slugify(doc.name)}-page${String(i + 1).padStart(2, '0')}.jpg`, data, { base64: true });
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, slugify(doc.name) + '-images.zip');
    } else {
      for (let i = 0; i < pages.length; i++) {
        const c = await ImageOps.render(pages[i], { maxPx: 2400 });
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
        downloadBlob(blob, `${slugify(doc.name)}-page${i + 1}.jpg`);
        await sleep(250);
      }
    }
    busyBar(false);
    toast(plural(pages.length, 'image exportée', 'images exportées') + (pages.length > 1 ? ' (ZIP)' : ''), 'ok');
  } catch (e) { busyBar(false); toast('Export images impossible : ' + e.message, 'err', 5000); }
}
async function docRename(docId) {
  const doc = await Repo.doc(docId);
  if (!doc) return;
  promptSheet({
    title: 'Renommer le document', label: 'Nom du fichier', value: doc.name,
    onOk: async (v) => {
      doc.name = v;
      await Repo.update(doc);
      if (App.route === 'detail' && App.param === docId) App.doc = doc;
      await render();
      toast('Document renommé', 'ok');
    }
  });
}
async function docDelete(docId) {
  const doc = await Repo.doc(docId);
  if (!doc) return;
  confirmSheet({
    title: 'Supprimer « ' + doc.name + ' » ?',
    sub: 'Cette action est définitive : les pages et le texte associé sont effacés du stockage local de cet appareil.',
    okLabel: 'Supprimer', danger: true,
    onOk: async () => {
      await Repo.remove(docId);
      toast('Document supprimé', 'ok');
      go('docs');
    }
  });
}
async function refreshPdfPageCount(docId) {
  try {
    const doc = await Repo.doc(docId);
    if (!doc || doc.kind !== 'pdf') return doc;
    const blob = await Repo.file(docId);
    if (!blob) return doc;
    const f = new File([blob], doc.name + '.pdf', { type: 'application/pdf' });
    const info = await PDF.inspect(f);
    if (info.pageCount) { doc.pageCount = info.pageCount; await Repo.update(doc); }
    return doc;
  } catch (e) { return null; }
}

async function docEdit(docId) {
  const doc = await Repo.doc(docId);
  const pages = await Repo.pages(docId);
  if (!doc) return;
  if (!pages.length) { toast('Ce PDF importé ne peut pas être modifié page par page', 'err', 4500); return; }
  App.draft = { docId, name: doc.name, pages: pages.map(p => Object.assign({}, p)), active: 0 };
  renderEditor();
}
async function docRunOcr(docId) {
  const doc = await Repo.doc(docId);
  const pages = await Repo.pages(docId);
  if (!doc) return;

  /* V2 — OCR d'un PDF importé : les pages sont rendues à la volée par pdf.js. */
  if (!pages.length && doc.fileId) {
    const blob = await Repo.file(docId);
    if (!blob) { toast('Fichier PDF introuvable', 'err'); return; }
    const file = new File([blob], (doc.name || 'document') + '.pdf', { type: 'application/pdf' });
    let rendered;
    try {
      busyBar(true);
      rendered = await PDF.renderPages(file, { maxPx: 2000 });
      busyBar(false);
    } catch (e) {
      busyBar(false);
      toast('Lecture du PDF impossible : ' + e.message, 'err', 5000);
      return;
    }
    // P3 (audit relevés) : couche texte NATIVE du PDF d'abord — texte exact et
    // positions réelles, sans OCR. L'OCR ne sert que pour les pages sans texte
    // exploitable (PDF scannés en image). Traitement toujours 100 % local.
    let native = null;
    try { native = await PDF.extractText(file); } catch (e) { native = null; }
    const nativePages = native ? native.map(pg => ((pg.text || '').replace(/\s/g, '').length >= 40 ? pg : null)) : [];
    let results;
    if (nativePages.some(Boolean)) {
      results = [];
      for (let i = 0; i < rendered.length; i++) {
        const np = nativePages[i];
        if (np) results.push({ text: np.text, confidence: 100, words: np.words.length, lines: 0, uncertain: [], wordBoxes: np.words, lineBoxes: [], source: 'texte natif PDF' });
        else {
          const one = await runOcr([{ src: rendered[i].canvas.toDataURL('image/jpeg', 0.95) }]).catch(() => null);
          results.push(one && one[0] ? one[0] : { text: '', confidence: 0, words: 0, lines: 0, uncertain: [], wordBoxes: [], lineBoxes: [] });
        }
      }
      doc.ocrSource = 'Texte natif du PDF (pages numériques) + OCR local (pages image)';
      toast('Texte natif du PDF utilisé — aucun OCR nécessaire pour les pages numériques', 'ok', 4500);
    } else {
      try { results = await runOcr(rendered.map(r => ({ src: r.canvas.toDataURL('image/jpeg', 0.95) }))); }
      catch (e) { return; }
      if (!results) return;
    }
    const text = results.map((r, i) => `— Page ${i + 1} —\n${r.text}`).join('\n\n').trim();
    const avg = Math.round(results.reduce((s, r) => s + r.confidence, 0) / Math.max(1, results.length));
    doc.text = text;
    doc.ocr = { status: text ? 'done' : 'empty', at: Date.now(), confidence: avg };
    doc.ocrUncertain = results.flatMap(r => r.uncertain || []);
    doc.ocrWordBoxes = results.map(r => r.wordBoxes || []);
    await Repo.update(doc);
    App.doc = doc; App.detailTab = 'text';
    await render();
    toast(text ? 'Extraction terminée · confiance ' + avg + ' %' : 'Aucun texte détecté', text ? 'ok' : 'err', 5000);
    return;
  }

  if (!pages.length) { toast('Aucune page à analyser', 'err'); return; }
  let results;
  try { results = await runOcr(pages); } catch (e) {
    doc.ocr = { status: 'failed', at: Date.now(), confidence: 0 };
    await Repo.update(doc);
    return;
  }
  if (!results) return;
  const text = results.map((r, i) => (pages.length > 1 ? `— Page ${i + 1} —\n` : '') + r.text).join('\n\n').trim();
  const avg = Math.round(results.reduce((s, r) => s + r.confidence, 0) / Math.max(1, results.length));
  doc.text = text;
  doc.ocr = { status: text ? 'done' : 'empty', at: Date.now(), confidence: avg, engine: results.some(r => r.engine === 'paddleocr') ? (results.every(r => r.engine === 'paddleocr') ? 'paddleocr' : 'hybride') : 'tesseract' };
  doc.ocrUncertain = results.flatMap(r => r.uncertain || []);
  await Repo.update(doc);
  for (let i = 0; i < pages.length; i++) {
    pages[i].text = results[i].text; pages[i].ocrConf = results[i].confidence; pages[i].ocrWords = results[i].wordBoxes || []; pages[i].ocrLines = results[i].lineBoxes || [];
    await Store.put('pages', pages[i]);
  }
  App.doc = doc; App.docPages = pages; App.detailTab = 'text';
  await render();
  if (text) toast('OCR terminé · ' + plural(text.split(/\s+/).filter(Boolean).length, 'mot', 'mots') + ' · confiance ' + avg + ' %', 'ok', 4500);
  else toast("OCR terminé mais aucun texte détecté. Essayez un meilleur éclairage ou le mode « Document ».", 'err', 6000);
}

/* ------------------------------------- conversion d'un PDF en pages éditables -- */
async function docToImages(docId) {
  const doc = await Repo.doc(docId);
  if (!doc) return;
  const blob = await Repo.file(docId);
  if (!blob) { toast('Ce document ne contient pas de PDF', 'err'); return; }
  const file = new File([blob], (doc.name || 'document') + '.pdf', { type: 'application/pdf' });
  let rendered;
  try {
    busyBar(true);
    rendered = await PDF.renderPages(file, { maxPx: 2400 });
    busyBar(false);
  } catch (e) { busyBar(false); toast('Conversion impossible : ' + e.message, 'err', 5000); return; }
  if (!rendered.length) return;
  confirmSheet({
    title: 'Convertir en pages modifiables ?',
    sub: `Les ${rendered.length} page(s) seront rendues en images et remplaceront le PDF importé. ` +
         `Vous pourrez alors recadrer, redresser, filtrer et exporter un nouveau PDF. L'original reste téléchargeable jusqu'à la conversion.`,
    okLabel: 'Convertir',
    onOk: async () => {
      busyBar(true);
      const pages = [];
      for (let i = 0; i < rendered.length; i++) {
        const src = rendered[i].canvas.toDataURL('image/jpeg', 0.92);
        const page = { id: uid('pg'), src, crop: { x: 0, y: 0, w: 1, h: 1 }, rotate: 0, quad: null, deskew: 0, filter: 'none' };
        page.thumb = await ImageOps.thumb(await ImageOps.render(page, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
        pages.push(page);
      }
      const bytes = await Repo.replacePages(docId, pages);
      if (doc.fileId) await Store.del('files', docId);
      doc.fileId = null; doc.kind = 'scan'; doc.modified = true;
      doc.thumb = pages[0].thumb; doc.pageCount = pages.length; doc.bytes = bytes;
      await Repo.update(doc);
      busyBar(false);
      toast(plural(pages.length, 'page convertie', 'pages converties'), 'ok');
      App.doc = await Repo.doc(docId);
      App.docPages = await Repo.pages(docId);
      App.detailTab = 'preview';
      await render();
    }
  });
}

/* ------------------------------------------------- import / fusion PDF -- */
async function importImages() {
  const files = await pickFiles({ accept: 'image/*', multiple: true });
  if (!files.length) return;
  App.draft = { name: 'Scan ' + new Date().toLocaleDateString('fr-FR'), pages: [], active: 0 };
  const n = await importImagesToDraft(files);
  if (!n) { App.draft = null; return; }
  if (n === 1) toast('Image importée — recadrez ou ajustez', 'ok');
  else toast(plural(n, 'image importée', 'images importées'), 'ok');
  renderEditor();
}

async function importPdf() {
  const files = await pickFiles({ accept: 'application/pdf,.pdf', multiple: false });
  if (!files.length) return;
  const f = files[0];
  if (f.size > 40 * 1024 * 1024) { toast('PDF trop volumineux (limite 40 Mo)', 'err'); return; }
  busyBar(true);
  const info = await PDF.inspect(f);
  busyBar(false);
  const name = f.name.replace(/\.pdf$/i, '') || 'PDF importé';
  const doc = await Repo.create({
    name, pages: [], file: f, thumb: info.thumb, source: 'import-pdf'
  });
  doc.pageCount = info.pageCount || doc.pageCount;
  doc.kind = 'pdf';
  await Repo.update(doc);
  if (!doc.pageCount) await refreshPdfPageCount(doc.id);
  toast('PDF importé (' + plural(info.pageCount || 0, 'page', 'pages') + ', ' + fmtBytes(f.size) + ')', 'ok', 4000);
  App.detailTab = 'preview';
  go('detail', doc.id);
}

async function mergePdfs() {
  const files = await pickFiles({ accept: 'application/pdf,.pdf', multiple: true });
  if (!files.length) return;
  if (files.length < 2) { toast('Sélectionnez au moins 2 PDF pour fusionner', 'err'); return; }
  busyBar(true);
  const list = [];
  for (const f of files) {
    try { list.push({ file: f, name: f.name.replace(/\.pdf$/i, ''), bytes: new Uint8Array(await f.arrayBuffer()) }); }
    catch (e) { toast('Lecture impossible : ' + f.name, 'err'); }
  }
  busyBar(false);
  if (list.length < 2) { toast('Il faut au moins 2 PDF valides', 'err'); return; }
  const s = openSheet({
    title: 'Fusionner ' + list.length + ' PDF',
    sub: 'Les documents seront assemblés dans cet ordre.',
    body: `<div class="sheet-list">${list.map((f, i) =>
        `<div class="row" style="padding:9px 6px"><span class="tag blue">${i + 1}</span>
          <span class="grow small" style="font-weight:600">${escapeHtml(f.name)}</span>
          <span class="tiny muted">${fmtBytes(f.file.size)}</span></div>`).join('')}</div>
      <div class="field"><label>Nom du fichier fusionné</label>
        <input id="mergeName" value="${escapeHtml('Fusion ' + new Date().toLocaleDateString('fr-FR'))}"></div>`,
    actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Fusionner', cls: 'primary', act: 'merge-go', close: true }],
    onMount: (sheet) => {
      $('[data-act="merge-go"]', sheet).addEventListener('click', async () => {
        const name = ($('#mergeName').value || 'Fusion').trim();
        try {
          busyBar(true);
          const { blob, pageCount } = await PDF.merge(list.map(l => ({ bytes: l.bytes, name: l.name })), { name });
          busyBar(false);
          const file = new File([blob], slugify(name) + '.pdf', { type: 'application/pdf' });
          const info = await PDF.inspect(file);
          const doc = await Repo.create({ name, pages: [], file, thumb: info.thumb || null, source: 'merge' });
          doc.kind = 'pdf'; doc.pageCount = pageCount;
          await Repo.update(doc);
          await refreshPdfPageCount(doc.id);
          toast('Fusion réussie : ' + plural(pageCount, 'page', 'pages') + ' · ' + fmtBytes(blob.size), 'ok', 4500);
          App.detailTab = 'preview';
          setTimeout(() => go('detail', doc.id), 120);
        } catch (e) {
          busyBar(false);
          toast('Fusion impossible : ' + e.message, 'err', 6000);
        }
      });
    }
  });
}
