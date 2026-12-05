/* =============================================================================
 * ScanPro AI — vues : Accueil, Documents, Paramètres, Détail document
 * ========================================================================== */
'use strict';

const ICON = (id, cls = 'ico') => `<svg class="${cls}"><use href="#${id}"/></svg>`;

function emptyState({ icon = 'i-folder', title, text, action = '' }) {
  return `<div class="empty"><div class="e-ico">${ICON(icon, 'ico lg')}</div>
    <h3>${escapeHtml(title)}</h3><p>${text}</p>${action}</div>`;
}

function docCard(doc, { compact = false } = {}) {
  const ocrTag = doc.ocr && doc.ocr.status === 'done'
    ? `<span class="tag ok">${ICON('i-check', 'ico sm')} OCR</span>`
    : (doc.ocr && doc.ocr.status === 'failed' ? `<span class="tag warn">OCR échoué</span>` : '');
  const kindTag = doc.kind === 'pdf' ? `<span class="tag blue">PDF importé</span>` : '';
  const thumb = doc.thumb
    ? `<img src="${doc.thumb}" alt="">`
    : `<svg class="ico lg muted"><use href="#i-file"/></svg>`;
  return `<button class="doc-item" data-act="open-doc" data-id="${doc.id}">
    <div class="doc-thumb">${thumb}</div>
    <div class="doc-meta">
      <b>${escapeHtml(doc.name)}</b>
      <div class="meta-line">
        <span>${fmtDate(doc.createdAt)}</span>
        <span>·</span>
        <span>${plural(doc.pageCount || 0, 'page', 'pages')}</span>
        ${compact ? '' : `<span>·</span><span>${fmtBytes(doc.bytes)}</span>`}
      </div>
      <div class="meta-line" style="margin-top:5px">${kindTag}${ocrTag}${App.selectionMode ? `<span class="tag ${App.selectedDocs.has(doc.id)?'blue':''}">${App.selectedDocs.has(doc.id)?'☑ Sélectionné':'☐ À sélectionner'}</span>` : ''}${doc.favorite ? '<span class="tag warn">★ Favori</span>' : ''}${doc.category ? `<span class="tag">${escapeHtml(doc.category)}</span>` : ''}${(doc.tags || []).slice(0,3).map(t => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>
    </div>
    <span class="doc-row-actions" role="button" aria-label="Actions" data-act="doc-menu" data-id="${doc.id}">
      ${ICON('i-more', 'ico')}
    </span>
  </button>`;
}

/* =============================== ACCUEIL ================================= */
function viewHome() {
  const docs = App.docs;
  const recent = docs.slice(0, 4);
  const totalPages = docs.reduce((s, d) => s + (d.pageCount || 0), 0);
  const firstName = Settings.get('userName') || '';
  return `
  <header class="appbar">
    <div class="appbar-row">
      <div class="brand">
        <div class="brand-mark"><svg viewBox="0 0 24 24" class="ico"><use href="#i-scan"/></svg></div>
        <div>
          <div class="brand-name">ScanPro AI</div>
          <div class="brand-sub">Scanner & OCR</div>
        </div>
      </div>
      <button class="icon-btn" data-act="go-settings" aria-label="Paramètres">${ICON('i-settings')}</button>
    </div>
    <div class="hello">
      <h2>${firstName ? 'Bonjour ' + escapeHtml(firstName) : 'Prêt à numériser'}</h2>
      <p>Scannez, reconnaissez le texte et exportez en PDF. ${ICON('i-shield', 'ico sm')} Tout reste sur l'appareil · ${docs.length} document(s), ${totalPages} page(s).</p>
    </div>
  </header>

  <div class="content">
    <section class="scan-cta">
      <div class="cta-top">
        <div class="cta-badge">${ICON('i-camera', 'ico')}</div>
        <div>
          <h3>Nouveau scan</h3>
          <p>Caméra live, multi-pages, OCR et PDF</p>
        </div>
      </div>
      <button class="btn btn-camera" data-act="scan-camera">
        ${ICON('i-camera', 'ico')} Scanner avec la caméra
      </button>
      <div class="mini-row">
        <button class="btn" data-act="import-image">${ICON('i-image', 'ico sm')} Importer une image</button>
        <button class="btn" data-act="import-pdf">${ICON('i-pdf', 'ico sm')} Importer un PDF</button>
      </div>
    </section>

    <div class="quick-grid">
      <button class="quick" data-act="merge-pdfs">
        <span class="q-ico">${ICON('i-merge', 'ico sm')}</span>
        <span><b>Fusionner des PDF</b><span>2 fichiers ou plus</span></span>
      </button>
      <button class="quick" data-act="go-tools">
        <span class="q-ico">${ICON('i-grid', 'ico sm')}</span>
        <span><b>Outils</b><span>Convertir, modifier, utilitaires</span></span>
      </button>
    </div>

    <div class="section-head">
      <h2>Rechercher</h2>
    </div>
    <label class="search">
      ${ICON('i-search')}
      <input id="homeSearch" type="search" placeholder="Nom du document ou texte reconnu…"
        value="${escapeHtml(App.search)}" enterkeyhint="search" autocomplete="off">
      ${App.search ? `<button class="clear" data-act="clear-search" aria-label="Effacer">${ICON('i-x', 'ico sm')}</button>` : ''}
    </label>
    <div id="searchResults">${App.search ? searchResultsHtml(App.search) : ''}</div>

    <div class="section-head">
      <h2>Derniers documents</h2>
      ${docs.length > 4 ? `<button class="link" data-act="go-docs">Tout voir</button>` : ''}
    </div>
    <div class="doc-list">
      ${recent.length
        ? recent.map(d => docCard(d)).join('')
        : emptyState({
            icon: 'i-scan',
            title: 'Aucun document pour l\'instant',
            text: 'Scannez une page ou importez une image pour commencer. Tout reste sur votre téléphone.',
            action: `<button class="btn primary" data-act="scan-camera">${ICON('i-camera', 'ico sm')} Commencer</button>`
          })}
    </div>
    ${docs.length > 4 ? `<button class="btn ghost mt14" data-act="go-docs">Voir les ${docs.length} documents</button>` : ''}
  </div>`;
}

function searchResultsHtml(q) {
  const needle = q.toLowerCase();
  const hits = App.docs.filter(d =>
    (d.name || '').toLowerCase().includes(needle) ||
    (d.text || '').toLowerCase().includes(needle));
  if (!hits.length) {
    return `<div class="banner info mt10">${ICON('i-info', 'ico sm')}
      <span>Aucun résultat pour « ${escapeHtml(q)} ». La recherche porte sur le nom et sur le texte reconnu (OCR).</span></div>`;
  }
  return `<div class="doc-list mt10">${hits.slice(0, 6).map(d => docCard(d, { compact: true })).join('')}</div>`;
}

