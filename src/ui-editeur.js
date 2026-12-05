/* =============================================================================
 * ScanPro AI — interactions : navigation, capture caméra, éditeur de pages,
 * (le reste d'ancien ui.js est scindé en ui-documents, ui-precompta, ui-extraction, ui).
 * ========================================================================== */
'use strict';

/* ------------------------------------------------------------ navigation -- */
const NAV = { home: 'Accueil', docs: 'Documents', tools: 'Outils', settings: 'Paramètres' };

async function go(route, param = null, { push = true, focusSearch = false } = {}) {
  if (App.route === 'capture') closeCamera();
  App.route = route; App.param = param;
  App._focusSearch = focusSearch;
  if (route === 'detail') {
    App.doc = await Repo.doc(param);
    App.docPages = App.doc ? await Repo.pages(param) : [];
    App.detailPage = 0;
    App.detailTab = App.detailTab || 'preview';
  }
  $('#bottomNav').style.display = (route === 'capture' || App.route === 'editor') ? 'none' : 'flex';
  if (push) {
    try { history.pushState({ route, param }, '', '#' + route + (param ? '/' + param : '')); } catch (e) {}
  }
  await render();
}

window.addEventListener('popstate', (e) => {
  const st = e.state || { route: 'home' };
  if (App.route === 'capture' || $('#editorScreen')) { closeCamera(); $('#captureRoot').innerHTML = ''; App.draft = null; }
  go(st.route || 'home', st.param || null, { push: false });
});

/* ================================================================ CAMÉRA == */
function cameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

async function openCamera() {
  const root = $('#captureRoot');
  App.draft = App.draft || { name: 'Scan ' + new Date().toLocaleDateString('fr-FR'), pages: [], active: 0 };
  App.route = 'capture';
  $('#bottomNav').style.display = 'none';
  root.innerHTML = `
  <div class="capture" id="cameraScreen">
    <div class="cam-stage">
      <video id="camVideo" playsinline autoplay muted></video>
      <div class="cam-topbar">
        <button class="icon-btn" data-act="camera-close" aria-label="Fermer">${ICON('i-x')}</button>
        <span class="spacer"></span>
        <span class="pill" id="camPagesPill">${plural(App.draft.pages.length, 'page', 'pages')}</span>
        <button class="icon-btn" data-act="camera-torch" aria-label="Torche" id="torchBtn">${ICON('i-sun')}</button>
      </div>
      <div class="cam-overlay" id="camOverlay">
        <div class="cam-frame"><i></i><i></i><i></i><i></i></div>
      </div>
      <button class="burst-toggle" id="burstToggle" data-act="burst-toggle" aria-pressed="false">
        ${ICON('i-burst', 'ico sm')} <span>Rafale</span>
      </button>
      <div class="cam-hint" id="camHint">Placez le document dans le cadre — restez stable</div>
    </div>
    <div class="cam-bottom">
      <div id="camPages" class="cam-pages" style="display:none"></div>
      <div id="camError"></div>
      <div class="shutter-row">
        <button class="side-action" data-act="camera-import-gallery">
          <span class="sa-btn">${ICON('i-image', 'ico sm')}</span>Galerie
        </button>
        <button class="shutter" data-act="camera-shoot" aria-label="Prendre une photo"><i></i></button>
        <button class="side-action" data-act="camera-done">
          <span class="sa-btn">${ICON('i-check', 'ico sm')}</span>Terminer
        </button>
      </div>
    </div>
  </div>`;
  updateCamPages();
  await startStream();
}