/* ============================== DOCUMENTS ================================ */
function viewDocs() {
  const filters = [['all', 'Tous'], ['scan', 'Scans'], ['pdf', 'PDF importés'], ['ocr', 'Avec OCR'], ['fav', 'Favoris']];
  let docs = App.docs.slice();
  if (App.docFilter === 'scan') docs = docs.filter(d => d.kind !== 'pdf');
  if (App.docFilter === 'pdf') docs = docs.filter(d => d.kind === 'pdf');
  if (App.docFilter === 'ocr') docs = docs.filter(d => d.ocr && d.ocr.status === 'done');
  if (App.docFilter === 'fav') docs = docs.filter(d => d.favorite);
  if (App.search) {
    const n = App.search.toLowerCase();
    docs = docs.filter(d => (d.name || '').toLowerCase().includes(n) || (d.text || '').toLowerCase().includes(n));
  }
  const sorters = { 'date-desc':(a,b)=>(b.createdAt||0)-(a.createdAt||0), 'date-asc':(a,b)=>(a.createdAt||0)-(b.createdAt||0), name:(a,b)=>String(a.name).localeCompare(String(b.name),'fr'), pages:(a,b)=>(b.pageCount||0)-(a.pageCount||0), size:(a,b)=>(b.bytes||0)-(a.bytes||0), type:(a,b)=>String(a.kind).localeCompare(String(b.kind)) || String(a.name).localeCompare(String(b.name),'fr') };
  docs.sort(sorters[App.docSort] || sorters['date-desc']);
  const totalBytes = App.docs.reduce((s, d) => s + (d.bytes || 0), 0);
  return `
  <header class="appbar">
    <div class="appbar-row">
      <h1 style="margin-left:2px">Documents</h1>
      <button class="icon-btn" data-act="toggle-theme" aria-label="Basculer mode nuit / jour">${ICON(Settings.get('theme')==='dark' ? 'i-sun' : 'i-moon')}</button>
      <button class="icon-btn" data-act="merge-pdfs" aria-label="Fusionner des PDF">${ICON('i-merge')}</button>
      <button class="icon-btn" data-act="scan-camera" aria-label="Nouveau scan">${ICON('i-plus')}</button>
    </div>
    <label class="search">${ICON('i-search')}
      <input id="docsSearch" type="search" placeholder="Rechercher un document…" value="${escapeHtml(App.search)}"
        autocomplete="off">
      ${App.search ? `<button class="clear" data-act="clear-search" aria-label="Effacer">${ICON('i-x', 'ico sm')}</button>` : ''}
    </label>
    <div class="filters" id="docFilters" style="padding:12px 0 0">
      ${filters.map(([k, l]) => `<button class="chip sm ${App.docFilter === k ? 'on' : ''}"
        data-act="filter-docs" data-key="${k}">${l}</button>`).join('')}
    </div>
  </header>
  <div class="content">
    <div class="row small muted" style="margin:0 2px 10px">
      <span class="grow">${plural(docs.length, 'document', 'documents')} · ${fmtBytes(totalBytes)}</span>
    </div>
    <div class="row wrap" style="gap:7px;margin-bottom:10px">
      <button class="btn xs soft" data-act="docs-sort">Trier : ${{ 'date-desc':'Date ↓', 'date-asc':'Date ↑', name:'Nom', pages:'Pages', size:'Taille', type:'Type' }[App.docSort] || 'Date ↓'}</button>
      <button class="btn xs soft" data-act="docs-select-mode">${App.selectionMode ? 'Terminer la sélection' : 'Sélection multiple'}</button>
      <button class="btn xs ghost" data-act="docs-duplicates">Doublons documents</button>
    </div>
    ${App.selectionMode ? `<div class="banner info" style="margin-bottom:10px"><span><b>${App.selectedDocs.size} sélectionné(s).</b> Touchez les documents pour les cocher.</span></div>
    <div class="row wrap" style="gap:7px;margin-bottom:10px">
      <button class="btn xs soft" data-act="docs-batch-rename">Renommer par lots</button>
      <button class="btn xs soft" data-act="docs-batch-fav">Favoris</button>
      <button class="btn xs soft" data-act="docs-batch-cat">Catégorie</button>
      <button class="btn xs danger" data-act="docs-batch-delete">Supprimer</button>
    </div>` : ''}
    <div class="doc-list">
      ${docs.length ? docs.map(d => docCard(d)).join('')
        : emptyState({
            icon: App.search ? 'i-search' : 'i-folder',
            title: App.search ? 'Aucun résultat' : 'Votre bibliothèque est vide',
            text: App.search ? 'Essayez un autre mot-clé (nom ou texte reconnu).' : 'Les documents que vous scannez apparaissent ici.',
            action: App.search ? `<button class="btn ghost" data-act="clear-search">Effacer la recherche</button>`
              : `<button class="btn primary" data-act="scan-camera">${ICON('i-camera', 'ico sm')} Scanner un document</button>`
          })}
    </div>
  </div>`;
}

/* ============================== PARAMÈTRES =============================== */
async function viewSettings() {
  const st = await storageInfo();
  const pct = st.quota ? clamp((st.usage / st.quota) * 100, 0.1, 100) : 0;
  const langs = Settings.get('ocrLangs');
  const langLabel = ({ 'fra+eng':'Français + Anglais', fra:'Français', eng:'Anglais', spa:'Espagnol', deu:'Allemand', ita:'Italien', por:'Portugais', 'fra+eng+spa':'Français + Anglais + Espagnol', 'fra+eng+deu':'Français + Anglais + Allemand' })[langs] || langs;
  const q = Settings.get('quality');
  return `
  <header class="appbar">
    <div class="appbar-row"><h1 style="margin-left:2px">Paramètres</h1></div>
    <div class="hello" style="margin-top:8px">
      <h2 style="font-size:20px">Préférences</h2>
      <p>Confidentialité, OCR et stockage local.</p>
    </div>
  </header>
  <div class="content">
    <div class="banner ok">${ICON('i-shield', 'ico sm')}
      <span><b>Aucun document n'est envoyé à un serveur.</b> Images, textes OCR et PDF restent sur cet appareil, sans compte.
      Seules les bibliothèques et modèles OCR publics peuvent être téléchargés depuis le CDN jsDelivr si les fichiers locaux sont bloqués par l'hébergeur — aucun document n'est transmis dans ce cas.</span></div>

    <div class="set-group">
      <h3>1 · Apparence</h3>
      <div class="set-row"><span class="s-ico">${ICON('i-sun', 'ico sm')}</span><span class="s-body"><b>Mode sombre</b><span>Interface adaptée aux environnements peu éclairés</span></span><button class="switch ${Settings.get('theme')==='dark'?'on':''}" data-act="toggle-theme" role="switch" aria-checked="${Settings.get('theme')==='dark'}"><i></i></button></div>
    </div>

    <div class="set-group">
      <h3>2 · Scan et caméra</h3>
      <div class="set-row">
        <span class="s-ico">${ICON('i-corners', 'ico sm')}</span>
        <span class="s-body"><b>Détection automatique des contours</b><span>Redresser la perspective à la capture</span></span>
        <button class="switch ${Settings.get('autoDetect') !== false ? 'on' : ''}" data-act="toggle-autodetect"
          role="switch" aria-checked="${Settings.get('autoDetect') !== false}" aria-label="Détection des contours"></button>
      </div>
    </div>

    <div class="set-group">
      <h3>3 · OCR et langues</h3>
      <button class="set-row" data-act="set-langs">
        <span class="s-ico">${ICON('i-text', 'ico sm')}</span>
        <span class="s-body"><b>Langues OCR</b><span>${langLabel}</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
      <button class="set-row" data-act="set-country">
        <span class="s-ico">${ICON('i-info', 'ico sm')}</span>
        <span class="s-body"><b>Pays et fiscalité</b><span>${(Settings.get('country') || 'FR') === 'MU' ? 'Maurice — codes libres, VAT 15 %' : 'France — PCG, TVA française'}</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
      <button class="set-row" data-act="set-ocr-engine">
        <span class="s-ico">${ICON('i-sparkles', 'ico sm')}</span>
        <span class="s-body"><b>OCR renforcé (PaddleOCR)</b><span>${({ tesseract: 'Désactivé — Tesseract seul', hybrid: 'Hybride : relecture des pages peu lisibles', paddle: 'Renforcé seul' })[Settings.get('ocrEngine') || 'tesseract']}</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
      <button class="set-row" data-act="set-quality">
        <span class="s-ico">${ICON('i-image', 'ico sm')}</span>
        <span class="s-body"><b>Qualité des exports</b><span>${q === 'high' ? 'Élevée (2400 px)' : 'Standard (1600 px)'}</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
      <div class="set-row">
        <span class="s-ico">${ICON('i-sparkles', 'ico sm')}</span>
        <span class="s-body"><b>OCR automatique</b><span>Lancer l'OCR après chaque scan</span></span>
        <button class="switch ${Settings.get('autoOcr') ? 'on' : ''}" data-act="toggle-autoocr"
          role="switch" aria-checked="${Settings.get('autoOcr')}" aria-label="OCR automatique"></button>
      </div>
    </div>

    <div class="set-group">
      <h3>4 · Stockage local et sauvegardes</h3>
      <button class="set-row" data-act="backup-export"><span class="s-ico">${ICON('i-download', 'ico sm')}</span><span class="s-body"><b>Exporter la bibliothèque</b><span>Archive ZIP : documents, pages, OCR et PDF importés</span></span><span class="chev">${ICON('i-chevron', 'ico sm')}</span></button>
      <button class="set-row" data-act="backup-import"><span class="s-ico">${ICON('i-folder', 'ico sm')}</span><span class="s-body"><b>Importer une sauvegarde</b><span>Ajoute les documents sans écraser la bibliothèque actuelle</span></span><span class="chev">${ICON('i-chevron', 'ico sm')}</span></button>

      <div class="set-row" style="align-items:flex-start;flex-direction:column;gap:4px">
        <div class="row" style="width:100%">
          <span class="s-ico">${ICON('i-folder', 'ico sm')}</span>
          <span class="s-body">
            <b>${fmtBytes(App.docs.reduce((s, d) => s + (d.bytes || 0), 0))} utilisés</b>
            <span>${st.quota ? 'Sur ' + fmtBytes(st.quota) + ' disponibles' : 'Quota navigateur inconnu'}
            ${st.fallback ? ' — mode mémoire (non persistant)' : ''}</span>
          </span>
        </div>
        <div class="meter" style="width:100%"><i style="width:${pct}%"></i></div>
        <span class="tiny muted">${pct < 1 ? 'moins de 1' : pct.toFixed(1)} % du quota du navigateur utilisé.</span>
      </div>
      <button class="set-row" data-act="clear-all">
        <span class="s-ico" style="color:#B91C1C;background:#FDECEC">${ICON('i-trash', 'ico sm')}</span>
        <span class="s-body"><b>Supprimer tous les documents</b><span>Efface tout du stockage local</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
    </div>

    <div class="set-group">
      <h3>5 · Confidentialité et permissions</h3>
      <button class="set-row" data-act="show-permissions">
        <span class="s-ico">${ICON('i-lock', 'ico sm')}</span>
        <span class="s-body"><b>Permissions utilisées</b><span>Caméra, fichiers — à la demande</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
    </div>

    <div class="set-group">
      <h3>6 · Comptabilité et plan comptable</h3>
      <button class="set-row" data-act="go-acc"><span class="s-ico">${ICON('i-calc', 'ico sm')}</span><span class="s-body"><b>Plan comptable, journaux et règles</b><span>Configurés dans l'écran Comptabilité (source unique)</span></span><span class="chev">${ICON('i-chevron', 'ico sm')}</span></button>
    </div>

    <div class="set-group">
      <h3>7 · Aide et version</h3>
      <button class="set-row" data-act="show-roadmap">
        <span class="s-ico">${ICON('i-sparkles', 'ico sm')}</span>
        <span class="s-body"><b>Feuille de route V2 → V4</b><span>IA, détection de contours, APK Android</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
      <button class="set-row" data-act="show-help">
        <span class="s-ico">${ICON('i-info', 'ico sm')}</span>
        <span class="s-body"><b>Aide & bonnes pratiques</b><span>Conseils pour un bon OCR</span></span>
        <span class="chev">${ICON('i-chevron', 'ico sm')}</span>
      </button>
    </div>
    <div class="about">
      <b>ScanPro AI</b> — version ${ScanPro.version} (Web)<br>
      OCR Tesseract.js · PDF jsPDF &amp; pdf-lib · vision locale (contours + perspective)<br>
      Hors-ligne après premier chargement complet (voir l'état du cache dans Stockage local)<br>
      ${st.fallback ? '<br><b style="color:#B45309">Attention :</b> IndexedDB indisponible (navigation privée) — les documents ne survivront pas à la fermeture.' : ''}
    </div>
  </div>`;
}

/* ============================ DÉTAIL DOCUMENT ============================ */
function viewDocDetail() {
  const doc = App.doc;
  if (!doc) return emptyState({ icon: 'i-alert', title: 'Document introuvable', text: 'Il a peut-être été supprimé.' });
  const pages = App.docPages;
  const p = pages[App.detailPage] || pages[0];
  const tab = App.detailTab;
  const text = doc.text || '';
  return `
  <header class="appbar">
    <div class="appbar-row">
      <button class="icon-btn" data-act="go-back" aria-label="Retour">${ICON('i-back')}</button>
      <h1>${escapeHtml(doc.name)}</h1>
      <button class="icon-btn" data-act="doc-menu" data-id="${doc.id}" aria-label="Actions du document">${ICON('i-more')}</button>
    </div>
    <div class="row small" style="margin-top:10px;color:#A9BFDF;gap:8px">
      <span>${plural(doc.pageCount || pages.length, 'page', 'pages')}</span><span>·</span>
      <span>${fmtDate(doc.createdAt)}</span><span>·</span>
      <span>${fmtBytes(doc.bytes)}</span>
    </div>
  </header>
  <div class="content">
    <div class="detail-tabs">
      <button class="${tab === 'preview' ? 'on' : ''}" data-act="detail-tab" data-tab="preview">${ICON('i-eye')} Aperçu</button>
      <button class="${tab === 'text' ? 'on' : ''}" data-act="detail-tab" data-tab="text">${ICON('i-text')} Texte OCR</button>
      <button class="${tab === 'ai' ? 'on' : ''}" data-act="detail-tab" data-tab="ai">${ICON('i-sparkles')} Assistant IA</button>
    </div>

    ${tab === 'preview' ? previewTab(doc, pages, p) : ''}
    ${tab === 'text' ? textTab(doc, text) : ''}
    ${tab === 'ai' ? aiTab(doc) : ''}
  </div>`;
}

function previewTab(doc, pages, p) {
  if (!pages.length) {
    // PDF importé / fusionné : pas de pages rendues, on affiche la vignette de la 1re page
    return `
    ${doc.thumb
      ? `<div class="preview-box"><img id="previewImg" src="${doc.thumb}" alt="Première page du PDF"></div>
         <div class="preview-nav"><span>Aperçu de la 1<sup>re</sup> page</span>
           <span>${plural(doc.pageCount || 0, 'page', 'pages')}</span></div>`
      : `<div class="banner info">${ICON('i-info', 'ico sm')}
          <span>Ce PDF de ${plural(doc.pageCount || 0, 'page', 'pages')} est conservé intact.
          Son aperçu n'a pas pu être généré sur cet appareil, mais le fichier reste téléchargeable,
          partageable et imprimable.</span></div>`}
    <div class="btn-col mt14">
      <button class="btn primary" data-act="doc-pdf-download">${ICON('i-download', 'ico sm')} Télécharger le PDF</button>
      <div class="btn-row">
        <button class="btn ghost" data-act="doc-share-pdf">${ICON('i-share', 'ico sm')} Partager</button>
        <button class="btn ghost" data-act="doc-print">${ICON('i-printer', 'ico sm')} Imprimer</button>
      </div>
      <button class="btn ghost" data-act="doc-rename">${ICON('i-edit', 'ico sm')} Renommer</button>
      <button class="btn danger" data-act="doc-delete">${ICON('i-trash', 'ico sm')} Supprimer le document</button>
    </div>
    <div class="banner warn mt14">${ICON('i-alert', 'ico sm')}
      <span><b>PDF importé :</b> il est conservé tel quel (l'original n'est pas réencodé).
      Vous pouvez lancer l'<b>OCR page par page</b> ou en faire des images pour le retraiter.</span></div>
      <div class="btn-col mt10">
        <button class="btn soft" data-act="doc-ocr">${ICON('i-text', 'ico sm')} Extraire le texte (OCR des pages)</button>
        <button class="btn soft" data-act="doc-to-images">${ICON('i-image', 'ico sm')} Convertir en pages modifiables</button>
      </div>`;
  }
  return `
  <div class="preview-box" id="previewBox" style="touch-action:pan-y">
    <img id="previewImg" src="${p.thumb || p.src}" alt="Aperçu de la page ${App.detailPage + 1}">
  </div>
  <div class="preview-nav">
    <button class="btn xs ghost" data-act="preview-prev" ${App.detailPage <= 0 ? 'disabled' : ''}>${ICON('i-back', 'ico sm')} Préc.</button>
    <span>Page ${App.detailPage + 1} / ${pages.length}</span>
    <button class="btn xs ghost" data-act="preview-next" ${App.detailPage >= pages.length - 1 ? 'disabled' : ''}>Suiv. ${ICON('i-chevron', 'ico sm')}</button>
  </div>
  <div class="btn-col mt14">
    <button class="btn primary" data-act="doc-pdf-download">${ICON('i-download', 'ico sm')} Télécharger le PDF</button>
    <div class="btn-row">
      <button class="btn ghost" data-act="doc-share-pdf">${ICON('i-share', 'ico sm')} Partager</button>
      <button class="btn ghost" data-act="doc-print">${ICON('i-printer', 'ico sm')} Imprimer</button>
    </div>
    <div class="btn-row">
      <button class="btn soft" data-act="doc-export-images">${ICON('i-image', 'ico sm')} Exporter en images</button>
      <button class="btn soft" data-act="doc-edit">${ICON('i-edit', 'ico sm')} Modifier</button>
    </div>
    <button class="btn ghost" data-act="doc-ocr-zone">${ICON('i-zone', 'ico sm')} OCR d'une zone</button>
    <button class="btn ghost" data-act="doc-pdf-tools">${ICON('i-pdf', 'ico sm')} Outils PDF avancés</button>
    <button class="btn ghost" data-act="doc-history">${ICON('i-info', 'ico sm')} Historique des modifications</button>
    <div class="btn-row"><button class="btn ghost" data-act="doc-favorite">${doc.favorite ? '★ Retirer des favoris' : '☆ Ajouter aux favoris'}</button>
    <button class="btn ghost" data-act="doc-meta">${ICON('i-folder', 'ico sm')} Catégorie / étiquettes</button></div>
    <button class="btn ghost" data-act="doc-ocr">${ICON('i-text', 'ico sm')} ${doc.ocr && doc.ocr.status === 'done' ? 'Relancer l\'OCR' : 'Extraire le texte (OCR)'}</button>
    <button class="btn ghost" data-act="doc-rename">${ICON('i-edit', 'ico sm')} Renommer</button>
    <button class="btn danger" data-act="doc-delete">${ICON('i-trash', 'ico sm')} Supprimer le document</button>
  </div>`;
}