async function startStream() {
  const video = $('#camVideo');
  const errBox = $('#camError');
  const overlay = $('#camOverlay');
  if (!cameraSupported()) {
    overlay.style.display = 'none';
    errBox.innerHTML = `<div class="cam-warn">${ICON('i-alert', 'ico sm')}
      <span>Ce navigateur ne permet pas l'accès direct à la caméra (API absente).
      Utilisez <b>Galerie</b> pour photographier via l'application Appareil photo, ou ouvrez l'app en HTTPS.</span></div>`;
    return;
  }
  if (!window.isSecureContext) {
    overlay.style.display = 'none';
    errBox.innerHTML = `<div class="cam-warn">${ICON('i-alert', 'ico sm')}
      <span><b>Contexte non sécurisé :</b> la caméra n'est autorisée qu'en <b>HTTPS</b> (ou localhost).
      Utilisez le bouton <b>Galerie</b> en attendant.</span></div>`;
    return;
  }
  try {
    const constraints = {
      audio: false,
      video: App.camera.facing === 'environment'
        ? { facingMode: { ideal: 'environment' }, width: { ideal: 2048 }, height: { ideal: 1536 } }
        : { facingMode: 'user', width: { ideal: 1280 } }
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    App.camera.stream = stream;
    video.srcObject = stream;
    await video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    $('#torchBtn').style.display = caps.torch ? 'grid' : 'none';
    errBox.innerHTML = '';
    overlay.style.display = 'grid';
  } catch (err) {
    overlay.style.display = 'none';
    const map = {
      NotAllowedError: "L'accès à la caméra a été refusé. Autorisez la caméra dans les réglages du navigateur (icône cadenas → Autorisations), puis réessayez.",
      PermissionDeniedError: "L'accès à la caméra a été refusé par le système.",
      NotFoundError: 'Aucune caméra détectée sur cet appareil.',
      NotReadableError: "La caméra est déjà utilisée par une autre application.",
      OverconstrainedError: 'La caméra ne prend pas en charge la résolution demandée.'
    };
    errBox.innerHTML = `<div class="cam-warn">${ICON('i-alert', 'ico sm')}
      <span>${escapeHtml(map[err.name] || ('Caméra indisponible : ' + err.message))}<br>
      Vous pouvez importer une photo avec <b>Galerie</b>.</span></div>`;
  }
}

function closeCamera() {
  if (Burst.active) toggleBurst();
  clearInterval(Burst.timer); Burst.timer = null; Burst.active = false;
  if (App.camera.stream) {
    App.camera.stream.getTracks().forEach(t => t.stop());
    App.camera.stream = null;
  }
  const v = $('#camVideo'); if (v) v.srcObject = null;
  App.route = App.route === 'capture' ? 'home' : App.route;
  $('#bottomNav').style.display = 'flex';
}

function updateCamPages() {
  const box = $('#camPages'); if (!box) return;
  const pages = App.draft ? App.draft.pages : [];
  box.style.display = pages.length ? 'flex' : 'none';
  box.innerHTML = pages.map((p, i) =>
    `<div class="cam-page"><b>${i + 1}</b><img src="${p.thumb || p.src}" alt=""></div>`).join('');
  const pill = $('#camPagesPill');
  if (pill) pill.textContent = pages.length ? plural(pages.length, 'page', 'pages') : 'Aucune page';
  const hint = $('#camHint');
  if (hint) hint.textContent = pages.length
    ? plural(pages.length, 'page capturée', 'pages capturées') + ' — continuez ou appuyez sur Terminer'
    : 'Placez le document dans le cadre — restez stable';
}

/* ---------------------------------------------------------- mode rafale -- */
const Burst = { active: false, count: 0, timer: null, lastShot: 0, saved: 'none' };

function toggleBurst() {
  const btn = $('#burstToggle');
  if (!App.camera.stream) { toast('La caméra doit être active pour la rafale', 'err'); return; }
  Burst.active = !Burst.active;
  if (btn) {
    btn.classList.toggle('on', Burst.active);
    btn.setAttribute('aria-pressed', String(Burst.active));
    btn.querySelector('span').textContent = Burst.active ? 'Arrêter' : 'Rafale';
  }
  const hint = $('#camHint');
  if (Burst.active) {
    toast('Rafale : une photo toutes les 1,2 s — appuyez sur Arrêter', 'ok', 3000);
    const before = Settings.get('defaultFilter');
    Burst.saved = before;
    Settings.set('defaultFilter', before || 'doc');   // la rafale privilégie un rendu net
    Burst.count = 0;
    let busy = false;
    Burst.timer = setInterval(async () => {
      if (!Burst.active) return;
      if (busy) return;
      if (!App.camera.stream) { toggleBurst(); return; }
      busy = true;
      try {
        await capturePhoto({ quiet: true });
        Burst.count++;
        if (hint) hint.textContent = `Rafale en cours — ${plural(Burst.count, 'page capturée', 'pages capturées')}`;
        if (Burst.count >= 20) { toggestionBurstLimit(); }
      } finally { busy = false; }
    }, 1200);
  } else {
    clearInterval(Burst.timer); Burst.timer = null;
    Settings.set('defaultFilter', Burst.saved || 'doc');
    if (hint) hint.textContent = 'Placez le document dans le cadre — restez stable';
    if (Burst.count) toast(plural(Burst.count, 'page capturée en rafale', 'pages capturées en rafale'), 'ok');
    Burst.count = 0;
  }
}
function toggestionBurstLimit() {
  Burst.active = true;
  toggleBurst();
  toast('Limite de 20 pages atteinte — rafale arrêtée', 'err', 3000);
}

async function capturePhoto(opts = {}) {
  const video = $('#camVideo');
  if (!video || !video.videoWidth) {
    toast('La caméra n\'est pas encore prête', 'err');
    return;
  }
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  const dataUrl = c.toDataURL('image/jpeg', 0.92);
  const page = await addPageFromDataUrl(dataUrl, { detect: opts.detect !== false });
  if (page && page.detected && !opts.quiet) toast('Document détecté et redressé', 'ok', 1600);
  if (opts.quiet) return page;
  // flash visuel
  const app = $('#cameraScreen');
  if (app) {
    const fl = document.createElement('div');
    fl.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:70;opacity:.85;transition:opacity .35s';
    document.body.appendChild(fl);
    requestAnimationFrame(() => { fl.style.opacity = '0'; setTimeout(() => fl.remove(), 400); });
  }
  if (navigator.vibrate) navigator.vibrate(18);
}

async function addPageFromDataUrl(src, { detect = true, source = 'camera' } = {}) {
  const norm = await normalizeSource(src);
  const page = {
    id: uid('pg'), src: norm, crop: { x: 0, y: 0, w: 1, h: 1 }, rotate: 0,
    quad: null, deskew: 0, detected: false,
    filter: Settings.get('defaultFilter') || 'none', thumb: null, adj: { b: 1, c: 1 }
  };

  // V2 : détection automatique des contours du document
  if (detect && Settings.get('autoDetect') !== false) {
    try {
      const canvas = await ImageOps.render(page, { maxPx: 1200, skipQuad: true });
      const det = Vision.detectQuad(canvas);
      if (det && Vision.acceptQuad(det, source)) {
        page.quad = det.quad;
        page.detected = true;
        // redressement seulement si le gain d'alignement est net (évite de pivoter un document déjà droit)
        try {
          const warped = Vision.warp(canvas, det.quad, { maxPx: 900 });
          const est = Vision.deskewAngleDetailed(warped);
          page.deskew = (Math.abs(est.angle) >= 1 && est.improvement >= 0.15) ? est.angle : 0;
        } catch (e) { page.deskew = 0; }
      }
    } catch (e) { console.warn('[ScanPro] détection', e); }
  }
  page.thumb = await ImageOps.thumb(await ImageOps.render(page, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
  App.draft.pages.push(page);
  App.draft.active = App.draft.pages.length - 1;
  updateCamPages();
  return page;
}
async function normalizeSource(src) {
  const img = await ImageOps.load(src);
  const maxPx = 2400;
  const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
  if (scale === 1 && src.length < 2.5e6) return src;
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}

async function importImagesToDraft(files) {
  if (!files || !files.length) return 0;
  let added = 0;
  for (const f of files) {
    try {
      const { dataUrl } = await ImageOps.fileToDataUrl(f, 2400, 0.9);
      await addPageFromDataUrl(dataUrl, { source: 'import' });
      added++;
    } catch (e) {
      toast(e.message || 'Import impossible', 'err');
    }
  }
  return added;
}

/* =============================================================== ÉDITEUR == */
function renderEditor() {
  const d = App.draft;
  if (!d) return;
  const p = d.pages[d.active] || null;
  const root = $('#captureRoot');
  $('#bottomNav').style.display = 'none';
  root.innerHTML = `
  <div id="editorScreen" style="position:fixed;inset:0;z-index:60;background:var(--bg);display:flex;
       flex-direction:column;max-width:600px;margin:0 auto;overflow:hidden">
    <header class="appbar plain" style="border-radius:0;padding-bottom:14px">
      <div class="appbar-row">
        <button class="icon-btn" data-act="editor-exit" aria-label="Fermer">${ICON('i-x')}</button>
        <div class="grow" style="min-width:0">
          <input id="draftName" value="${escapeHtml(d.name)}" aria-label="Nom du document"
            style="width:100%;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);
            color:#fff;border-radius:11px;min-height:38px;padding:0 11px;font-size:14px;font-weight:650">
          <div class="tiny" style="color:#A9BFDF;margin-top:5px">${plural(d.pages.length, 'page', 'pages')} · traitement local</div>
        </div>
        <button class="icon-btn" data-act="editor-save" aria-label="Enregistrer">${ICON('i-check')}</button>
      </div>
    </header>

    <div class="editor-wrap">
      <div class="editor-stage" id="editorStage">
        ${p ? `<div class="detect-badge ${p.quad ? 'on' : ''}">${p.quad ? '✓ Perspective corrigée' : 'Contours non détectés'}</div>` : ''}
        ${p ? `<div id="cropHost" style="position:relative;display:inline-block;line-height:0">
            <canvas id="editorCanvas"></canvas>
            <div id="cropLayer"><div id="cropRect">
              <i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i>
            </div></div>
          </div>`
        : `<div class="stage-empty">Aucune page pour le moment.<br>Ajoutez une photo pour commencer.</div>`}
      </div>
      <div class="crop-toolbar" id="cropToolbar" style="display:none">
        <button class="btn" data-act="crop-cancel">Annuler</button>
        <button class="btn" data-act="crop-full">Toute l'image</button>
        <button class="btn go" data-act="crop-apply">Valider le recadrage</button>
      </div>
    </div>

    <div style="flex:1;overflow:auto;background:var(--bg);padding-bottom:8px;display:flex;flex-direction:column">
      <div class="filters" id="filterRow">
        ${[['doc', 'Document', '#fff'], ['color', 'Couleur', '#F87171'], ['gray', 'Gris', '#9CA3AF'],
           ['bw', 'Noir & blanc', '#111827'], ['shadow', 'Anti-ombre', '#E5E7EB'],
           ['vivid', 'Vif', '#34D399'], ['none', 'Original', '#BFD3F6']]
          .map(([k, l, c]) => `<button class="chip sm ${(p && p.filter) === k ? 'on' : ''}"
            data-act="editor-filter" data-f="${k}"><span class="dot" style="background:${c}"></span>${l}</button>`).join('')}
      </div>
      <div class="tool-row">
        <button class="tool" data-act="editor-crop">${ICON('i-crop')}Recadrer</button>
        <button class="tool" data-act="editor-corners">${ICON('i-corners')}4 coins</button>
        <button class="tool" data-act="editor-rotate">${ICON('i-rotate')}Pivoter</button>
        <button class="tool" data-act="editor-deskew">${ICON('i-straighten')}Redresser</button>
        <button class="tool" data-act="editor-adjust">${ICON('i-sun')}Luminosité</button>
        <button class="tool" data-act="editor-ocr-zone">${ICON('i-zone')}Zone OCR</button>
        <button class="tool" data-act="editor-clean">${ICON('i-sparkles')}Nettoyage</button>
        <button class="tool" data-act="editor-modes">${ICON('i-folder')}Modes</button>
        <button class="tool" data-act="editor-find-dup">${ICON('i-copy')}Doublons</button>
        <button class="tool" data-act="editor-duplicate">${ICON('i-copy')}Dupliquer</button>
        <button class="tool" data-act="editor-delete-page">${ICON('i-trash')}Supprimer</button>
      </div>
      <div class="section-head" style="margin:12px 18px 0">
        <h2 style="font-size:13px">Pages</h2>
        <span class="tiny muted">Glissez pour défiler</span>
      </div>
      <div class="pages-strip" id="pagesStrip">
        ${d.pages.map((pg, i) => `
          <div class="page-thumb ${i === d.active ? 'on' : ''}" data-act="editor-select-page" data-i="${i}">
            <div class="pt-img"><img src="${pg.thumb || pg.src}" alt="Page ${i + 1}">
              ${d.pages.length > 1 ? `<button class="del" data-act="editor-remove-page" data-i="${i}"
                aria-label="Supprimer la page ${i + 1}">${ICON('i-x')}</button>` : ''}
            </div>
            <span>Page ${i + 1}</span>
          </div>`).join('')}
        <button class="add-page" data-act="editor-add-page" aria-label="Ajouter une page">${ICON('i-plus')}</button>
      </div>
      <div class="sticky-actions">
        <button class="btn ghost" data-act="editor-ocr">${ICON('i-text', 'ico sm')} Texte (OCR)</button>
        <button class="btn primary" data-act="editor-pdf">${ICON('i-pdf', 'ico sm')} Générer le PDF</button>
      </div>
    </div>
  </div>`;
  drawEditorCanvas();
  initPageReorder();
}

let editorRenderToken = 0;
async function drawEditorCanvas() {
  const d = App.draft;
  const canvas = $('#editorCanvas');
  if (!d || !canvas) return;
  const p = d.pages[d.active];
  if (!p) return;
  const token = ++editorRenderToken;
  const tmp = d.cropMode
    ? Object.assign({}, p, { crop: { x: 0, y: 0, w: 1, h: 1 } })
    : p;
  const c = await ImageOps.render(tmp, { maxPx: 1400, quality: 0.9 });
  if (token !== editorRenderToken) return;
  canvas.width = c.width; canvas.height = c.height;
  canvas.getContext('2d').drawImage(c, 0, 0);
  canvas.style.maxHeight = '38dvh';
  if (d.cropMode) mountCropUI();
}

/* ------------------------------------------------------------ recadrage -- */
function mountCropUI() {
  const d = App.draft;
  const layer = $('#cropLayer'), rectEl = $('#cropRect'), host = $('#cropHost');
  if (!layer || !rectEl || !host) return;
  layer.classList.add('on');
  layer.style.cssText = 'position:absolute;inset:0;touch-action:none;overflow:hidden';
  const r = d.cropRect || Object.assign({}, d.pages[d.active].crop);
  const paint = () => {
    rectEl.style.cssText = `position:absolute;left:${r.x * 100}%;top:${r.y * 100}%;
      width:${r.w * 100}%;height:${r.h * 100}%;border:2px solid #7FB2FF;
      box-shadow:0 0 0 9999px rgba(2,6,16,.55);box-sizing:border-box;cursor:move`;
    $$('#cropRect i').forEach(h => {
      const pos = h.dataset.h;
      h.style.cssText = `position:absolute;width:22px;height:22px;background:#fff;border:2px solid #2563EB;
        border-radius:6px;${pos.includes('n') ? 'top:-11px' : 'bottom:-11px'};
        ${pos.includes('w') ? 'left:-11px' : 'right:-11px'};cursor:${pos === 'nw' || pos === 'se' ? 'nwse-resize' : 'nesw-resize'}`;
    });
  };
  paint();
  const box = layer.getBoundingClientRect();
  let mode = null, start = null, base = null;
  const px = (v) => v / ((host.querySelector('canvas') || {}).clientWidth || box.width);
  const py = (v) => v / ((host.querySelector('canvas') || {}).clientHeight || box.height);

  layer.onpointerdown = (e) => {
    const cw = host.querySelector('canvas').clientWidth || box.width;
    const ch = host.querySelector('canvas').clientHeight || box.height;
    const rect = host.querySelector('canvas').getBoundingClientRect();
    mode = e.target.dataset.h || (e.target === rectEl ? 'move' : null);
    if (!mode) return;
    e.preventDefault();
    layer.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, cw, ch, rect };
    base = Object.assign({}, r);
  };
  layer.onpointermove = (e) => {
    if (!mode) return;
    const dx = (e.clientX - start.x) / start.cw;
    const dy = (e.clientY - start.y) / start.ch;
    const min = 0.06;
    if (mode === 'move') {
      r.x = clamp(base.x + dx, 0, 1 - r.w);
      r.y = clamp(base.y + dy, 0, 1 - r.h);
    } else {
      let x1 = base.x, y1 = base.y, x2 = base.x + base.w, y2 = base.y + base.h;
      if (mode.includes('w')) x1 = clamp(base.x + dx, 0, x2 - min);
      if (mode.includes('e')) x2 = clamp(base.x + base.w + dx, x1 + min, 1);
      if (mode.includes('n')) y1 = clamp(base.y + dy, 0, y2 - min);
      if (mode.includes('s')) y2 = clamp(base.y + base.h + dy, y1 + min, 1);
      r.x = x1; r.y = y1; r.w = x2 - x1; r.h = y2 - y1;
    }
    paint();
  };
  layer.onpointerup = () => { mode = null; };
  d.cropRect = r;
  $('#cropToolbar').style.display = 'flex';
  const cancel = () => { d.cropMode = false; delete d.cropRect; $('#cropToolbar').style.display = 'none';
    $('#cropLayer').classList.remove('on'); drawEditorCanvas(); };
  Actions['crop-cancel'] = cancel;
  Actions['crop-full'] = () => { d.cropRect = { x: 0, y: 0, w: 1, h: 1 }; paint(); };
  Actions['crop-apply'] = async () => {
    const pg = d.pages[d.active];
    pg.crop = Object.assign({}, d.cropRect);
    pg.thumb = await ImageOps.thumb(await ImageOps.render(pg, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
    d.cropMode = false; d.cropRect = null;
    $('#cropToolbar').style.display = 'none';
    renderEditor();
  };
}

/* --------------------------------------- réorganisation des pages (V2.1) -- */
function initPageReorder() {
  const strip = $('#pagesStrip');
  if (!strip) return;
  let dragEl = null, dragIndex = -1, startX = 0, startY = 0, longPress = null, active = false;

  const thumbs = () => Array.from(strip.querySelectorAll('.page-thumb'));

  strip.addEventListener('pointerdown', (e) => {
    const th = e.target.closest('.page-thumb, .add-page');
    if (!th) return;
    if (e.target.closest('.del')) return;              // bouton supprimer
    startX = e.clientX; startY = e.clientY;
    if (!th.classList.contains('page-thumb')) return;  // pas de drag sur « + »
    longPress = setTimeout(() => {
      dragEl = th;
      dragIndex = +th.dataset.i;
      active = true;
      th.classList.add('dragging');
      if (navigator.vibrate) navigator.vibrate(12);
      strip.classList.add('reordering');
    }, 260);
  });

  strip.addEventListener('pointermove', (e) => {
    if (!dragEl && longPress) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        clearTimeout(longPress); longPress = null;      // simple défilement horizontal
      }
      return;
    }
    if (!dragEl) return;
    e.preventDefault();
    moveGhost(e.clientX);
  });

  /* Sur mobile, un appui long suivi d'un déplacement déclenche un pointercancel
     (le navigateur veut faire défiler). On suit donc aussi les événements touch,
     avec preventDefault pour conserver la main. */
  let touchDrag = false, touchIndex = -1;
  strip.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const th = e.target.closest('.page-thumb');
    if (!th || e.target.closest('.del')) return;
    touchIndex = +th.dataset.i;
  }, { passive: true });
  strip.addEventListener('touchmove', (e) => {
    if (!dragEl) return;
    if (e.cancelable) e.preventDefault();
    const t = e.touches[0];
    if (t && dragEl) moveGhost(t.clientX);
    touchDrag = true;
  }, { passive: false });
  strip.addEventListener('touchend', () => { if (dragEl) finish(); });

  const moveGhost = (clientX) => {
    const others = thumbs().filter(el => el !== dragEl);
    if (!others.length) return;
    const boxes = others.map(el => ({ el, r: el.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
    let target = null;
    for (const b of boxes) if (clientX < b.r.left + b.r.width / 2) { target = b.el; break; }
    if (target) { if (dragEl.nextElementSibling !== target) strip.insertBefore(dragEl, target); }
    else {
      const last = boxes[boxes.length - 1].el;
      if (dragEl !== last.nextElementSibling && dragEl !== last) strip.insertBefore(dragEl, last.nextSibling);
    }
    const sr = strip.getBoundingClientRect();
    if (clientX > sr.right - 40) strip.scrollLeft += 12;
    else if (clientX < sr.left + 40) strip.scrollLeft -= 12;
  };

  const finish = () => {
    clearTimeout(longPress); longPress = null;
    if (!dragEl) { strip.classList.remove('reordering'); return; }
    dragEl.classList.remove('dragging');
    dragEl = null; active = false;
    strip.classList.remove('reordering');
    const order = thumbs().map(el => +el.dataset.i);
    const d = App.draft;
    if (!d) return;
    const reordered = order.map(i => d.pages[i]).filter(Boolean);
    const changed = order.some((v, i) => v !== i);
    d.pages = reordered;
    d.active = 0;
    if (changed) {
      toast('Ordre des pages mis à jour', 'ok', 1600);
      renderEditor();
    }
  };
  strip.addEventListener('pointerup', finish);
  // le navigateur peut annuler le pointeur (défilement) : on termine proprement,
  // la position du doigt restant suivie par les événements touch ci-dessous.
  strip.addEventListener('pointercancel', () => { if (dragEl) finish(); });
}

/* ------------------------------------------------ ajustement des 4 coins -- */
async function editorCorners() {
  const d = App.draft;
  const page = d.pages[d.active];
  if (!page) return;
  const canvas = await ImageOps.render(page, { maxPx: 1100, skipQuad: true });
  const stage = $('#editorStage');
  if (!stage) return;
  d.cropMode = false;
  $('#cropLayer')?.classList.remove('on');
  $('#cropToolbar').style.display = 'none';

  // quadrilatère de départ : détecté, sinon bords de l'image
  let q = page.quad ? JSON.parse(JSON.stringify(page.quad))
    : { tl: { x: 0.03, y: 0.03 }, tr: { x: 0.97, y: 0.03 }, br: { x: 0.97, y: 0.97 }, bl: { x: 0.03, y: 0.97 } };

  const host = document.createElement('div');
  host.id = 'cornerHost';
  host.style.cssText = 'position:relative;display:inline-block;line-height:0;max-width:100%';
  const frame = document.createElement('div');
  frame.style.cssText = 'position:relative;line-height:0;width:min(620px,100%);margin:0 auto';
  const cv = document.createElement('canvas');
  cv.width = canvas.width; cv.height = canvas.height;
  cv.style.cssText = 'width:100%;height:auto;max-height:none;border-radius:8px;display:block';
  cv.getContext('2d').drawImage(canvas, 0, 0);
  frame.appendChild(cv);
  host.style.display = 'block';
  host.style.width = '100%';
  host.appendChild(frame);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  poly.setAttribute('fill', 'rgba(37,99,235,.18)');
  poly.setAttribute('stroke', '#3B82F6');
  poly.setAttribute('stroke-width', '0.7');
  svg.appendChild(poly);
  frame.appendChild(svg);

  const order = ['tl', 'tr', 'br', 'bl'];
  const handles = {};
  const paint = () => {
    poly.setAttribute('points', order.map(n => `${q[n].x * 100},${q[n].y * 100}`).join(' '));
    order.forEach(n => {
      handles[n].style.left = (q[n].x * 100) + '%';
      handles[n].style.top = (q[n].y * 100) + '%';
    });
  };
  order.forEach(n => {
    const h = document.createElement('div');
    h.className = 'corner-handle';
    h.style.transform = 'translate(-50%,-50%)';
    h.style.left = (q[n].x * 100) + '%';
    h.style.top = (q[n].y * 100) + '%';
    h.dataset.corner = n;
    h.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      h.setPointerCapture(ev.pointerId);
      h.classList.add('active');
      const rect = cv.getBoundingClientRect();
      const move = (e2) => {
        q[n] = {
          x: clamp((e2.clientX - rect.left) / rect.width, 0, 1),
          y: clamp((e2.clientY - rect.top) / rect.height, 0, 1)
        };
        paint();
      };
      const up = () => {
        h.classList.remove('active');
        h.removeEventListener('pointermove', move);
        h.removeEventListener('pointerup', up);
        h.removeEventListener('pointercancel', up);
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
      h.addEventListener('pointercancel', up);
    });
    handles[n] = h;
    frame.appendChild(h);
  });
  paint();

  const bar = document.createElement('div');
  bar.className = 'crop-toolbar';
  bar.style.display = 'flex';
  bar.innerHTML = `
    <button class="btn" data-c="reset">Réinitialiser</button>
    <button class="btn" data-c="auto">Détecter</button>
    <button class="btn go" data-c="apply">Valider la perspective</button>`;
  host.appendChild(bar);

  stage.innerHTML = '';
  stage.appendChild(host);

  bar.querySelector('[data-c="reset"]').onclick = () => {
    q = { tl: { x: 0, y: 0 }, tr: { x: 1, y: 0 }, br: { x: 1, y: 1 }, bl: { x: 0, y: 1 } };
    paint();
  };
  bar.querySelector('[data-c="auto"]').onclick = async () => {
    const det = Vision.detectQuad(canvas);
    if (det && Vision._quadValid(det.quad)) { q = det.quad; paint(); toast('Contours détectés', 'ok'); }
    else toast('Aucun contour détecté sur cette image', 'err');
  };
  bar.querySelector('[data-c="apply"]').onclick = async () => {
    const ordered = Vision._orderQuad({ tl: q.tl, tr: q.tr, br: q.br, bl: q.bl });
    if (Vision.quadArea(ordered) < 0.05) { toast('Zone trop petite — ajustez les coins', 'err'); return; }
    page.quad = ordered;
    page.detected = true;
    page.crop = { x: 0, y: 0, w: 1, h: 1 };
    try {
      const warped = Vision.warp(canvas, ordered, { maxPx: 900 });
      const est = Vision.deskewAngleDetailed(warped);
      page.deskew = (Math.abs(est.angle) >= 1 && est.improvement >= 0.15) ? est.angle : 0;
    } catch (e) {}
    page.thumb = await ImageOps.thumb(await ImageOps.render(page, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
    toast('Perspective appliquée', 'ok');
    renderEditor();
  };
}

/* ------------------------------------------------------------ OCR de zone -- */
/**
 * Ouvre un sélecteur rectangulaire sur une image et lance l'OCR de la zone.
 * @param {{src:string,label?:string}} source image à analyser
 */
async function ocrZone(source) {
  if (!source || !source.src) return;
  const img = await ImageOps.load(source.src);
  const scale = Math.min(1, 620 / Math.max(img.naturalWidth, img.naturalHeight));
  const dispW = Math.round(img.naturalWidth * scale);
  const dispH = Math.round(img.naturalHeight * scale);

  const sheet = openSheet({
    title: 'OCR d\'une zone',
    sub: 'Dessinez un rectangle autour du texte à reconnaître.',
    body: `<div id="zoneWrap" style="position:relative;display:inline-block;max-width:100%;margin:2px auto 6px;
            border-radius:10px;overflow:hidden;background:#0B1B34;touch-action:none">
        <img id="zoneImg" src="${source.src}" style="width:${dispW}px;max-width:100%;display:block;user-select:none;-webkit-user-drag:none">
        <div id="zoneRect" style="position:absolute;border:2px solid #3B82F6;background:rgba(37,99,235,.15);
          box-shadow:0 0 0 9999px rgba(2,6,16,.45);display:none;pointer-events:none"></div>
      </div>
      <p class="tiny muted text-center" style="margin:0">Astuce : appuyez et glissez pour tracer la zone.</p>`,
    actions: [{ label: 'Annuler', cls: 'ghost' },
              { label: 'Lire la zone', cls: 'primary', act: 'zone-go' }]
  });

  const wrap = $('#zoneWrap', sheet);
  const rectEl = $('#zoneRect', sheet);
  let start = null, zone = null;   // zone en coordonnées pixels de l'image affichée

  const setRect = (z) => {
    zone = z;
    rectEl.style.display = 'block';
    rectEl.style.left = z.x + 'px'; rectEl.style.top = z.y + 'px';
    rectEl.style.width = z.w + 'px'; rectEl.style.height = z.h + 'px';
  };
  wrap.addEventListener('pointerdown', (e) => {
    const b = wrap.getBoundingClientRect();
    start = { x: clamp(e.clientX - b.left, 0, b.width), y: clamp(e.clientY - b.top, 0, b.height) };
    wrap.setPointerCapture(e.pointerId);
    setRect({ x: start.x, y: start.y, w: 0, h: 0 });
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!start) return;
    const b = wrap.getBoundingClientRect();
    const cx = clamp(e.clientX - b.left, 0, b.width), cy = clamp(e.clientY - b.top, 0, b.height);
    setRect({ x: Math.min(start.x, cx), y: Math.min(start.y, cy), w: Math.abs(cx - start.x), h: Math.abs(cy - start.y) });
  });
  wrap.addEventListener('pointerup', () => { start = null; });
  wrap.addEventListener('pointercancel', () => { start = null; });

  const goBtn = $('[data-act="zone-go"]', sheet);
  goBtn.addEventListener('click', async () => {
    if (!zone || zone.w < 12 || zone.h < 8) { toast('Tracez une zone plus grande', 'err'); return; }
    // conversion vers les coordonnées de l'image source
    const b = wrap.getBoundingClientRect();
    const ratio = img.naturalWidth / b.width;
    const crop = {
      x: (zone.x / b.width), y: (zone.y / b.height),
      w: (zone.w / b.width), h: (zone.h / b.height)
    };
    closeSheet();
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(8, Math.round(img.naturalWidth * crop.w));
    canvas.height = Math.max(8, Math.round(img.naturalHeight * crop.h));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img,
      crop.x * img.naturalWidth, crop.y * img.naturalHeight,
      crop.w * img.naturalWidth, crop.h * img.naturalHeight,
      0, 0, canvas.width, canvas.height);
    const zoom = Math.min(3, Math.max(1, 1600 / Math.max(canvas.width, canvas.height)));
    let finalCanvas = canvas;
    if (zoom > 1) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = Math.round(canvas.width * zoom);
      finalCanvas.height = Math.round(canvas.height * zoom);
      const c2 = finalCanvas.getContext('2d');
      c2.imageSmoothingQuality = 'high';
      c2.drawImage(canvas, 0, 0, finalCanvas.width, finalCanvas.height);
    }
    let results;
    try { results = await runOcr([finalCanvas.toDataURL('image/jpeg', 0.96)]); }
    catch (e) { return; }
    if (!results) return;
    const txt = (results[0] && results[0].text) || '';
    const conf = (results[0] && results[0].confidence) || 0;
    showZoneResult(txt, conf, finalCanvas.toDataURL('image/jpeg', 0.8));
  });
}

function showZoneResult(txt, conf, thumbUrl) {
  const s = openSheet({
    title: txt ? 'Texte de la zone' : 'Aucun texte détecté',
    sub: txt ? `Confiance ${conf} % · ${txt.trim().split(/\s+/).filter(Boolean).length} mot(s)` : 'Essayez une zone plus large ou un meilleur contraste.',
    body: `${thumbUrl ? `<img src="${thumbUrl}" style="max-width:100%;border-radius:10px;border:1px solid var(--line);margin-bottom:10px">` : ''}
      <textarea class="textarea" id="zoneText" style="min-height:140px">${escapeHtml(txt)}</textarea>`,
    actions: [{ label: 'Fermer', cls: 'ghost' },
              { label: 'Copier', cls: 'soft', act: 'zone-copy' },
              { label: 'Ajouter au texte du document', cls: 'primary', act: 'zone-append' }]
  });
  const ta = $('#zoneText', s);
  $('[data-act="zone-copy"]', s).addEventListener('click', () => copyText(ta.value));
  $('[data-act="zone-append"]', s).addEventListener('click', async () => {
    const add = ta.value.trim();
    closeSheet();
    if (!add) return;
    if (App.doc) {
      App.doc.text = (App.doc.text ? App.doc.text.replace(/\s*$/, '') + '\n\n' : '') + add;
      App.doc.modified = true;
      if (!App.doc.ocr || App.doc.ocr.status !== 'done') {
        App.doc.ocr = { status: 'done', at: Date.now(), confidence: conf };
      }
      await Repo.update(App.doc);
      App.detailTab = 'text';
      await render();
      toast('Ajouté au texte du document', 'ok');
    } else if (App.draft) {
      App.draft.zoneText = (App.draft.zoneText ? App.draft.zoneText + '\n\n' : '') + add;
      toast('Texte conservé pour ce scan', 'ok');
    }
  });
}

/* --------------------------------------------------- redressement (deskew) -- */
async function editorDeskew() {
  const page = App.draft.pages[App.draft.active];
  if (!page) return;
  busyBar(true);
  try {
    const canvas = await ImageOps.render(page, { maxPx: 1200 });
    const angle = Vision.deskewAngle(canvas);
    busyBar(false);
    // même sans inclinaison détectée, l'utilisateur peut ajuster finement à la main
    const span = Math.max(3, Math.abs(angle) + 1);
    const s = openSheet({
      title: 'Redressement',
      sub: angle ? `Inclinaison détectée : ${angle > 0 ? '+' : ''}${angle}°` : 'Aucune inclinaison notable détectée — ajustez si besoin.',
      body: `<div class="field"><label>Correction appliquée : <b id="dkVal">${(-angle).toFixed(1)}°</b></label>
        <input id="dkRange" type="range" min="${(-span).toFixed(1)}" max="${span.toFixed(1)}"
          step="0.1" value="${(-angle).toFixed(1)}" style="min-height:32px"></div>
        <p class="tiny muted">Déplacez le curseur pour affiner, puis validez.</p>`,
      actions: [{ label: 'Annuler', cls: 'ghost' }, { label: 'Appliquer', cls: 'primary', act: 'dk-ok', close: true }]
    });
    const range = $('#dkRange', s);
    page.deskew = -angle;
    $('#dkVal', s).textContent = (-angle).toFixed(1) + '°';
    range.addEventListener('input', () => {
      page.deskew = -parseFloat(range.value);
      $('#dkVal', s).textContent = (-parseFloat(range.value)).toFixed(1) + '°';
      drawEditorCanvas();
    });
    $('[data-act="dk-ok"]', s)?.addEventListener('click', () => { closeSheet(); renderEditor(); });
    drawEditorCanvas();
  } catch (e) { busyBar(false); toast('Redressement impossible', 'err'); }
}

/* ------------------------------------------------- Studio Nettoyage V2.2 -- */
function cleanSettingsOf(p) {
  return JSON.parse(JSON.stringify({
    filter: p.filter || 'none', adj: p.adj || { b: 1, c: 1 }, cleanup: p.cleanup || null,
    eraser: p.eraser || [], rotate: p.rotate || 0, deskew: p.deskew || 0,
    crop: p.crop || { x: 0, y: 0, w: 1, h: 1 }, quad: p.quad || null
  }));
}
function applyCleanSettings(p, st) { Object.assign(p, JSON.parse(JSON.stringify(st))); }

async function openCleanStudio() {
  const d = App.draft; if (!d) return;
  const page = d.pages[d.active]; if (!page) return;
  let candidate = Object.assign({}, page, cleanSettingsOf(page));
  const undoStack = [], redoStack = [];
  const snap = () => JSON.stringify(cleanSettingsOf(candidate));
  const pushHistory = () => { undoStack.push(snap()); if (undoStack.length > 30) undoStack.shift(); redoStack.length = 0; };
  let eraserOn = false, drawing = null;

  const sheet = openSheet({
    title: 'Nettoyage magique',
    sub: 'Traitement local réel : il sera appliqué à l’image exportée en PDF. L’original reste conservé.',
    body: `
      <div class="clean-compare" id="cleanCompare">
        <canvas id="cleanAfter"></canvas><canvas id="cleanBefore"></canvas>
        <canvas id="cleanErase"></canvas>
        <span class="clean-label before">Avant</span><span class="clean-label after">Après</span>
      </div>
      <label class="tiny muted" style="display:block;margin-top:8px">Comparer avant / après
        <input id="cleanSlider" type="range" min="0" max="100" value="55" style="width:100%;min-height:34px"></label>
      <div class="row wrap" style="gap:7px;margin:8px 0">
        <button class="btn xs soft" id="cleanAuto">Amélioration automatique</button>
        <button class="btn xs primary" id="cleanMagic">Nettoyage magique</button>
        <button class="btn xs soft" id="cleanBW">Noir et blanc</button>
        <button class="btn xs ghost" id="cleanRestore">Restaurer l'original</button>
        <button class="btn xs soft" id="cleanWatermark">Atténuer le filigrane</button>
      </div>
      <div class="row wrap" style="gap:7px;margin:8px 0">
        <button class="btn xs ghost" id="cleanUndo">↩ Annuler</button>
        <button class="btn xs ghost" id="cleanRedo">↪ Rétablir</button>
        <button class="btn xs ghost" id="cleanEraseBtn">Gomme tactile</button>
        <button class="btn xs ghost" id="cleanZoom">Zoom 150 %</button>
      </div>
      <label class="tiny muted" style="display:block">Intensité du nettoyage <b id="cleanStrengthVal">${Math.round(((candidate.cleanup && candidate.cleanup.strength) || 0.7) * 100)} %</b>
        <input id="cleanStrength" type="range" min="10" max="100" value="${Math.round(((candidate.cleanup && candidate.cleanup.strength) || 0.7) * 100)}" style="width:100%;min-height:34px"></label>
      <button class="btn xs soft" id="cleanOcrCompare" style="margin-top:8px">Comparer l’OCR avant / après</button>
      <div id="cleanOcrOut" class="ai-out" style="display:none;margin-top:8px"></div>
      <div class="banner info" style="margin-top:8px">${ICON('i-info','ico sm')}<span>La gomme masque en blanc de petits éléments parasites. Elle ne reconstruit pas un texte masqué ou illisible.</span></div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }, { label: 'Appliquer à toutes les pages', cls: 'soft', act: 'clean-all', close: false },
              { label: 'Enregistrer une copie', cls: 'soft', act: 'clean-copy', close: true }, { label: 'Appliquer', cls: 'primary', act: 'clean-apply', close: true }],
    onMount: (sh) => { setTimeout(() => refresh(), 30); }
  });

  const before = $('#cleanBefore', sheet), after = $('#cleanAfter', sheet), erase = $('#cleanErase', sheet);
  const compare = $('#cleanCompare', sheet), slider = $('#cleanSlider', sheet);
  async function refresh() {
    if (!before || !document.body.contains(before)) return;
    const original = Object.assign({}, candidate, { filter: 'none', adj: { b: 1, c: 1 }, cleanup: null, eraser: [] });
    const [cb, ca] = await Promise.all([ImageOps.render(original, { maxPx: 1100 }), ImageOps.render(candidate, { maxPx: 1100 })]);
    for (const [el, src] of [[before, cb], [after, ca]]) { el.width = src.width; el.height = src.height; el.getContext('2d').drawImage(src, 0, 0); }
    erase.width = after.width; erase.height = after.height;
    updateClip();
  }
  function updateClip() { before.style.clipPath = `inset(0 ${100 - (+slider.value)}% 0 0)`; }
  slider.addEventListener('input', updateClip);
  const mutate = (fn) => { pushHistory(); fn(); refresh(); };
  $('#cleanAuto', sheet).addEventListener('click', () => mutate(() => { candidate.filter = 'doc'; candidate.cleanup = { enabled: true, strength: 0.45, denoise: true, sharpen: true, illumination: true }; }));
  $('#cleanMagic', sheet).addEventListener('click', () => mutate(() => { candidate.filter = 'doc'; candidate.cleanup = { enabled: true, strength: +($('#cleanStrength', sheet).value) / 100, denoise: true, sharpen: true, illumination: true }; }));
  $('#cleanBW', sheet).addEventListener('click', () => mutate(() => { candidate.filter = 'bw'; candidate.cleanup = { enabled: true, strength: 0.35, denoise: true, sharpen: true, illumination: true }; }));
  $('#cleanRestore', sheet).addEventListener('click', () => mutate(() => { candidate.filter = 'none'; candidate.adj = { b: 1, c: 1 }; candidate.cleanup = null; candidate.eraser = []; }));
  const wmBtn = $('#cleanWatermark', sheet); if (wmBtn) wmBtn.addEventListener('click', () => mutate(() => { candidate.filter = 'doc'; candidate.cleanup = { enabled: true, strength: +($('#cleanStrength', sheet).value) / 100, denoise: true, sharpen: true, illumination: true, watermark: true }; }));
  $('#cleanStrength', sheet).addEventListener('input', (e) => { $('#cleanStrengthVal', sheet).textContent = e.target.value + ' %'; if (candidate.cleanup) { candidate.cleanup.strength = e.target.value / 100; refresh(); } });
  $('#cleanUndo', sheet).addEventListener('click', () => { if (!undoStack.length) return toast('Rien à annuler'); redoStack.push(snap()); applyCleanSettings(candidate, JSON.parse(undoStack.pop())); refresh(); });
  $('#cleanRedo', sheet).addEventListener('click', () => { if (!redoStack.length) return toast('Rien à rétablir'); undoStack.push(snap()); applyCleanSettings(candidate, JSON.parse(redoStack.pop())); refresh(); });
  let zoomed = false;
  $('#cleanZoom', sheet).addEventListener('click', (e) => { zoomed = !zoomed; compare.style.width = zoomed ? '160%' : '100%'; e.target.textContent = zoomed ? 'Zoom 100 %' : 'Zoom 150 %'; });
  const eraseBtn = $('#cleanEraseBtn', sheet);
  eraseBtn.addEventListener('click', () => { eraserOn = !eraserOn; erase.style.pointerEvents = eraserOn ? 'auto' : 'none'; eraseBtn.classList.toggle('primary', eraserOn); toast(eraserOn ? 'Gomme active : touchez les éléments à masquer' : 'Gomme désactivée'); });
  const pos = (e) => { const r = erase.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
  erase.addEventListener('pointerdown', (e) => { if (!eraserOn) return; pushHistory(); drawing = { radius: 0.028, points: [pos(e)] }; erase.setPointerCapture(e.pointerId); });
  erase.addEventListener('pointermove', (e) => { if (!drawing) return; drawing.points.push(pos(e)); const preview = Object.assign({}, candidate, { eraser: [...(candidate.eraser || []), drawing] }); ImageOps.render(preview, { maxPx: 1100 }).then(c => { after.getContext('2d').drawImage(c, 0, 0); }); });
  erase.addEventListener('pointerup', () => { if (!drawing) return; candidate.eraser = [...(candidate.eraser || []), drawing]; drawing = null; refresh(); });

  $('#cleanOcrCompare', sheet).addEventListener('click', async () => {
    const out = $('#cleanOcrOut', sheet); out.style.display = 'block'; out.textContent = 'OCR en cours sur les deux versions…';
    try {
      const original = Object.assign({}, candidate, { filter: 'none', adj: { b: 1, c: 1 }, cleanup: null, eraser: [] });
      const [co, cc] = await Promise.all([ImageOps.render(original, { maxPx: 1600 }), ImageOps.render(candidate, { maxPx: 1600 })]);
      const results = await runOcr([co.toDataURL('image/jpeg', .95), cc.toDataURL('image/jpeg', .95)]);
      if (!results) { out.textContent = 'Comparaison annulée.'; return; }
      const words = (t) => (t || '').trim().split(/\s+/).filter(Boolean).length;
      out.innerHTML = `<b>Avant :</b> ${words(results[0].text)} mots · confiance ${results[0].confidence} %<br><b>Après nettoyage :</b> ${words(results[1].text)} mots · confiance ${results[1].confidence} %<br><span class="tiny muted">Comparaison mesurée sur cette page, pas une garantie générale.</span>`;
    } catch (e) { out.textContent = 'Comparaison OCR impossible : ' + e.message; }
  });
  $('[data-act="clean-apply"]', sheet).addEventListener('click', async () => {
    applyCleanSettings(page, cleanSettingsOf(candidate));
    page.thumb = await ImageOps.thumb(await ImageOps.render(page, { maxPx: 400 }).then(c => c.toDataURL('image/jpeg', 0.7)));
    closeSheet(); renderEditor(); toast('Nettoyage appliqué à la page (original conservé)', 'ok');
  });
  $('[data-act="clean-copy"]', sheet).addEventListener('click', async () => {
    const copy = Object.assign({}, page, cleanSettingsOf(candidate), { id: uid('pg') });
    copy.thumb = await ImageOps.thumb(await ImageOps.render(copy, { maxPx: 400 }).then(c => c.toDataURL('image/jpeg', 0.7)));
    d.pages.splice(d.active + 1, 0, copy); d.active++;
    closeSheet(); renderEditor(); toast('Copie nettoyée ajoutée après la page', 'ok');
  });
  $('[data-act="clean-all"]', sheet).addEventListener('click', () => {
    const st = cleanSettingsOf(candidate); d.pages.forEach(p => applyCleanSettings(p, st));
    toast('Traitement appliqué à ' + plural(d.pages.length, 'page', 'pages'), 'ok'); closeSheet(); renderEditor();
  });
}

/* -------------------------------------------------------------- éditeur -- */
async function editorSetFilter(f) {
  const d = App.draft, p = d.pages[d.active];
  p.filter = f;
  renderEditor();
}
async function editorRotate() {
  const d = App.draft, p = d.pages[d.active];
  p.rotate = ((p.rotate || 0) + 90) % 360;
  // le recadrage reste cohérent : on repart de l'image complète si rotation
  p.crop = { x: 0, y: 0, w: 1, h: 1 };
  p.thumb = await ImageOps.thumb(await ImageOps.render(p, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
  renderEditor();
}
function editorAdjust() {
  const p = App.draft.pages[App.draft.active];
  p.adj = p.adj || { b: 1, c: 1 };
  const s = openSheet({
    title: 'Réglages de l\'image',
    sub: 'Ajustez la luminosité et le contraste, puis validez.',
    body: `
      <div class="field"><label>Luminosité <b id="bv">${Math.round((p.adj.b - 1) * 100)}</b></label>
        <input id="adjB" type="range" min="60" max="150" value="${Math.round(p.adj.b * 100)}" style="min-height:32px"></div>
      <div class="field"><label>Contraste <b id="cv">${Math.round((p.adj.c - 1) * 100)}</b></label>
        <input id="adjC" type="range" min="60" max="180" value="${Math.round(p.adj.c * 100)}" style="min-height:32px"></div>`,
    actions: [{ label: 'Réinitialiser', cls: 'ghost', act: 'adj-reset' },
              { label: 'Appliquer', cls: 'primary', act: 'adj-apply', close: true }]
  });
  const b = $('#adjB', s), c = $('#adjC', s);
  const upd = () => {
    $('#bv', s).textContent = b.value - 100;
    $('#cv', s).textContent = c.value - 100;
    p.adj = { b: b.value / 100, c: c.value / 100 };
    drawEditorCanvas();
  };
  b.addEventListener('input', upd); c.addEventListener('input', upd);
  $('[data-act="adj-reset"]', s).addEventListener('click', () => {
    p.adj = { b: 1, c: 1 }; b.value = 100; c.value = 100; upd();
  });
  $('[data-act="adj-apply"]', s).addEventListener('click', () => { closeSheet(); renderEditor(); });
}

async function editorAddPage() {
  const files = await pickFiles({ accept: 'image/*', multiple: true });
  if (!files.length) return;
  const n = await importImagesToDraft(files);
  if (n) { renderEditor(); toast(plural(n, 'page ajoutée', 'pages ajoutées'), 'ok'); }
}

async function saveDraft({ silent = false } = {}) {
  const d = App.draft;
  if (!d || !d.pages.length) { toast('Ajoutez au moins une page', 'err'); return null; }
  d.name = ($('#draftName') && $('#draftName').value.trim()) || d.name || 'Document';
  // recalcule les vignettes à jour
  for (const p of d.pages) {
    if (!p.thumb) p.thumb = await ImageOps.thumb(await ImageOps.render(p, { maxPx: 400, quality: 0.7 }).then(c => c.toDataURL('image/jpeg', 0.7)));
  }
  let doc;
  if (d.docId) {
    doc = await Repo.doc(d.docId);
    doc.name = d.name;
    doc.modified = true;
    doc.thumb = d.pages[0].thumb;
    doc.bytes = await Repo.replacePages(d.docId, d.pages);
    doc.pageCount = d.pages.length;
    doc.ocr = { status: 'none', at: null, confidence: 0 };
    doc.text = '';
    await Repo.update(doc);
  } else {
    doc = await Repo.create({ name: d.name, pages: d.pages, source: 'scan' });
  }
  if (!silent) toast('Document enregistré dans « Mes documents »', 'ok');
  return doc;
}

async function editorExit() {
  const d = App.draft;
  if (d && d.pages.length) {
    confirmSheet({
      title: 'Quitter le scan ?',
      sub: 'Enregistrez votre travail pour retrouver les pages dans « Mes documents ».',
      okLabel: 'Enregistrer et quitter',
      onOk: async () => {
        await saveDraft({ silent: true });
        App.draft = null;
        $('#captureRoot').innerHTML = '';
        go('home');
        toast('Document enregistré', 'ok');
      }
    });
    const sheet = $('#modalRoot .sheet');
    if (sheet) {
      const cancel = document.createElement('button');
      cancel.className = 'btn danger wide';
      cancel.textContent = 'Abandonner le scan';
      cancel.addEventListener('click', () => {
        closeSheet();
        App.draft = null;
        $('#captureRoot').innerHTML = '';
        go('home');
      });
      sheet.querySelector('.sheet-actions').after(cancel);
    }
  } else {
    App.draft = null;
    $('#captureRoot').innerHTML = '';
    go('home');
  }
}

async function editorGeneratePdf({ save = true, download = true } = {}) {
  const d = App.draft;
  if (!d || !d.pages.length) { toast('Aucune page à exporter', 'err'); return null; }
  let doc = null;
  try {
    busyBar(true);
    const quality = Settings.get('quality') === 'high' ? 0.92 : 0.8;
    const maxPx = Settings.get('quality') === 'high' ? 2400 : 1600;
    d.name = ($('#draftName') && $('#draftName').value.trim()) || d.name;
    const { blob } = await PDF.build(d.pages, {
      name: d.name, quality, maxPx,
      onProgress: (p, label) => { const hint = $('#draftName'); if (hint && label) hint.setAttribute('aria-label', label); }
    });
    if (download) downloadBlob(blob, slugify(d.name) + '.pdf');
    if (save) doc = await saveDraft({ silent: true });
    busyBar(false);
    toast('PDF généré (' + plural(d.pages.length, 'page', 'pages') + ', ' + fmtBytes(blob.size) + ')', 'ok');
    App.draft = null;
    $('#captureRoot').innerHTML = '';
    if (doc) go('detail', doc.id);
    else go('home');
    return blob;
  } catch (err) {
    busyBar(false);
    console.error(err);
    toast('Génération PDF impossible : ' + (err.message || 'erreur'), 'err', 5000);
    return null;
  }
}

async function editorOcr() {
  const d = App.draft;
  if (!d || !d.pages.length) return;
  let results;
  try {
    results = await runOcr(d.pages);
  } catch (e) { return; }
  if (!results) return;
  const full = results.map((r, i) => `— Page ${i + 1} —\n${r.text}`).join('\n\n').trim();
  const avg = Math.round(results.reduce((s, r) => s + r.confidence, 0) / results.length);
  const s = openSheet({
    title: 'Texte reconnu',
    sub: `${plural(results.length, 'page analysée', 'pages analysées')} · confiance moyenne ${avg} %`,
    body: `<textarea class="textarea" id="draftOcrText" style="min-height:200px">${escapeHtml(full)}</textarea>
      <div class="btn-row mt10">
        <button class="btn ghost" data-act="draft-ocr-copy">${ICON('i-copy', 'ico sm')} Copier</button>
        <button class="btn ghost" data-act="draft-ocr-share">${ICON('i-share', 'ico sm')} Partager</button>
      </div>`,
    actions: [{ label: 'Fermer', cls: 'ghost' }, { label: 'Enregistrer le document', cls: 'primary', act: 'draft-ocr-save' }]
  });
  const ta = $('#draftOcrText', s);
  $('[data-act="draft-ocr-copy"]', s).addEventListener('click', () => copyText(ta.value));
  $('[data-act="draft-ocr-share"]', s).addEventListener('click', () => shareText(ta.value));
  $('[data-act="draft-ocr-save"]', s).addEventListener('click', async () => {
    const text = ta.value;
    closeSheet();
    const doc = await saveDraft({ silent: true });
    if (!doc) return;
    await Repo.update(Object.assign(doc, {
      text, ocr: { status: 'done', at: Date.now(), confidence: avg }
    }));
    App.draft = null;
    $('#captureRoot').innerHTML = '';
    toast('Document enregistré avec le texte', 'ok');
    App.detailTab = 'text';
    go('detail', doc.id);
  });
}

/* ------------------------------------------- partage Word / Excel / Texte -- */
async function makeXlsxBlob(doc) {
  if (typeof JSZip === 'undefined') throw new Error('JSZip indisponible pour Excel');
  const esc = (x) => String(x ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const inv = doc.text && /facture|total|tva/i.test(doc.text) ? AI.extractInvoice(doc.text) : null;
  let rows;
  if (inv) rows = [['Champ','Valeur'], ...Object.entries(inv).filter(([k])=>k!=='disclaimer').map(([k,v])=>[k,v])];
  else rows = [['Document', doc.name], ['Texte reconnu',''], ...String(doc.text||'').split('\n').map(l=>[l])];
  const sheet = rows.map((r,i)=>`<row r="${i+1}">${r.map((c,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`).join('')}</row>`).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.folder('_rels').file('.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.folder('xl').file('workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Document" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.folder('xl').folder('_rels').file('workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  zip.folder('xl').folder('worksheets').file('sheet1.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheet}</sheetData></worksheet>`);
  return zip.generateAsync({type:'blob', mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function shareDocumentAs(docId, format) {
  const doc = await Repo.doc(docId); if (!doc) return;
  try {
    busyBar(true);
    let blob, filename;
    if (format === 'pdf') { const built = await buildDocPdf(doc); blob = built.blob; filename = pdfName(doc); }
    else {
      if (!doc.text || !doc.text.trim()) { busyBar(false); toast('Aucun texte OCR : lancez d’abord l’extraction du texte pour partager en Word, Excel ou Texte.', 'err', 6000); App.detailTab='text'; await render(); return; }
      if (format === 'docx') { blob = await makeDocxBlob(doc.text, doc.name); filename = slugify(doc.name)+'.docx'; }
      else if (format === 'xlsx') { blob = await makeXlsxBlob(doc); filename = slugify(doc.name)+'.xlsx'; }
      else { blob = new Blob([doc.text], {type:'text/plain;charset=utf-8'}); filename = slugify(doc.name)+'.txt'; }
    }
    busyBar(false);
    try { await shareFile(blob, filename, doc.name); toast('Partage ouvert : ' + filename, 'ok'); }
    catch (e) { downloadBlob(blob, filename); toast('Partage direct indisponible : fichier téléchargé ('+filename+')', 'ok', 5000); }
  } catch (e) { busyBar(false); toast('Partage impossible : ' + e.message, 'err', 6000); }
}
function openShareSheet(docId) {
  const doc = App.doc && App.doc.id===docId ? App.doc : App.docs.find(d=>d.id===docId);
  const s = openSheet({ title:'Partager le document', sub:'Choisissez le format. Word, Excel et Texte utilisent le texte OCR ; lancez l’OCR si nécessaire.', body:`<div class="sheet-list">
    <button data-share-fmt="pdf">${ICON('i-pdf')}<span class="grow">PDF</span></button>
    <button data-share-fmt="docx">${ICON('i-file')}<span class="grow">Word (.docx)</span></button>
    <button data-share-fmt="xlsx">${ICON('i-grid')}<span class="grow">Excel (.xlsx)</span></button>
    <button data-share-fmt="txt">${ICON('i-text')}<span class="grow">Texte (.txt)</span></button></div>`, actions:[{label:'Annuler',cls:'ghost'}] });
  $$('[data-share-fmt]', s).forEach(b=>b.addEventListener('click',()=>{ const f=b.dataset.shareFmt; closeSheet(); setTimeout(()=>shareDocumentAs(docId,f),30); }));
}