function textTab(doc, text) {
  const ok = doc.ocr && doc.ocr.status === 'done';
  return `
  ${ok ? '' : `<div class="banner warn">${ICON('i-alert', 'ico sm')}
    <span><b>Aucun texte reconnu pour ce document.</b> Lancez l'extraction OCR : elle s'exécute localement
    et peut prendre quelques secondes par page.</span></div>
    <button class="btn primary mb14" data-act="doc-ocr">${ICON('i-text', 'ico sm')} Extraire le texte (OCR)</button>`}
  <textarea class="textarea" id="ocrEditor" spellcheck="false"
    placeholder="Le texte reconnu apparaîtra ici. Vous pourrez le corriger, le copier et le partager.">${escapeHtml(text)}</textarea>
  <div class="text-meta">
    <span>${text ? plural(text.trim().split(/\s+/).filter(Boolean).length, 'mot', 'mots') + ' · ' + plural(text.length, 'caractère', 'caractères') : 'Aucun texte'}
    ${ok && doc.ocr.confidence ? ' · confiance ' + doc.ocr.confidence + ' %' : ''}${ok && doc.ocr.engine && doc.ocr.engine !== 'tesseract' ? ' · moteur ' + (doc.ocr.engine === 'paddleocr' ? 'renforcé' : 'hybride') : ''}</span>
    <span id="saveHint" class="tiny"></span>
  </div>
  <div class="btn-row mt10">
    <button class="btn ghost" data-act="text-copy">${ICON('i-copy', 'ico sm')} Copier</button>
    <button class="btn ghost" data-act="text-share">${ICON('i-share', 'ico sm')} Partager</button>
  </div>
  <div class="btn-row mt10">
    <button class="btn soft" data-act="text-save">${ICON('i-check', 'ico sm')} Enregistrer</button>
    <button class="btn soft" data-act="text-find">${ICON('i-search', 'ico sm')} Rechercher</button>
  </div>
  ${ok && (Settings.get('ocrEngine') || 'tesseract') !== 'tesseract' ? `<div class="btn-row mt10"><button class="btn ghost" data-act="doc-ocr-boost">${ICON('i-sparkles', 'ico sm')} Relire avec le moteur renforcé</button></div>` : ''}
  <div class="btn-row mt10">
    <button class="btn ghost" data-act="text-export-txt">${ICON('i-download', 'ico sm')} Export TXT</button>
    <button class="btn ghost" data-act="text-export-docx">${ICON('i-file', 'ico sm')} Export DOCX</button>
  </div>
  ${(doc.ocrUncertain && doc.ocrUncertain.length) ? `<div class="banner warn mt10">${ICON('i-alert','ico sm')}<span><b>Zones incertaines :</b> ${doc.ocrUncertain.slice(0,12).map(w => escapeHtml(w.text + ' (' + w.confidence + ' %)')).join(', ')}. Vérifiez ces mots dans l’image.</span></div>` : ''}
  ${ok ? `<div class="row mt14 small muted" style="gap:6px">${ICON('i-info', 'ico sm')}
    <span>Texte extrait le ${fmtDate(doc.ocr.at || doc.createdAt)} · ${doc.ocr.confidence || 0} % de confiance.</span></div>` : ''}`;
}

function aiTab(doc) {
  const text = doc.text || '';
  const hasText = text.trim().length > 40;
  return `
  <div class="ai-note mb14">${ICON('i-alert', 'ico sm')}
    <span><b>Assistant IA — aperçu.</b> Les analyses ci-dessous fonctionnent <b>hors-ligne</b> avec des règles
    déterministes (pas de modèle de langage). Les résumés avancés, l'extraction intelligente de factures et
    la classification fine nécessiteront un serveur ou une clé API : ces fonctions sont marquées
    <span class="soon">À venir</span> et ne prétendent pas fonctionner.</span></div>

  ${hasText ? '' : `<div class="banner warn">${ICON('i-text', 'ico sm')}
    <span>Lancez d'abord l'OCR : l'assistant analyse le texte reconnu.</span></div>
    <button class="btn primary mb14" data-act="doc-ocr">${ICON('i-text', 'ico sm')} Extraire le texte</button>`}

  <div class="ai-card">
    <h4>${ICON('i-sparkles', 'ico sm')} Classification du document
      <span class="tag ok" style="margin-left:auto">Hors-ligne</span></h4>
    <div id="aiClass">${hasText ? '' : '<p class="small muted mb0">Disponible après l\'OCR.</p>'}</div>
    ${hasText ? `<button class="btn xs soft mt10" data-act="ai-classify">Analyser</button>` : ''}
  </div>

  <div class="ai-card">
    <h4>${ICON('i-text', 'ico sm')} Entités détectées
      <span class="tag ok" style="margin-left:auto">Hors-ligne</span></h4>
    <div id="aiEntities">${hasText ? '' : '<p class="small muted mb0">Disponible après l\'OCR.</p>'}</div>
    ${hasText ? `<button class="btn xs soft mt10" data-act="ai-entities">Extraction dates, montants, références</button>` : ''}
  </div>

  <div class="ai-card">
    <h4>${ICON('i-file', 'ico sm')} Résumé automatique
      <span class="tag ok" style="margin-left:auto">Hors-ligne</span></h4>
    <div id="aiSummary">${hasText ? '' : '<p class="small muted mb0">Disponible après l\'OCR.</p>'}</div>
    ${hasText ? `<button class="btn xs soft mt10" data-act="ai-summary">Générer un résumé</button>` : ''}
  </div>

  <div class="ai-card">
    <h4>${ICON('i-sparkles', 'ico sm')} Assistant documentaire local</h4>
    <div class="field" style="margin:2px 0 0"><input id="aiAsk" placeholder="Posez une question sur le texte reconnu…"></div>
    <div class="row wrap mt10" style="gap:6px">
      <button class="btn xs soft" data-act="ai-chip" data-q="Résume ce document">Résume ce document</button>
      <button class="btn xs soft" data-act="ai-chip" data-q="Extrais les dates et montants">Dates et montants</button>
      <button class="btn xs soft" data-act="ai-chip" data-q="Trouve le numéro de facture">Numéro de facture</button>
      <button class="btn xs soft" data-act="ai-chip" data-q="Classe ce document">Classe ce document</button>
      <button class="btn xs soft" data-act="ai-chip" data-q="Traduis le texte reconnu">Traduire</button>
    </div>
    <button class="btn xs primary mt10" data-act="ai-ask">Demander</button>
    <div id="aiAnswer" class="ai-out mt10"></div>
  </div>

  <div class="ai-card">
    <h4>${ICON('i-search', 'ico sm')} Recherche dans le document</h4>
    <div class="field" style="margin:2px 0 0">
      <input id="aiQuery" placeholder="Ex. : numéro de facture, montant, date…" autocomplete="off">
    </div>
    <button class="btn xs soft mt10" data-act="ai-search">Rechercher</button>
    <div id="aiSearchOut" class="mt10"></div>
  </div>

  <div class="ai-card">
    <h4>${ICON('i-sparkles', 'ico sm')} Facture → données structurées
      <span class="tag ok" style="margin-left:auto">Local</span></h4>
    <p class="small muted" style="margin:0">Extraction locale par règles, champs modifiables avant export CSV/JSON. Les valeurs absentes restent « Non détecté » ; ce n’est pas une validation comptable.</p>
    <button class="btn xs soft mt10" data-act="ai-invoice-demo">Extraire les champs facture</button>
    <div id="aiInvoiceOut" class="mt10"></div>
  </div>

  <div class="ai-card">
    <h4>${ICON('i-sparkles', 'ico sm')} Résumé IA avancé &amp; questions-réponses
      <span class="soon" style="margin-left:auto">Serveur / API requis</span></h4>
    <p class="small muted" style="margin:0">Requiert un service externe (LLM). ScanPro AI n'envoie
      <b>aucun</b> document à un serveur sans votre accord explicite ; cette connexion n'est pas configurée.</p>
    <button class="btn xs ghost mt10" data-act="show-ia-requirements">Ce qu'il faut pour l'activer</button>
  </div>`;
}

/* ================================= OUTILS V2.6 ============================ */
function toolItem(act, icon, label, tone='') { return `<button class="tool-item" data-act="${act}"><span class="tool-ico ${tone}">${ICON(icon)}</span><span>${label}</span></button>`; }
function viewTools() {
  return `
  <header class="appbar tools-head"><div class="appbar-row">
    <h1>Outils</h1>
  </div><p class="tiny" style="color:#A9BFDF;margin:6px 2px 0">Fonctions avancées, regroupées par objectif. Les réglages sont dans Paramètres (icône sur l'Accueil).</p></header>
  <div class="content">
    <h2 class="tools-section">Scanner</h2><div class="tools-grid">
      ${toolItem('scan-camera','i-camera','Scanner')}
      ${toolItem('tool-burst','i-burst','Rafale','green')}
      ${toolItem('import-image','i-image','Importer images')}
      ${toolItem('import-pdf','i-pdf','Importer PDF','orange')}
      ${toolItem('merge-pdfs','i-merge','Fusionner PDF','green')}
      ${toolItem('tool-modes','i-folder','Modes de scan')}
    </div>
    <h2 class="tools-section">Convertir</h2><div class="tools-grid">
      ${toolItem('tool-doc-pdf','i-pdf','Document en PDF','orange')}
      ${toolItem('tool-doc-images','i-image','PDF en images')}
      ${toolItem('tool-doc-docx','i-file','Au Word (DOCX)')}
      ${toolItem('tool-doc-txt','i-text','Texte TXT','green')}
      ${toolItem('tool-pdf-pages','i-docs','Extraire pages PDF','orange')}
    </div>
    <h2 class="tools-section">Modifier</h2><div class="tools-grid">
      ${toolItem('tool-doc-clean','i-sparkles','Nettoyage magique','green')}
      ${toolItem('tool-doc-clean','i-wand','Gomme / retouche','green')}
      ${toolItem('tool-pdf-signature','i-edit','Signature / filigrane')}
      ${toolItem('tool-doc-edit','i-crop','Réorganiser / modifier')}
      ${toolItem('tool-doc-zone','i-zone','OCR de zone')}
      ${toolItem('tool-doc-ocr','i-text','Extraire texte OCR','green')}
    </div>
    <h2 class="tools-section">Utilitaires</h2><div class="tools-grid">
      ${toolItem('backup-export','i-download','Sauvegarder')}
      ${toolItem('backup-import','i-folder','Restaurer')}
      ${toolItem('docs-duplicates','i-copy','Doublons documents')}
      ${toolItem('tool-doc-print','i-printer','Imprimer')}
      ${toolItem('tool-assistant','i-sparkles','Assistant local','green')}
    </div>
    <div class="banner info">${ICON('i-info','ico sm')}<span>Assistant IA génératif distant : prévu plus tard, lorsqu’une clé API et un backend sécurisé seront disponibles. Aucun outil ci-dessus n’envoie vos documents.</span></div>
  </div>`;
}

/* ------------------------------------------------------ espace Comptabilité -- */
function viewAcc() {
  const docs = App.docs || [];
  const sel = docs.find(d => d.id === App.accDocId) || null;
  const acc = sel && sel.acc ? sel.acc : null;
  const accStale = !!(sel && acc && acc.textSnapshot != null && String(sel.text || '').slice(0, 400) !== acc.textSnapshot);
  const confChip = (c, st) => st === 'corrige' ? '<span class="chip ok">corrigé</span>'
    : c >= 80 ? `<span class="chip ok">${c} %</span>` : c >= 50 ? `<span class="chip warn">${c} %</span>`
    : c > 0 ? `<span class="chip err">${c} %</span>` : '<span class="chip err">Non reconnu</span>';
  let detail = '';
  if (sel && acc) {
    const d = acc.data;
    const labels = { docType: 'Type de document', lender: 'Prêteur', borrower: 'Emprunteur', loanAmount: 'Montant du prêt', rate: "Taux d'intérêt", duration: 'Durée (mois)', employee: 'Salarié', employer: 'Employeur', period: 'Période de paie', baseSalary: 'Salaire de base', hours: 'Heures', bonuses: 'Primes', absences: 'Absences (h/j)', gross: 'Salaire brut', employeeContributions: 'Cotisations salariales', employerContributions: 'Cotisations patronales', netTaxable: 'Net imposable', netSocial: 'Net social', netPayable: 'Net à payer', amountPaid: 'Montant versé', bank: 'Banque', holder: 'Titulaire du compte', iban: 'IBAN', bic: 'BIC', openingBalance: "Solde d'ouverture", closingBalance: 'Solde de clôture', supplier: 'Fournisseur / Client', address: 'Adresse', siren: 'SIREN', siret: 'SIRET', invoiceNumber: 'Numéro', issueDate: "Date d'émission", dueDate: "Date d'échéance", validityDate: 'Validité (devis)', expenseTotal: 'Total note de frais', expenseCount: 'Nombre de justificatifs', orderRef: 'Référence commande', paymentTerms: 'Conditions de règlement', deposit: 'Acompte', totalHT: 'Total HT', vatAmount: 'Montant TVA', totalTTC: 'Total TTC', currency: 'Devise' };
    detail = `
    <div class="card">
      <div class="row"><b class="grow">${escapeHtml(sel.name)}</b><span class="chip ${acc.edited ? 'warn' : 'ok'}">${acc.edited ? 'Corrigé manuellement' : 'Extraction automatique'}</span></div>
      ${accStale ? '<div class="banner warn"><span>⚠ Le texte OCR a été modifié depuis la dernière analyse : les résultats ci-dessous peuvent être <b>obsolètes</b>. Utilisez « Réanalyser » (vos corrections manuelles signalées seront conservées).</span></div>' : ''}
      <p class="tiny muted">Dernière analyse : ${acc.at ? new Date(acc.at).toLocaleString('fr-FR') : 'Non reconnu'}${acc.firstAt && acc.firstAt !== acc.at ? ' · Première analyse : ' + new Date(acc.firstAt).toLocaleString('fr-FR') : ''}</p>
      <label class="small muted">Type de document (proposé : ${escapeHtml((Acc.TYPES.find(x => x[0] === d.docType) || [])[1] || d.docType)} — modifiable)
      <select id="accTypeSel">${Acc.TYPES.map(([v, l]) => `<option value="${v}" ${d.docType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="invoice-grid">
      ${Object.keys(labels).filter(k => k === 'docType' || (d.fields || {})[k]).map(k => { const f = (d.fields || {})[k] || { value: 'Non reconnu', confidence: 0 }; return `<label>${labels[k]} ${confChip(f.confidence, f.status)}
        <span class="row"><input data-acc-field="${k}" value="${escapeHtml(f.value === 'Non reconnu' ? '' : f.value)}" placeholder="Non reconnu">
        ${f.zone ? `<button class="btn xs soft" data-act="acc-zone" data-page="${f.zone.page}" data-x="${f.zone.x}" data-y="${f.zone.y}" data-w="${f.zone.w}" data-h="${f.zone.h}">Voir p.${f.zone.page + 1}</button>` : ''}</span></label>`; }).join('')}
      </div>
      ${(d.transactions && d.transactions.length) ? `<h4>Opérations (${d.transactions.length}) — ordre du relevé préservé</h4>
      <div class="acc-lines">${d.transactions.map((x, i) => `<div class="row acc-line"><input data-acc-tx="${i}:date" value="${escapeHtml(x.date)}" size="9"><input data-acc-tx="${i}:label" value="${escapeHtml(x.label)}"><input data-acc-tx="${i}:debit" value="${x.debit ?? ''}" placeholder="Débit" size="7"><input data-acc-tx="${i}:credit" value="${x.credit ?? ''}" placeholder="Crédit" size="7"><input data-acc-tx="${i}:balance" value="${x.balance ?? ''}" placeholder="Solde" size="7">${x.duplicate ? '<span class="chip warn">doublon ?</span>' : ''}${x.status === 'a-verifier' ? '<span class="chip err">à vérifier</span>' : ''}</div>`).join('')}</div>
      ${(() => { const g = Acc.bankGroups(d); const props = Acc.bankProposals(d); const f = App.accFilter || 'all';
        const pctVal = g.total ? Math.round(g.validated / g.total * 100) : 0;
        const groupsHtml = g.groups.filter(gr => f === 'all' || gr.confLevel === f).map(gr => `<div class="grp-card">
          <div class="grp-head"><span class="grp-title">${escapeHtml(gr.tiers || 'Tiers non identifié')} — ${escapeHtml(gr.nature)}</span>
          <span class="chip ${gr.confLevel === 'élevé' ? 'ok' : gr.confLevel === 'moyen' ? 'warn' : 'err'}">confiance ${gr.confLevel} (${gr.confidence} %)</span></div>
          <div class="grp-meta">${gr.indexes.length} opération(s) · ${gr.sens === 'sortie' ? 'sorties' : 'entrées'} · total ${gr.total} · proposition : <b>${escapeHtml(gr.accountLabel)}</b><br>${escapeHtml(gr.explanation)} · origine : ${gr.origin === 'apprentissage' ? 'règle apprise validée' : gr.origin === 'utilisateur' ? 'votre affectation' : 'règle du dossier'}</div>
          <details><summary class="small">Voir les ${gr.indexes.length} opération(s) concernée(s)</summary><ul>${gr.indexes.map(j => { const x = props[j]; return `<li>${escapeHtml(x.date)} — ${escapeHtml(x.label)} · ${x.amount ?? ''} (${x.sens === 'sortie' ? 'débit' : 'crédit'})</li>`; }).join('')}</ul></details>
          <div class="row" style="margin-top:8px"><input id="grpacc-${gr.indexes[0]}" value="${escapeHtml(gr.account)}" size="8" placeholder="Compte"><span class="tiny muted">Corrigez si besoin, puis validez : ${gr.indexes.length} opération(s) au compte ci-dessus.</span></div>
          <div class="grp-actions"><button class="btn go" data-act="acc-group-validate" data-idxs="${gr.indexes.join(',')}">Valider le groupe (${gr.indexes.length})</button>
          <button class="btn soft" data-act="acc-group-validate-rule" data-idxs="${gr.indexes.join(',')}">Valider + créer une règle</button>
          <button class="btn ghost" data-act="acc-group-correct" data-idxs="${gr.indexes.join(',')}">Corriger le compte du groupe</button></div></div>`).join('');
        return `<h4>Imputations à valider</h4>
        <p class="tiny muted">${g.validated}/${g.total} opération(s) validée(s) · ${g.remaining} restante(s) · ${g.pending.length} sans proposition (décision individuelle ci-dessous). Les lots ne touchent jamais une opération déjà validée.</p>
        <div class="progressbar"><i style="width:${pctVal}%"></i></div>
        <div class="filter-row">${[['all', 'Toutes'], ['élevé', 'Confiance élevée'], ['moyen', 'Moyenne'], ['faible', 'Faible / à confirmer']].map(([v, l]) => `<button class="chip ${f === v ? 'on' : ''}" data-act="acc-filter" data-f="${v}">${l}</button>`).join('')}</div>
        <div class="row" style="flex-wrap:wrap;gap:8px"><span class="tiny muted">Seuils — élevé ≥</span><input id="seuilHaut" type="number" value="${Settings.get('accSeuilHaut') || 85}" size="3" style="width:60px"><span class="tiny muted">% · moyen ≥</span><input id="seuilMoyen" type="number" value="${Settings.get('accSeuilMoyen') || 55}" size="3" style="width:60px"><span class="tiny muted">%</span><button class="btn xs soft" data-act="acc-thresholds">Enregistrer les seuils</button>
        <button class="btn xs ${Settings.get('accAutomation') === false ? 'ghost' : 'soft'}" data-act="acc-automation">Automatisation des règles apprises : ${Settings.get('accAutomation') === false ? 'désactivée' : 'activée'}</button></div>
        ${groupsHtml || '<p class="small muted">Aucun groupe pour ce filtre.</p>'}`; })()}
      ${(() => { const propsAll = Acc.bankProposals(d); const tri = Acc.bankTriage(d); const withAcct = propsAll.filter(x => x.counterAccount).length;
        const tFilter = App.accTriage || 'all';
        // V2.23 correctif : le filtre et les compteurs partagent la MÊME source (tri.cats),
        // donc une opération validée ne peut jamais réapparaître dans Fiables/Incertaines/Non reconnues.
        const TRIAGE_KEY = { fiables: 'fiables', incertaines: 'incertaines', 'non-reconnues': 'nonReconnues', validees: 'validees' };
        const visibleIdx = tFilter === 'all' ? new Set(propsAll.map(pr => pr.index)) : new Set(tri.cats[TRIAGE_KEY[tFilter]] || []);
        const props = propsAll.filter(pr => visibleIdx.has(pr.index));
        const tchip = (v, l, n) => `<button type="button" class="chip ${tFilter === v ? 'on' : ''}" data-act="acc-triage" data-f="${v}" aria-pressed="${tFilter === v}">${l} (${n})</button>`;
        return `<h4>Propositions comptables (journal ${escapeHtml(Precompta.rules().journalBanque || 'BQ')} · banque ${escapeHtml(Precompta.rules().banque)})</h4>
        <p class="tiny muted">Comptes proposés selon les règles du dossier et vos corrections apprises : ${withAcct}/${propsAll.length} opération(s) avec contrepartie. Inconnu = en attente, jamais inventé. Affectez ou corrigez un compte dans la colonne « Contrepartie » puis « Enregistrer les corrections » : vous choisirez ensuite explicitement de mémoriser ou non une règle.</p>
        <div class="filter-row">${tchip('all', 'Toutes', tri.counts.total)}${tchip('fiables', 'Fiables', tri.counts.fiables)}${tchip('incertaines', 'Incertaines', tri.counts.incertaines)}${tchip('non-reconnues', 'Non reconnues', tri.counts.nonReconnues)}${tchip('validees', 'Validées', tri.counts.validees)}</div>
        <p class="tiny muted">Fiable = contrepartie proposée automatiquement · Incertaine = simple proposition à accepter vous-même (jamais validée seule) · Non reconnue = affectation manuelle obligatoire · Validées = déjà validées par vous, exclues des trois autres catégories.</p>
        <div class="acc-lines">${props.map(pr => `<div class="row acc-line"><span class="tiny muted">${escapeHtml(pr.date)}</span><span class="grow">${escapeHtml(pr.label)}<br><span class="tiny muted">${pr.sens === 'sortie' ? 'Sortie' : pr.sens === 'entree' ? 'Entrée' : 'Sens inconnu'} ${pr.amount ?? ''} · nature : ${escapeHtml(pr.nature || 'inconnue')} · <b>${escapeHtml(pr.counterLabel)}</b> · confiance ${pr.confidence} % (niveau ${pr.confLevel}) · origine : ${pr.origin === 'utilisateur' ? 'votre correction' : pr.origin === 'apprentissage' ? 'apprentissage (vos corrections)' : pr.origin ? 'règle du dossier / plan comptable' : '—'} — ${escapeHtml(pr.explanation)}${pr.alternatives.length ? ' · Alternatives : ' + escapeHtml(pr.alternatives.join(' ; ')) : ''}${pr.issues.length ? ' · <b>' + escapeHtml(pr.issues.join(' · ')) + '</b>' : ''}${pr.validated ? '<br><span class="chip ok">validée par l\'utilisateur</span>' : ''}${!pr.validated && pr.counterAccount ? `<button class="btn xs go" data-act="acc-validate-tx" data-idx="${pr.index}">Valider</button> ` : ''}${pr.similarIndexes && pr.similarIndexes.length ? '<br>Opérations similaires dans ce relevé : ' + pr.similarIndexes.length + ' (' + escapeHtml(pr.similarLabels.slice(0, 3).join(' ; ')) + ')' : ''}</span>${pr.suggestion && pr.suggestion.account ? `<button class="btn xs soft" data-act="acc-accept-suggestion" data-idx="${pr.index}" data-account="${escapeHtml(pr.suggestion.account)}" title="${escapeHtml(pr.suggestion.reason)}">Accepter la suggestion ${escapeHtml(pr.suggestion.account)} (à confirmer)</button>` : ''}${pr.suggestion ? `<span class="tiny muted">${escapeHtml(pr.suggestion.reason)}${pr.suggestion.accounts && pr.suggestion.accounts.length ? ' Comptes en conflit : ' + escapeHtml(pr.suggestion.accounts.join(' / ')) + '.' : ''}</span>` : ''}${pr.counterAccount && pr.similarIndexes && pr.similarIndexes.length ? `<button class="btn xs soft" data-act="acc-apply-similar" data-idx="${pr.index}">Appliquer aux ${pr.similarIndexes.length} similaire(s) de ce relevé</button>` : ''}</span><input data-acc-tx="${pr.index}:account" value="${escapeHtml(pr.counterAccount || '')}" placeholder="Compte" size="8"><select data-acc-tx="${pr.index}:nature" title="Nature de l'opération : à confirmer avant apprentissage (salaire, avance, remboursement…)">${['', 'salaire', 'remboursement/avance', 'virement interne', 'encaissement client', 'paiement fournisseur', 'autre virement'].map(nv => `<option value="${nv}" ${((d.transactions[pr.index] || {}).nature || '') === nv ? 'selected' : ''}>${nv || 'Nature : auto (' + pr.nature + ')'}</option>`).join('')}</select></div>`).join('')}${props.length ? '' : '<p class="small muted">Aucune opération dans cette catégorie.</p>'}</div>
        ${(() => { const lr = Precompta.learnedRules(); if (!lr.length) return ''; return `<h4>Règles apprises de vos corrections (${lr.length})</h4><p class="tiny muted">Règles stockées uniquement sur ce poste et dans ce navigateur (jamais partagées entre appareils). Une règle ne s'applique qu'au même bénéficiaire (ordre des mots indifférent), au même sens ET à la même nature. « Corriger » remplace uniquement cette règle ; « Annuler » la supprime sans toucher aux autres.</p><div class="acc-lines">${lr.map(r => `<div class="row acc-line"><span class="grow tiny">Bénéficiaire : <b>${escapeHtml((r.tokens || []).join(' '))}</b> · sens : ${escapeHtml(r.direction || 'tout sens')} · nature : ${escapeHtml(r.nature || 'inconnue')}${r.disabled ? ' · <b>désactivée</b>' : ''}${r.conflictAccounts ? ' · <b>CONFLIT : ' + escapeHtml(r.conflictAccounts.join(' / ')) + '</b>' : ''}<br><span class="muted">${escapeHtml(r.label || '')}</span></span><input id="learnfix-${escapeHtml(r.key.replace(/[^a-z0-9]+/gi, '_'))}" value="${escapeHtml(r.account || '')}" size="8" placeholder="Compte"><button class="btn xs soft" data-act="acc-rule-correct" data-key="${escapeHtml(r.key)}">Corriger cette règle</button><button class="btn xs soft" data-act="acc-rule-disable" data-key="${escapeHtml(r.key)}" data-off="${r.disabled ? '1' : '0'}">${r.disabled ? 'Réactiver' : 'Désactiver'}</button><button class="btn xs ghost" data-act="acc-rule-forget" data-key="${escapeHtml(r.key)}">Annuler cette règle</button></div>`).join('')}</div>`; })()}
        <div class="btn-row"><button class="btn soft" data-act="acc-export" data-fmt="bankentries">Écritures bancaires (CSV)</button></div>`; })()}
      <p class="small muted">Totaux reconnus — débits : ${d.totals ? d.totals.debit : 'Non reconnu'} · crédits : ${d.totals ? d.totals.credit : 'Non reconnu'} (les opérations « à vérifier » ne sont pas totalisées).</p>` : ''}
      ${d.sensitive ? '<div class="banner warn"><span>🔒 Document sensible (paie) : traitement 100 % local, aucune télémétrie, aucun envoi externe. Vérifiez que brut, net imposable, net social et net à payer ne sont pas confondus.</span></div>' : ''}
      ${(d.statementRows && d.statementRows.length) ? `<h4>État financier reconnu (${d.statementRows.length} lignes)</h4>
      <div class="acc-lines">${d.statementRows.map((r, i) => `<div class="row acc-line"><input data-acc-fin="${i}:section" value="${escapeHtml(r.section)}" size="8"><input data-acc-fin="${i}:account" value="${escapeHtml(r.account || '')}" size="7" placeholder="Compte"><input data-acc-fin="${i}:label" value="${escapeHtml(r.label)}"><input data-acc-fin="${i}:amountN" value="${r.amountN ?? ''}" size="9" placeholder="N"><input data-acc-fin="${i}:amountN1" value="${r.amountN1 ?? ''}" size="9" placeholder="N-1">${r.isTotal ? '<span class="chip ok">total</span>' : ''}</div>`).join('')}</div>` : ''}
      ${(d.scheduleRows && d.scheduleRows.length) ? `<h4>Échéancier reconnu (${d.scheduleRows.length} échéances)</h4>
      <div class="acc-lines">${d.scheduleRows.map((r, i) => `<div class="row acc-line"><input data-acc-loan="${i}:date" value="${escapeHtml(r.date)}" size="9"><input data-acc-loan="${i}:total" value="${r.total}" placeholder="Échéance" size="7"><input data-acc-loan="${i}:capital" value="${r.capital}" placeholder="Capital" size="7"><input data-acc-loan="${i}:interest" value="${r.interest}" placeholder="Intérêts" size="7"><input data-acc-loan="${i}:insurance" value="${r.insurance ?? 0}" placeholder="Assur." size="6"><input data-acc-loan="${i}:remaining" value="${r.remaining}" placeholder="Restant dû" size="8"><span class="tiny muted">recalc. ${r.computedRemaining ?? '—'}</span></div>`).join('')}</div>
      <p class="tiny muted">La valeur « recalc. » est la vérification de l'application (montant du prêt − capitaux remboursés) : elle ne remplace jamais le capital restant reconnu.</p>` : ''}
      ${(d.assetRows && d.assetRows.length) ? `<h4>Immobilisations reconnues (${d.assetRows.length})</h4>
      <div class="acc-lines">${d.assetRows.map((r, i) => `<div class="row acc-line"><input data-acc-asset="${i}:label" value="${escapeHtml(r.label)}"><input data-acc-asset="${i}:originalValue" value="${r.originalValue ?? ''}" placeholder="Valeur origine" size="8"><input data-acc-asset="${i}:annualDepreciation" value="${r.annualDepreciation ?? ''}" placeholder="Dotation" size="7"><input data-acc-asset="${i}:accumulated" value="${r.accumulated ?? ''}" placeholder="Cumulés" size="7"><input data-acc-asset="${i}:netBookValue" value="${r.netBookValue ?? ''}" placeholder="VNC" size="7"></div>`).join('')}</div>` : ''}
      <h4>Traçabilité</h4>
      <p class="small muted">Document : ${escapeHtml(sel.name)} · Analysé le ${acc.at ? new Date(acc.at).toLocaleString('fr-FR') : 'Non reconnu'}${acc.savedAt ? ' · Corrections enregistrées le ' + new Date(acc.savedAt).toLocaleString('fr-FR') : ''} · Confiance OCR du document : ${sel.ocr && sel.ocr.confidence ? sel.ocr.confidence + ' %' : 'Non reconnu'} · ${plural(sel.pageCount || 0, 'page', 'pages')} — original, texte OCR et données structurées restent liés à ce document.</p>
      ${(d.expenseRows && d.expenseRows.length) ? `<h4>Justificatifs reconnus (${d.expenseRows.length})</h4>
      <div class="acc-lines">${d.expenseRows.map(r => `<div class="row acc-line"><span class="tiny muted">${escapeHtml(r.date || '')}</span><span class="grow">${escapeHtml(r.label)}</span><span class="chip sm">${escapeHtml(r.category)}</span><b>${r.amount}</b></div>`).join('')}</div>` : ''}
      <h4>Lignes d'articles</h4>
      ${(d.lines || []).length ? `<div class="acc-lines">${d.lines.map((l, i) => `<div class="row acc-line"><input data-acc-line="${i}:description" value="${escapeHtml(l.description)}"><input data-acc-line="${i}:qty" value="${l.qty}" size="4"><input data-acc-line="${i}:unitPrice" value="${l.unitPrice}" size="7"><input data-acc-line="${i}:amount" value="${l.amount}" size="8"></div>`).join('')}</div>` : '<p class="small muted">Aucune ligne reconnue — à compléter manuellement si le document en comporte.</p>'}
      <h4>TVA par taux</h4>
      ${(d.vat || []).length ? d.vat.map(v => `<div class="row"><span class="grow">TVA ${v.rate} %</span><b>${v.amount}</b></div>`).join('') : '<p class="small muted">Aucun taux de TVA reconnu.</p>'}
      <h4>Contrôles de cohérence</h4>
      ${(d.controls || []).length ? d.controls.map(c => { const st = c.status || (c.ok ? 'conforme' : 'ecart'); const lbl = { conforme: '✓ Conforme', ecart: '✗ Écart détecté', impossible: '— Vérification impossible', 'a-controler': '⚠ À contrôler' }[st] || '⚠ À contrôler'; return `<div class="banner ${st === 'conforme' ? 'ok' : st === 'ecart' ? 'err' : 'warn'}"><span><b>${lbl} · ${escapeHtml(c.label)}</b> — ${escapeHtml(c.detail)}</span></div>`; }).join('') : '<p class="small muted">Aucun contrôle possible : données indispensables non reconnues.</p>'}
      <p class="tiny muted">${escapeHtml(d.disclaimer || '')} Traitement 100 % local : aucun document comptable n'est envoyé à un service externe.</p>
      <h4>Validation comptable</h4>
      ${(() => { const j = Acc.journalEntries(d, sel); const issues = j ? Precompta.validateEntries(j, d) : ['Écritures impossibles : totaux insuffisants ou TVA non reconnue (jamais inventée)']; const v = acc.validation;
        return `<div class="banner ${v && v.status === 'validée' ? 'ok' : v && v.status === 'rejetée' ? 'err' : 'warn'}"><span>Statut : <b>${v ? escapeHtml(v.status) + ' le ' + new Date(v.at).toLocaleString('fr-FR') : 'proposée (non validée)'}</b> — aucune écriture n'est comptabilisée sans votre validation explicite ; un équilibre débit/crédit ne suffit pas.<br>${issues.length ? 'Points ouverts : ' + escapeHtml(issues.join(' · ')) : 'Contrôles d\'écriture : dates, journaux, comptes du plan, équilibre — aucun point ouvert.'}</span></div>
        <div class="btn-row"><button class="btn go" data-act="acc-validate">Valider cette proposition</button><button class="btn ghost" data-act="acc-reject">Rejeter</button></div>`; })()}
      <h4>Historique des corrections</h4>
      ${(acc.history && acc.history.length) ? acc.history.slice(-10).reverse().map(h => `<div class="row acc-line"><span class="tiny muted">${new Date(h.at).toLocaleString('fr-FR')}</span><span class="grow">${escapeHtml(h.field)} : « ${escapeHtml(String(h.old))} » → « ${escapeHtml(String(h.new))} »</span></div>`).join('') : '<p class="small muted">Aucune correction enregistrée pour ce document.</p>'}
      <div class="btn-row">
        <button class="btn go" data-act="acc-save">Enregistrer les corrections</button>
        <button class="btn soft" data-act="acc-export" data-fmt="csv">Export CSV</button>
        <button class="btn soft" data-act="acc-export" data-fmt="xlsx">Export XLSX</button>
        <button class="btn soft" data-act="acc-export" data-fmt="json">Export JSON</button>
        ${(d.fields && d.fields.totalHT && d.fields.totalTTC) ? '<button class="btn soft" data-act="acc-export" data-fmt="entries">Écritures (CSV)</button>' : ''}
      </div>
      <div class="btn-row"><button class="btn soft" data-act="acc-verify">Écran de vérification (original + données)</button><button class="btn ghost" data-act="acc-open-doc">Voir le document (original, OCR, pages)</button>
      <button class="btn ghost" data-act="acc-analyze">Relancer la reconnaissance</button></div>
    </div>`;
  } else if (sel) {
    detail = `<div class="card"><b>${escapeHtml(sel.name)}</b>
      <p class="small muted">${sel.text ? 'Texte OCR présent : la reconnaissance structurée peut être lancée.' : "Aucun texte OCR : lancez d'abord l'OCR depuis le document, puis revenez ici."}</p>
      <label class="small muted">Type de document<select id="accTypeSel"><option value="auto">Automatique (proposé par l'application)</option>${Acc.TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <div class="btn-row"><button class="btn go" data-act="acc-analyze">Lancer la reconnaissance</button>
      <button class="btn ghost" data-act="acc-open-doc">Ouvrir le document</button></div></div>`;
  }
  return `<div class="screen">
    <header class="appbar"><div><h1>Comptabilité</h1><p class="sub">Reconnaissance structurée, contrôle et export — 100 % local</p></div></header>
    <div class="banner info"><span>Choisissez un document, vérifiez chaque champ (confiance affichée), corrigez si besoin puis exportez. « Non reconnu » signifie que l'information n'a pas été trouvée : elle n'est jamais inventée.</span></div>
    <h3 class="sect">Centre de contrôle</h3>
    ${(() => { const analyzed = docs.filter(d => d.acc); const issues = [];
      for (const d of analyzed) { const data = d.acc.data || {}; const lowF = Object.entries(data.fields || {}).filter(([, f]) => f && f.value !== 'Non reconnu' && (f.confidence || 0) < 50).length; const nr = Object.values(data.fields || {}).filter(f => f && f.value === 'Non reconnu').length; const koCtl = (data.controls || []).filter(c => !c.ok).length; if (lowF + nr + koCtl) issues.push({ name: d.name, id: d.id, count: lowF + nr + koCtl }); }
      return `<div class="card"><div class="row"><b class="grow">${analyzed.length} document(s) analysé(s) sur ${docs.length}</b><button class="btn xs soft" data-act="acc-analyze-all">Analyser tous ceux avec OCR</button></div>
      ${issues.length ? `<p class="small muted">À vérifier en priorité :</p>` + issues.map(i => `<div class="row"><span class="grow">${escapeHtml(i.name)} — ${i.count} point(s) à vérifier</span><button class="btn xs soft" data-act="acc-select" data-id="${i.id}">Ouvrir</button></div>`).join('') : '<p class="small muted">Aucun point faible détecté sur les documents analysés (confiance, champs manquants, contrôles).</p>'}</div>`; })()}
    <h3 class="sect">Espace pré-comptabilité (dossier local)</h3>
    ${(() => { const chart = Precompta.chart(); const journals = Precompta.journals(); const R = Precompta.rules(); const tb = Precompta.buildTiers(docs);
      return `<details class="card"><summary><b>Plan comptable du dossier</b> <span class="tiny muted">(${chart.filter(a => a.active).length}/${chart.length} comptes actifs · base PCG, adaptable par dossier)</span></summary>
      <p class="tiny muted">Propositions actuelles : achats ${escapeHtml(R.achatCharge)}/${escapeHtml(R.achatTva)}/${escapeHtml(R.fournisseur)} · ventes ${escapeHtml(R.client)}/${escapeHtml(R.venteProduit)}/${escapeHtml(R.venteTva)} · journaux ${escapeHtml(R.journalAchat)}/${escapeHtml(R.journalVente)} · TVA admise : ${Precompta.vatRates().join(', ')} %. Rien n'est figé : modifiez les règles ou les comptes.</p>
      <div class="btn-row"><button class="btn xs soft" data-act="pc-rules">Modifier les règles de proposition</button><button class="btn xs soft" data-act="pc-add">Ajouter un compte</button><button class="btn xs ghost" data-act="pc-reset">Réinitialiser (défauts PCG)</button></div>
      <div class="acc-lines">${chart.map(a => `<div class="row acc-line"><b>${escapeHtml(a.num)}</b><span class="grow">${escapeHtml(a.label)} <span class="tiny muted">· ${escapeHtml(a.cat)}</span></span><button class="btn xs ${a.active ? 'soft' : 'ghost'}" data-act="pc-toggle" data-num="${escapeHtml(a.num)}">${a.active ? 'Actif' : 'Inactif'}</button></div>`).join('')}</div>
      <p class="tiny muted">Journaux : ${journals.map(j => escapeHtml(j.code) + ' ' + escapeHtml(j.label) + (j.active ? '' : ' (inactif)')).join(' · ')}</p></details>
      <details class="card"><summary><b>Tiers (fournisseurs / clients)</b> <span class="tiny muted">(${tb.tiers.length} · construit depuis vos documents, 100 % local)</span></summary>
      ${tb.tiers.length ? tb.tiers.map(x => `<div class="row acc-line"><span class="chip ${x.kind === 'client' ? 'ok' : 'warn'}">${x.kind}</span><span class="grow"><b>${escapeHtml(x.name)}</b><br><span class="tiny muted">Compte associé : ${escapeHtml(x.account)} · SIRET : ${x.siret ? escapeHtml(x.siret) : 'Non reconnu'} · ${x.docs.length} document(s) : ${escapeHtml(x.docs.join(', ') || 'ajout manuel')}</span></span></div>`).join('') : '<p class="small muted">Aucun tiers : analysez des factures pour alimenter la base. Aucun identifiant n\'est jamais inventé.</p>'}
      ${tb.duplicates.length ? '<div class="banner warn"><span><b>Doublons potentiels à arbitrer :</b> ' + tb.duplicates.map(d => escapeHtml(d[0]) + ' ↔ ' + escapeHtml(d[1]) + ' (' + escapeHtml(d[2]) + ')').join(' · ') + '</span></div>' : ''}
      </details>`; })()}
    <h3 class="sect">Documents</h3>
    ${docs.length ? docs.map(d => `<div class="card row"><div class="grow"><b>${escapeHtml(d.name)}</b><br><span class="tiny muted">${d.acc ? 'Type : ' + escapeHtml((Acc.TYPES.find(x => x[0] === d.acc.data.docType) || [])[1] || d.acc.data.docType) + (d.acc.edited ? ' · corrigé' : '') : (d.text ? 'OCR présent, non analysé' : 'Sans OCR')}</span></div>
      <button class="btn xs ${sel && sel.id === d.id ? 'go' : 'soft'}" data-act="acc-select" data-id="${d.id}">${sel && sel.id === d.id ? 'Sélectionné' : 'Choisir'}</button></div>`).join('') : '<p class="muted">Aucun document. Scannez ou importez d\'abord un document comptable.</p>'}
    <div id="accDetail">${detail}</div>
  </div>`;
}

/* -------------------------------------------------- rendu d'une vue (route) -- */
async function render() {
  const view = $('#view');
  document.body.classList.toggle('detail-open', App.route === 'detail');
  $$('.nav-item').forEach(b => b.classList.toggle('active',
    (App.route === 'docs' && b.dataset.nav === 'docs') ||
    (App.route === 'settings' && b.dataset.nav === 'settings') ||
    (App.route === 'tools' && b.dataset.nav === 'tools') ||
    (App.route === 'acc' && b.dataset.nav === 'acc') ||
    (['home', 'detail'].includes(App.route) && b.dataset.nav === 'home')));

  if (App.route === 'home') view.innerHTML = viewHome();
  else if (App.route === 'docs') view.innerHTML = viewDocs();
  else if (App.route === 'settings') { view.innerHTML = await viewSettings(); }
  else if (App.route === 'tools') view.innerHTML = viewTools();
  else if (App.route === 'acc') view.innerHTML = viewAcc();
  else if (App.route === 'detail') view.innerHTML = viewDocDetail();

  if (App.route === 'home' || App.route === 'docs') {
    const inp = $('#homeSearch') || $('#docsSearch');
    if (inp) {
      const target = inp.id;
      if (App._focusSearch) { setTimeout(() => inp.focus(), 60); App._focusSearch = false; }
      if (inp.value) inp.setSelectionRange(inp.value.length, inp.value.length);
    }
    if (App._focusSearch) { const i = $('#homeSearch') || $('#docsSearch'); if (i) setTimeout(() => i.focus(), 80); }
  }
  if (App.route === 'detail') {
    const bar = $('.appbar .row'); // rien
  }
  // aperçu HD + analyses IA déjà calculées
  if (App.route === 'detail' && App.detailTab === 'preview' && App.docPages.length) {
    showFullPreview();
    const box = $('#previewBox');
    if (box && App.docPages.length > 1) {
      let sx = 0, sy = 0, tracking = false;
      const end = async (x, y) => {
        if (!tracking) return;
        tracking = false;
        const dx = x - sx, dy = y - sy;
        if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
        if (dx < 0 && App.detailPage < App.docPages.length - 1) { App.detailPage++; await render(); }
        else if (dx > 0 && App.detailPage > 0) { App.detailPage--; await render(); }
      };
      box.addEventListener('touchstart', (e) => {
        const t = e.touches[0]; sx = t.clientX; sy = t.clientY; tracking = true;
      }, { passive: true });
      box.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0];
        if (t) end(t.clientX, t.clientY);
      });
      box.addEventListener('pointerdown', (e) => {
        if (tracking) return;
        sx = e.clientX; sy = e.clientY; tracking = true;
      });
      box.addEventListener('pointerup', (e) => end(e.clientX, e.clientY));
      box.addEventListener('pointercancel', () => { tracking = false; });
    }
  }
  if (App.route === 'detail' && App.detailTab === 'ai') rerenderAiPanels();
  // écouteur de saisie OCR
  const ed = $('#ocrEditor');
  if (ed) {
    let t = null;
    ed.addEventListener('input', () => {
      const hint = $('#saveHint');
      if (hint) hint.textContent = 'Modifications non enregistrées';
      clearTimeout(t);
      t = setTimeout(async () => {
        App.doc.text = ed.value;
        App.doc.modified = true;
        await Repo.update(App.doc);
        if (hint) hint.textContent = 'Enregistré automatiquement ✓';
      }, 900);
    });
  }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}
