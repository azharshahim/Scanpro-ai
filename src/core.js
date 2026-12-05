/* =============================================================================
 * ScanPro AI — noyau applicatif
 * Stockage IndexedDB, traitement d'image, OCR (Tesseract.js), PDF (jsPDF / pdf-lib)
 * Aucune donnée n'est envoyée à un serveur : tout reste dans le navigateur.
 * ========================================================================== */
'use strict';

/* ----------------------------------------------------------------- utils -- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = (p = 'id') => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function fmtBytes(b) {
  if (!b && b !== 0) return '—';
  if (b < 1024) return b + ' o';
  if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' Ko';
  return (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' Mo';
}
function fmtDate(ts) {
  const d = new Date(ts), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return "Aujourd'hui, " + hm;
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return 'Hier, ' + hm;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ', ' + hm;
}
function slugify(s) {
  return (s || 'scan').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 _-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'scan';
}
const plural = (n, s, p) => n + ' ' + (n > 1 ? p : s);

/* --------------------------------------------------------------- stockage -- */
/* Durcissement pdf.js (CVE-2024-4367 corrigée en amont dans pdf.js >= 4.2.67 ; version embarquée : 4.10.38).
   Par prudence on garde l'évaluation dynamique de code et XFA désactivées : elles ne servent pas à un scanner. */
const PDF_SAFE_OPTS = Object.freeze({ isEvalSupported: false, enableXfa: false });

const DB_NAME = 'scanpro-ai', DB_VER = 1;
const Store = {
  _db: null,
  _mem: { docs: new Map(), pages: new Map(), kv: new Map(), files: new Map() },
  _fallback: false,
  _writeError: null,
  _notifyStorage() {
    try {
      if (typeof document === 'undefined' || !document.body) return;
      let el = document.getElementById('storageWarning');
      if (!el) {
        el = document.createElement('div');
        el.id = 'storageWarning';
        el.setAttribute('role', 'alert');
        el.style.cssText = 'position:sticky;top:0;z-index:999;background:#FEF3C7;color:#92400E;border-bottom:2px solid #F59E0B;padding:10px 14px;font-size:13px;line-height:1.45;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
        const app = document.getElementById('app');
        if (app) app.prepend(el); else document.body.prepend(el);
      }
      const msg = this._fallback
        ? "<b>Stockage durable indisponible.</b> Les documents sont conservés <b>en mémoire seulement</b> et seront <b>perdus à la fermeture</b>. La sauvegarde persistante, le hors-ligne complet et la réouverture après fermeture sont indisponibles."
        : "<b>Échec d'enregistrement.</b> " + String(this._writeError || 'Quota dépassé ou écriture refusée') + " — le dernier document peut ne pas être sauvegardé durablement.";
      el.innerHTML = '<span style="flex:1;min-width:220px">' + msg + '</span><button id="storageExportBtn" style="background:#92400E;color:#fff;border:0;border-radius:10px;padding:9px 12px;font-weight:700">Exporter une sauvegarde de secours</button>';
      const btn = el.querySelector('#storageExportBtn');
      if (btn) btn.addEventListener('click', () => { if (typeof window.__scanproBackupExport === 'function') window.__scanproBackupExport(); });
    } catch (e) {}
  },

  async open() {
    if (this._db) return this._db;
    try {
      this._db = await new Promise((res, rej) => {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('pages')) {
            const ps = db.createObjectStore('pages', { keyPath: 'id' });
            ps.createIndex('docId', 'docId');
          }
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
          if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
        };
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
        req.onblocked = () => rej(new Error('IndexedDB bloquée (autre onglet ouvert ?)'));
      });
      return this._db;
    } catch (e) {
      console.warn('[Store] IndexedDB indisponible, mode mémoire :', e);
      this._fallback = true;
      if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => this._notifyStorage(), { once: true }); else setTimeout(() => this._notifyStorage(), 0); }
      return null;
    }
  },
  async tx(storeName, mode = 'readonly') {
    const db = await this.open();
    if (!db) return null;
    return db.transaction(storeName, mode).objectStore(storeName);
  },
  async put(storeName, value) {
    let os = null;
    try { os = await this.tx(storeName, 'readwrite'); } catch (e) { this._writeError = (e && e.message) || 'Transaction impossible'; this._notifyStorage(); return false; }
    if (!os) { this._mem[storeName].set(value[storeName === 'kv' ? 'k' : 'id'], value); return !this._fallback ? true : false; }
    try {
      await new Promise((res, rej) => {
        const r = os.put(value);
        r.onsuccess = () => res(); r.onerror = () => rej(r.error || new Error('Écriture IndexedDB refusée'));
      });
      return true;
    } catch (e) {
      this._writeError = (e && (e.name === 'QuotaExceededError' ? 'Quota de stockage dépassé' : e.message)) || 'Écriture impossible';
      console.warn('[Store] échec d\'écriture :', e);
      this._notifyStorage();
      return false;
    }
  },
  async get(storeName, key) {
    const os = await this.tx(storeName);
    if (!os) return this._mem[storeName].get(key);
    return new Promise((res, rej) => {
      const r = os.get(key);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  async del(storeName, key) {
    const os = await this.tx(storeName, 'readwrite');
    if (!os) { this._mem[storeName].delete(key); return; }
    return new Promise((res, rej) => {
      const r = os.delete(key);
      r.onsuccess = () => res(); r.onerror = () => rej(r.error);
    });
  },
  async all(storeName) {
    const os = await this.tx(storeName);
    if (!os) return Array.from(this._mem[storeName].values());
    return new Promise((res, rej) => {
      const r = os.getAll();
      r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error);
    });
  },
  async byDoc(docId) {
    const os = await this.tx('pages');
    if (!os) return Array.from(this._mem.pages.values()).filter(p => p.docId === docId);
    return new Promise((res, rej) => {
      const r = os.index('docId').getAll(docId);
      r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error);
    });
  },
  async clearAll() {
    for (const s of ['docs', 'pages', 'kv', 'files']) {
      if (s === 'kv') {
        // La configuration comptable (préfixe « pc: ») n'est pas un document : elle survit à l'effacement de la bibliothèque.
        const keep = (await this.all('kv')).filter(r => !String(r.k).startsWith('pc:')).map(r => r.k);
        for (const k of keep) await this.del('kv', k);
        continue;
      }
      const os = await this.tx(s, 'readwrite');
      if (os) await new Promise(res => { const r = os.clear(); r.onsuccess = r.onerror = () => res(); });
      else this._mem[s].clear();
    }
  },
  get isFallback() { return this._fallback; }
};

/* ---------------------------------------------------------- image helpers -- */
const ImageOps = {
  load(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error("Image illisible ou format non pris en charge"));
      im.src = src;
    });
  },
  /** Redimensionne un fichier image en dataURL JPEG (limite de mémoire). */
  async fileToDataUrl(file, maxPx = 2400, quality = 0.9) {
    if (!file) throw new Error('Fichier manquant');
    if (file.type && !/^image\//.test(file.type)) throw new Error('Format non pris en charge : ' + (file.type || 'inconnu'));
    let src;
    try { src = URL.createObjectURL(file); } catch (e) { src = await this.fileToDataUrlLegacy(file); }
    const img = await this.load(src);
    const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(src);
    return { dataUrl: c.toDataURL('image/jpeg', quality), w: c.width, h: c.height };
  },
  fileToDataUrlLegacy(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('Lecture du fichier impossible'));
      fr.readAsDataURL(file);
    });
  },
  /** Rendu d'une page du brouillon / document : crop + rotation + filtre. */
  async render(page, { maxPx = 2400, quality = 0.9, skipQuad = false } = {}) {
    const img = await this.load(page.src);

    /* V2 — correction de perspective : le quadrilatère détecté (ou ajusté à la main)
       est redressé avant le recadrage/rotation/filtre. Coordonnées normalisées
       relatives à l'image source. */
    let base = null;
    if (!skipQuad && page.quad) {
      const scale = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale < 1) {
        base = document.createElement('canvas');
        base.width = Math.round(img.naturalWidth * scale);
        base.height = Math.round(img.naturalHeight * scale);
        const bctx = base.getContext('2d');
        bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, base.width, base.height);
        bctx.drawImage(img, 0, 0, base.width, base.height);
      } else {
        base = document.createElement('canvas');
        base.width = img.naturalWidth; base.height = img.naturalHeight;
        base.getContext('2d').drawImage(img, 0, 0);
      }
      base = Vision.warp(base, page.quad, { maxPx: Math.max(maxPx, 1800) });
    }
    const srcW = base ? base.width : img.naturalWidth;
    const srcH = base ? base.height : img.naturalHeight;
    const crop = page.crop || { x: 0, y: 0, w: 1, h: 1 };
    const sx = clamp(crop.x, 0, 1) * srcW;
    const sy = clamp(crop.y, 0, 1) * srcH;
    const sw = Math.max(2, clamp(crop.w, 0.02, 1) * srcW);
    const sh = Math.max(2, clamp(crop.h, 0.02, 1) * srcH);
    const rot = ((Math.round((page.rotate || 0) / 90) * 90) % 360 + 360) % 360;
    const swap = rot === 90 || rot === 270;
    const scale = Math.min(1, maxPx / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale));
    const ch = Math.max(1, Math.round(sh * scale));
    const c = document.createElement('canvas');
    c.width = swap ? ch : cw;
    c.height = swap ? cw : ch;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rot * Math.PI / 180);
    ctx.drawImage(base || img, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch);
    ctx.restore();

    // redressement automatique (petite rotation résiduelle)
    let out = c;
    const deskew = page.deskew || 0;
    if (deskew) out = Vision.rotate(out, deskew, { maxPx: Math.max(cw, ch) });

    const f = page.filter || 'none';
    if (f === 'shadow') { Vision.shadowRemove(out); this.filter(out, 'doc'); }
    else if (f === 'vivid') { Vision.shadowRemove(out); Vision.vivid(out); this.filter(out, 'color'); }
    else if (f !== 'none' && f !== 'original') this.filter(out, f);
    // V2.2 : luminosité/contraste persistés
    const adj = page.adj || { b: 1, c: 1 };
    if (adj && (Math.abs((adj.b || 1) - 1) > 0.001 || Math.abs((adj.c || 1) - 1) > 0.001)) this.adjust(out, adj);
    // V2.2 : nettoyage magique réel, aussi utilisé pour l'export PDF
    if (page.cleanup && page.cleanup.enabled) Vision.magicClean(out, page.cleanup);
    // V2.2 : gomme tactile non destructive (traits blancs normalisés)
    if (Array.isArray(page.eraser) && page.eraser.length) this.applyEraser(out, page.eraser);
    return out;
  },
  adjust(canvas, adj = {}) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
    const b = Number(adj.b || 1), c = Number(adj.c || 1);
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) {
      d[i+k] = clamp(((d[i+k] * b) - 128) * c + 128, 0, 255);
    }
    ctx.putImageData(img, 0, 0); return canvas;
  },
  applyEraser(canvas, strokes) {
    const ctx = canvas.getContext('2d');
    ctx.save(); ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const st of strokes || []) {
      const pts = st.points || []; if (!pts.length) continue;
      ctx.lineWidth = Math.max(4, (st.radius || 0.025) * Math.min(canvas.width, canvas.height));
      ctx.beginPath();
      pts.forEach((pt, i) => { const x = pt.x * canvas.width, y = pt.y * canvas.height; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      if (pts.length === 1) ctx.arc(pts[0].x * canvas.width, pts[0].y * canvas.height, ctx.lineWidth / 2, 0, Math.PI * 2), ctx.fill(); else ctx.stroke();
    }
    ctx.restore(); return canvas;
  },
  dataUrl(canvas, quality = 0.9) { return canvas.toDataURL('image/jpeg', quality); },

  /* ---------- filtres pixel ---------- */
  filter(canvas, mode) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const W = canvas.width, H = canvas.height;
    const id = ctx.getImageData(0, 0, W, H);
    const d = id.data;
    const n = W * H;
    const gray = new Uint8ClampedArray(n);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      gray[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    }
    if (mode === 'gray') {
      for (let i = 0, j = 0; i < d.length; i += 4, j++) { const v = gray[j]; d[i] = d[i + 1] = d[i + 2] = v; }
    } else if (mode === 'color') {
      // auto-niveaux par canal (2 % / 98 %)
      const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
      for (let i = 0; i < d.length; i += 4) { hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; }
      const lo = [], hi = [];
      for (let k = 0; k < 3; k++) {
        let acc = 0, l = 0, h = 255;
        const lim = n * 0.02;
        for (; l < 256; l++) { acc += hist[k][l]; if (acc > lim) break; }
        acc = 0;
        for (h = 255; h > 0; h--) { acc += hist[k][h]; if (acc > lim) break; }
        lo[k] = l; hi[k] = h;
      }
      for (let i = 0; i < d.length; i += 4) {
        d[i]     = clamp((d[i] - lo[0]) * 255 / Math.max(1, hi[0] - lo[0]), 0, 255);
        d[i + 1] = clamp((d[i + 1] - lo[1]) * 255 / Math.max(1, hi[1] - lo[1]), 0, 255);
        d[i + 2] = clamp((d[i + 2] - lo[2]) * 255 / Math.max(1, hi[2] - lo[2]), 0, 255);
      }
      this._sharpen(d, W, H, 0.35);
    } else if (mode === 'doc') {
      // niveaux + contraste doux sur niveaux de gris, rendu "photocopie propre"
      const hist = new Uint32Array(256);
      for (let j = 0; j < n; j++) hist[gray[j]]++;
      let acc = 0, lo = 0, hi = 255; const lim = n * 0.03;
      for (; lo < 256; lo++) { acc += hist[lo]; if (acc > lim) break; }
      acc = 0;
      for (hi = 255; hi > 0; hi--) { acc += hist[hi]; if (acc > lim) break; }
      const span = Math.max(1, hi - lo);
      for (let j = 0, i = 0; j < n; j++, i += 4) {
        let v = (gray[j] - lo) * 255 / span;
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        v = 255 * Math.pow(v / 255, 1.28);           // courbe : blancs plus blancs
        v = clamp(v, 0, 255);
        d[i] = d[i + 1] = d[i + 2] = v;
      }
      this._sharpen(d, W, H, 0.55);
    } else if (mode === 'bw') {
      // seuillage adaptatif (moyenne locale via image intégrale)
      const integ = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) {
        let rowSum = 0;
        for (let x = 0; x < W; x++) {
          rowSum += gray[y * W + x];
          integ[(y + 1) * (W + 1) + (x + 1)] = integ[y * (W + 1) + (x + 1)] + rowSum;
        }
      }
      const r = Math.max(6, Math.round(Math.min(W, H) * 0.045));
      const C = 12;
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(H - 1, y + r);
        for (let x = 0; x < W; x++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(W - 1, x + r);
          const area = (x1 - x0 + 1) * (y1 - y0 + 1);
          const sum = integ[(y1 + 1) * (W + 1) + (x1 + 1)] - integ[y0 * (W + 1) + (x1 + 1)]
                    - integ[(y1 + 1) * (W + 1) + x0] + integ[y0 * (W + 1) + x0];
          const mean = sum / area;
          const i = (y * W + x) * 4;
          const v = gray[y * W + x] < mean - C ? 0 : 255;
          d[i] = d[i + 1] = d[i + 2] = v;
        }
      }
    }
    ctx.putImageData(id, 0, 0);
  },
  _sharpen(d, W, H, amount) {
    const src = new Uint8ClampedArray(d.length);
    src.set(d);
    const k = amount;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) {
          const p = i + c;
          const center = src[p] * (1 + 4 * k);
          const around = (src[p - 4] + src[p + 4] + src[p - W * 4] + src[p + W * 4]) * k;
          d[p] = clamp(center - around, 0, 255);
        }
      }
    }
  },
  /** Redimensionne un dataURL en vignette carrée (pour les listes). */
  async thumb(src, w = 140, h = 180) {
    try {
      const img = await this.load(src);
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return c.toDataURL('image/jpeg', 0.7);
    } catch (e) { return null; }
  }
};

/* -------------------------------------------------------------------- OCR -- */
/* Certains hébergeurs (aperçus GitHub, githack, etc.) bloquent les gros fichiers
   binaires. On sonde les fichiers locaux puis on bascule, si besoin, sur le CDN
   jsDelivr du dépôt public. En local (http://localhost) rien ne change. */
/* Version figée des fichiers binaires : le CDN jsDelivr met @main en cache ~12 h,
   un tag immuable garantit des fichiers frais et reproductibles. */
const CDN_VENDOR = 'https://cdn.jsdelivr.net/gh/azharshahim/Scanpro-ai@26edde6730ff4b3bf7e4b99e40179ea0519c992f/vendor/';
/* Empreintes SRI des bibliothèques JS : générées par build.py à partir de vendor/ (ne pas éditer à la main).
   Si vous modifiez un fichier de vendor/, republiez le dépôt et mettez à jour le SHA de commit ci-dessus (épinglé : immuable, aucun tag nécessaire), sinon le repli CDN refusera le fichier. */
const VENDOR_SRI = /*__VENDOR_SRI__*/{};
/* Un Web Worker ne peut pas être instancié depuis une URL d'un autre domaine.
   On charge alors le script du worker en Blob (jsDelivr/Pages autorisent le CORS). */
const Assets = {
  _base: null,
  _workerBlob: null,
  /* Adresse du worker pdf.js (module ES). Depuis le CDN : Blob vérifié par SRI (un Worker ne peut pas
     être créé depuis un autre domaine). */
  async pdfWorkerSrc() {
    const base = this._base || this.localBase();
    if (base !== CDN_VENDOR) return base + 'pdf.worker.min.mjs';
    if (!this._workerBlob) {
      if (!VENDOR_SRI['pdf.worker.min.mjs']) throw new Error('pas d\'empreinte SRI pour le worker pdf.js');
      const r = await fetch(base + 'pdf.worker.min.mjs', { integrity: VENDOR_SRI['pdf.worker.min.mjs'], mode: 'cors' });
      if (!r.ok) throw new Error('worker pdf.js indisponible');
      this._workerBlob = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' }));
    }
    return this._workerBlob;
  },
  localBase() { return new URL('vendor/', location.href).href; },
  /* Pas de requête de sonde : on part des fichiers locaux et on ne bascule sur le CDN
     qu'en cas d'échec réel de chargement (voir OCR.ensure et ensureLoaded). */
  async base() { return (this._base = this._base || this.localBase()); },
  useCdn() {
    if (this._base === CDN_VENDOR) return;
    console.info('[Assets] bascule sur le CDN jsDelivr');
    this._base = CDN_VENDOR;
  },
  async ensureLoaded() {
    await this.base();
    const onCdn = this._base === CDN_VENDOR;
    const needed = [
      ['tesseract.min.js', () => OCR.available()],
      ['jspdf.umd.min.js', () => PDF.hasJsPDF()],
      ['pdf-lib.min.js', () => PDF.hasPdfLib()],
      ['pdf.min.mjs', () => typeof pdfjsLib !== 'undefined'],
      ['jszip.min.js', () => typeof JSZip !== 'undefined']
    ];
    // Les scripts chargés depuis le CDN sont vérifiés par empreinte (SRI) : un fichier altéré est refusé.
    const load = (src, file, cdn) => new Promise((res) => {
      // Repli CDN : sans empreinte SRI connue, on REFUSE de charger (échec fermé).
      if (cdn && !VENDOR_SRI[file]) { console.warn('[Assets] pas d\'empreinte SRI pour ' + file + ' : chargement CDN refusé'); return res(); }
      const sc = document.createElement('script');
      sc.src = src;
      if (cdn) { sc.integrity = VENDOR_SRI[file]; sc.crossOrigin = 'anonymous'; }
      sc.onload = sc.onerror = () => res();
      document.head.appendChild(sc);
    });
    // pdf.js 4 n'existe qu'en module ES : import() en local ; depuis le CDN on télécharge avec vérification
    // SRI puis on importe le Blob (import() ne sait pas vérifier une empreinte).
    const loadModule = async (base, file, cdn) => {
      try {
        let url = base + file;
        if (cdn) {
          if (!VENDOR_SRI[file]) throw new Error('pas d\'empreinte SRI pour ' + file);
          const r = await fetch(url, { integrity: VENDOR_SRI[file], mode: 'cors' });
          if (!r.ok) return;
          url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' }));
        }
        const mod = await import(url);
        window.pdfjsLib = mod;
      } catch (e) { console.warn('[Assets] import ' + file + ' :', e && e.message); }
    };
    for (const [file, ok] of needed) {
      if (ok()) continue;
      if (file.endsWith('.mjs')) {
        await loadModule(onCdn ? CDN_VENDOR : this.localBase(), file, onCdn);
        if (!ok() && !onCdn) { this.useCdn(); await loadModule(CDN_VENDOR, file, true); }
        continue;
      }
      await load((onCdn ? CDN_VENDOR : this.localBase()) + file, file, onCdn);
      if (!ok() && !onCdn) {           // fichier local absent/bloqué → CDN
        this.useCdn();
        await load(CDN_VENDOR + file, file, true);
      }
    }
  }
};

/* ============================================================ OCR RENFORCÉ ==
   Pack optionnel PaddleOCR (PP-OCRv6 small, ≈ 52 Mo : worker + WASM + modèles), téléchargé À LA DEMANDE
   puis conservé dans un cache dédié (il survit aux mises à jour de l'application). Il s'exécute dans un
   Web Worker : l'interface reste fluide. Aucun document ne quitte l'appareil.
   Usage hybride : Tesseract (rapide) d'abord ; PaddleOCR relit seulement les pages à faible confiance.
   Mesuré (documents fictifs dégradés) : erreurs de caractères 24 % contre 75 % pour Tesseract sur les
   pages basse qualité, équivalent sur les pages nettes, mais 5 à 10 fois plus lent. */
const PaddlePack = {
  CACHE: 'scanpro-ai-paddle-v1',
  DIR: 'vendor/paddle/',
  _worker: null, _ready: null, _seq: 0, _pending: new Map(), _manifest: null,
  url(rel) { return new URL(this.DIR + rel, location.href).href; },
  supported() { return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && 'caches' in self && location.protocol.startsWith('http') && typeof createImageBitmap === 'function'; },
  async manifest() {
    if (this._manifest) return this._manifest;
    const r = await fetch(this.url('manifest.json'), { cache: 'no-cache' });
    if (!r.ok) throw new Error('Manifeste du pack OCR renforcé introuvable (' + r.status + ')');
    return (this._manifest = await r.json());
  },
  /** true si tous les fichiers du manifeste sont présents dans le cache dédié. */
  async installed() {
    try {
      if (!this.supported() || !(await caches.has(this.CACHE))) return false;
      const m = await this.manifest(); const c = await caches.open(this.CACHE);
      for (const f of m.files) if (!(await c.match(this.url(f.path)))) return false;
      return true;
    } catch (e) { return false; }
  },
  /** Taille totale annoncée (octets) pour l'affichage avant téléchargement. */
  async totalBytes() { try { return (await this.manifest()).files.reduce((s, f) => s + f.size, 0); } catch (e) { return 0; } },
  async _sha256(buf) { const d = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join(''); },
  /** Télécharge et vérifie (SHA-256) chaque fichier, puis le range dans le cache dédié. onProgress(0..1, libellé). */
  async install(onProgress) {
    if (!this.supported()) throw new Error('Ce navigateur ne permet pas le pack OCR renforcé.');
    const m = await this.manifest(); const cache = await caches.open(this.CACHE);
    const total = m.files.reduce((s, f) => s + f.size, 0); let done = 0;
    const types = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', tar: 'application/x-tar' };
    for (const f of m.files) {
      const res = await fetch(this.url(f.path), { cache: 'reload' });
      if (!res.ok || !res.body) throw new Error('Téléchargement impossible : ' + f.path + ' (' + res.status + ')');
      const reader = res.body.getReader(); const chunks = []; let got = 0;
      for (;;) { const { done: d, value } = await reader.read(); if (d) break; chunks.push(value); got += value.length; onProgress && onProgress((done + got) / total, f.path.split('/').pop()); }
      const buf = new Uint8Array(got); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
      if (buf.length !== f.size || (await this._sha256(buf)) !== f.sha256) throw new Error('Fichier corrompu ou modifié : ' + f.path + ' — téléchargement annulé.');
      await cache.put(this.url(f.path), new Response(buf, { headers: { 'Content-Type': types[f.path.split('.').pop()] || 'application/octet-stream' } }));
      done += f.size;
    }
    onProgress && onProgress(1, 'Terminé');
  },
  async remove() { await this.terminate(); try { await caches.delete(this.CACHE); } catch (e) {} },
  async terminate() { if (this._worker) { try { this._worker.terminate(); } catch (e) {} } this._worker = null; this._ready = null; this._pending.clear(); },
  _call(msg, transfer) {
    return new Promise((res, rej) => { const id = ++this._seq; this._pending.set(id, { res, rej }); this._worker.postMessage({ ...msg, id }, transfer || []); });
  },
  async ensure() {
    if (this._ready) return this._ready;
    this._ready = (async () => {
      if (!(await this.installed())) throw new Error('Le pack OCR renforcé n’est pas installé.');
      const w = this._worker = new Worker(this.url('paddle-worker.js'));
      w.onmessage = (e) => { const p = this._pending.get(e.data.id); if (!p) return; this._pending.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.error || 'Erreur du moteur renforcé')); };
      w.onerror = (e) => { const err = new Error('Le moteur OCR renforcé a rencontré une erreur : ' + (e.message || 'inconnue')); for (const p of this._pending.values()) p.rej(err); this._pending.clear(); this._ready = null; };
      await this._call({ type: 'init',
        det: { name: 'PP-OCRv6_small_det', url: this.url('models/PP-OCRv6_small_det.tar') },
        rec: { name: 'PP-OCRv6_small_rec', url: this.url('models/PP-OCRv6_small_rec.tar') },
        wasmPaths: { mjs: this.url('ort/ort-wasm-simd-threaded.mjs'), wasm: this.url('ort/ort-wasm-simd-threaded.wasm') } });
    })().catch((e) => { this._ready = null; this.terminate(); throw e; });
    return this._ready;
  },
  /** Corrige les espaces que PaddleOCR omet parfois entre une devise/un montant et le mot voisin. */
  fixSpacing(s) {
    return String(s)
      .replace(/\b(Rs|MUR|EUR|USD|CHF|GBP)(?=\d)/g, '$1 ')            // « Rs12,500.00 » -> « Rs 12,500.00 »
      .replace(/(\d[.,]\d{2})(?=[A-Za-zÀ-ÿ])/g, '$1 ');                 // « 24,500.00VAT » -> « 24,500.00 VAT »
  },
  /** Regroupe les boîtes par rangée (gauche -> droite) et produit un résultat au format de OCR.run(). */
  toResult(items, W, H) {
    const boxes = (items || []).filter(i => i && (i.t || '').trim() && i.poly && i.poly.length).map(i => {
      const xs = i.poly.map(q => q[0]), ys = i.poly.map(q => q[1]);
      return { t: i.t.trim(), s: Number(i.s) || 0, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    boxes.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
    const rows = [];
    for (const b of boxes) {
      const cy = (b.y0 + b.y1) / 2, h = b.y1 - b.y0;
      const r = rows.find(r => Math.abs(r.cy - cy) < Math.max(h, r.h) * 0.5);
      if (r) { r.items.push(b); r.cy = (r.cy * (r.items.length - 1) + cy) / r.items.length; r.h = Math.max(r.h, h); } else rows.push({ cy, h, items: [b] });
    }
    const lines = [], wordBoxes = [], uncertain = [], lineBoxes = []; let confSum = 0, confW = 0, nWords = 0;
    const nx = (v) => W ? +(v / W).toFixed(4) : 0, ny = (v) => H ? +(v / H).toFixed(4) : 0;
    for (const r of rows) {
      r.items.sort((a, b) => a.x0 - b.x0);
      let line = '', prev = null;
      for (const b of r.items) {
        const charW = Math.max(1, (b.x1 - b.x0) / Math.max(1, b.t.length));
        // Les colonnes écartées gardent plusieurs espaces (comme preserve_interword_spaces de Tesseract).
        const gap = prev ? Math.round((b.x0 - prev.x1) / charW) : 0;
        line += (prev ? ' '.repeat(clamp(gap, 1, 12)) : '') + b.t; prev = b;
        confSum += b.s * b.t.length; confW += b.t.length;
        // Mots : répartition proportionnelle au nombre de caractères le long de la boîte de la ligne reconnue.
        let cx = b.x0; const per = (b.x1 - b.x0) / Math.max(1, b.t.length);
        for (const w of b.t.split(/(\s+)/)) {
          if (!w) continue;
          if (/^\s+$/.test(w)) { cx += per * w.length; continue; }
          wordBoxes.push({ t: w, c: Math.round(b.s * 100), x: nx(cx), y: ny(b.y0), w: nx(per * w.length), h: ny(b.y1 - b.y0) });
          if (b.s < 0.6 && uncertain.length < 40) uncertain.push({ text: w, confidence: Math.round(b.s * 100) });
          nWords++; cx += per * w.length;
        }
      }
      lines.push(line);
      lineBoxes.push({ t: line.trim(), c: Math.round(100 * r.items.reduce((s, b) => s + b.s, 0) / r.items.length), x: nx(Math.min(...r.items.map(b => b.x0))), y: ny(Math.min(...r.items.map(b => b.y0))), w: nx(Math.max(...r.items.map(b => b.x1)) - Math.min(...r.items.map(b => b.x0))), h: ny(Math.max(...r.items.map(b => b.y1)) - Math.min(...r.items.map(b => b.y0))) });
    }
    const text = this.fixSpacing(lines.join('\n')).trim();
    return { text, confidence: confW ? Math.round(100 * confSum / confW) : 0, words: nWords, lines: lines.length, uncertain, wordBoxes: wordBoxes.slice(0, 3000), lineBoxes: lineBoxes.slice(0, 500), engine: 'paddleocr' };
  },
  /** Reconnaît une image (data URL) et renvoie un résultat au format de OCR.run(). */
  async run(dataUrl) {
    await this.ensure();
    const img = await ImageOps.load(dataUrl);
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    const r = await this._call({ type: 'predict', image: data }, [data.data.buffer]);
    return this.toResult(r.items, r.image ? r.image.width : c.width, r.image ? r.image.height : c.height);
  }
};

const OCR = {
  worker: null, langs: null, busy: false,
  available: () => typeof Tesseract !== 'undefined',
  corePath() { return Assets._base || this.localCore(); },
  localCore() { return new URL('vendor/', location.href).href; },
  langPath() { return (Assets._base || this.localCore()) + 'lang'; },
  workerPath() { return (Assets._base || this.localCore()) + 'tesseract-worker.min.js'; },

  async ensure(langs = 'fra+eng', onProgress) {
    if (!this.available()) await Assets.ensureLoaded();
    if (!this.available()) throw new Error("Le moteur OCR n'a pas pu être chargé (tesseract.min.js absent ou bloqué).");
    if (this.worker && this.langs === langs) return this.worker;
    if (this.worker) { try { await this.worker.terminate(); } catch (e) {} this.worker = null; }
    onProgress && onProgress({ status: 'initialisation du moteur OCR', progress: 0.02 });
    const crossOrigin = !this.workerPath().startsWith(location.origin);
    const fileMode = location.protocol === 'file:';
    try {
      this.worker = await this._spawn(langs, crossOrigin && !fileMode, onProgress);
    } catch (err) {
      // fichiers locaux inaccessibles/bloqués → bascule sur le CDN du dépôt, puis nouvel essai
      if (Assets._base !== CDN_VENDOR) {
        console.warn('[OCR] chargement local impossible, repli CDN :', err && err.message);
        Assets.useCdn();
        this.worker = await this._spawn(langs, true, onProgress);
      } else throw err;
    }
    try {
      await this.worker.setParameters({ preserve_interword_spaces: '1' });
    } catch (e) { /* non bloquant */ }
    this.langs = langs;
    return this.worker;
  },
  async _spawn(langs, workerBlobURL, onProgress) {
    return Tesseract.createWorker(langs, 1, {
      workerPath: this.workerPath(),
      corePath: this.corePath(),
      langPath: this.langPath(),
      workerBlobURL,
      logger: (m) => onProgress && onProgress(m),
      errorHandler: (e) => console.warn('[OCR]', e)
    });
  },
  /** '@@' : moteur OCR indisponible, message clair côté UI. */
  async run(dataUrl, langs, onProgress) {
    const w = await this.ensure(langs, onProgress);
    const { data } = await w.recognize(dataUrl);
    let text = (data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    text = text.split('\n').map(line => { const t=line.trim(); return (t.length>=4 && t.length<=70 && t===t.toUpperCase() && /[A-ZÀ-Ý]{3,}/.test(t)) ? t : line; }).join('\n');
    const uncertain = (data.words || []).filter(w => (w.confidence || 100) < 60 && (w.text || '').trim()).slice(0, 40).map(w => ({ text: w.text, confidence: Math.round(w.confidence || 0) }));
    // Positions des mots (relatives à l'image analysée) pour la traçabilité comptable :
    // chaque champ extrait pourra être relié à sa zone sur la page d'origine.
    let imgW = 0, imgH = 0;
    try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; }); imgW = im.naturalWidth; imgH = im.naturalHeight; } catch (e) {}
    const wordBoxes = (data.words || []).filter(w => (w.text || '').trim() && w.bbox).slice(0, 3000).map(w => ({
      t: w.text, c: Math.round(w.confidence || 0),
      x: imgW ? +(w.bbox.x0 / imgW).toFixed(4) : 0, y: imgH ? +(w.bbox.y0 / imgH).toFixed(4) : 0,
      w: imgW ? +((w.bbox.x1 - w.bbox.x0) / imgW).toFixed(4) : 0, h: imgH ? +((w.bbox.y1 - w.bbox.y0) / imgH).toFixed(4) : 0
    }));
    const lineBoxes = (data.lines || []).filter(l => (l.text || '').trim() && l.bbox).slice(0, 500).map(l => ({
      t: l.text.trim(), c: Math.round(l.confidence || 0),
      x: imgW ? +(l.bbox.x0 / imgW).toFixed(4) : 0, y: imgH ? +(l.bbox.y0 / imgH).toFixed(4) : 0,
      w: imgW ? +((l.bbox.x1 - l.bbox.x0) / imgW).toFixed(4) : 0, h: imgH ? +((l.bbox.y1 - l.bbox.y0) / imgH).toFixed(4) : 0
    }));
    return { text, confidence: Math.round(data.confidence || 0), words: (data.words || []).length, lines: (data.lines || []).length, uncertain, wordBoxes, lineBoxes };
  },
  async terminate() { if (this.worker) { try { await this.worker.terminate(); } catch (e) {} this.worker = null; this.langs = null; } }
};

/* -------------------------------------------------------------------- PDF -- */
const PDF = {
  hasJsPDF: () => !!(window.jspdf && window.jspdf.jsPDF),
  hasPdfLib: () => typeof window.PDFLib !== 'undefined',

  /** Construit un PDF A4 à partir des pages (image par page). */
  async build(pages, { name = 'scan', quality = 0.88, maxPx = 2400, onProgress } = {}) {
    if (!this.hasJsPDF()) await Assets.ensureLoaded();
    if (!this.hasJsPDF()) throw new Error('La bibliothèque PDF (jsPDF) est indisponible.');
    if (!pages.length) throw new Error('Aucune page à exporter.');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true, orientation: 'portrait' });
    const PW = 210, PH = 297, M = 8;
    for (let i = 0; i < pages.length; i++) {
      onProgress && onProgress((i) / pages.length, `Mise en page ${i + 1}/${pages.length}`);
      const canvas = await ImageOps.render(pages[i], { maxPx, quality: 0.95 });
      const data = canvas.toDataURL('image/jpeg', quality);
      const availW = PW - M * 2, availH = PH - M * 2;
      const ratio = canvas.width / canvas.height;
      let w = availW, h = w / ratio;
      if (h > availH) { h = availH; w = h * ratio; }
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(data, 'JPEG', (PW - w) / 2, (PH - h) / 2, w, h, 'p' + i, 'FAST');
      if (arguments[1] && arguments[1].watermark) {
        pdf.saveGraphicsState(); pdf.setGState(new pdf.GState({ opacity: 0.13 }));
        pdf.setFontSize(34); pdf.setTextColor(30, 64, 175);
        pdf.text(String(arguments[1].watermark), PW / 2, PH / 2, { align: 'center', angle: -28 });
        pdf.restoreGraphicsState();
      }
      if (arguments[1] && arguments[1].signature && i === pages.length - 1) {
        try { pdf.addImage(arguments[1].signature, 'PNG', PW - 62, PH - 38, 46, 18, 'sig', 'FAST'); } catch (e) {}
      }
      if (arguments[1] && arguments[1].pageNumbers) {
        pdf.setFontSize(8); pdf.setTextColor(110, 125, 145);
        pdf.text(`${i + 1} / ${pages.length}`, PW / 2, PH - 4, { align: 'center' });
      }
    }
    onProgress && onProgress(1, 'Finalisation');
    return { blob: pdf.output('blob'), base64: null };
  },

  /** Fusionne plusieurs PDF (octets) en un seul. */
  async merge(files, { name = 'fusion' } = {}) {
    if (!this.hasPdfLib()) await Assets.ensureLoaded();
    if (!this.hasPdfLib()) throw new Error('La bibliothèque pdf-lib est indisponible.');
    const { PDFDocument } = window.PDFLib;
    const out = await PDFDocument.create();
    let added = 0;
    for (const f of files) {
      const bytes = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes);
      let src;
      try { src = await PDFDocument.load(bytes, { ignoreEncryption: true }); }
      catch (e) { throw new Error('PDF illisible ou protégé : ' + (f.name || 'fichier')); }
      const idx = await out.copyPages(src, src.getPageIndices());
      idx.forEach(p => { out.addPage(p); added++; });
    }
    if (!added) throw new Error('Aucune page PDF trouvée.');
    out.setTitle(name);
    out.setProducer('ScanPro AI');
    const bytes = await out.save();
    return { blob: new Blob([bytes], { type: 'application/pdf' }), pageCount: added };
  },

  /** Divise/extrait des pages d'un PDF importé. pages = indices 0-based. */
  async extractPages(fileBytes, indexes, { name = 'extrait' } = {}) {
    if (!this.hasPdfLib()) await Assets.ensureLoaded();
    if (!this.hasPdfLib()) throw new Error('La bibliothèque pdf-lib est indisponible.');
    const { PDFDocument } = window.PDFLib;
    const bytes = fileBytes instanceof Uint8Array ? fileBytes : new Uint8Array(await fileBytes.arrayBuffer());
    let src;
    try { src = await PDFDocument.load(bytes, { ignoreEncryption: true }); }
    catch (e) { throw new Error('PDF illisible, chiffré ou protégé : extraction impossible sans produire un fichier incorrect.'); }
    if (src.isEncrypted) throw new Error('PDF chiffré/protégé : extraction refusée.');
    const valid = [...new Set(indexes)].filter(i => i >= 0 && i < src.getPageCount());
    if (!valid.length) throw new Error('Aucune page valide à extraire.');
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, valid);
    copied.forEach(p => out.addPage(p));
    out.setTitle(name); out.setProducer('ScanPro AI');
    const saved = await out.save();
    return { blob: new Blob([saved], { type: 'application/pdf' }), pageCount: valid.length };
  },
  parsePageSelection(input, total) {
    const out = new Set();
    for (const part of String(input || '').split(',')) {
      const t = part.trim(); if (!t) continue;
      const m = t.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) { let a = +m[1], b = +m[2]; if (a > b) [a, b] = [b, a]; for (let i = a; i <= b; i++) if (i >= 1 && i <= total) out.add(i - 1); }
      else if (/^\d+$/.test(t)) { const i = +t; if (i >= 1 && i <= total) out.add(i - 1); }
    }
    return [...out].sort((a, b) => a - b);
  },

  /** Rend les pages d'un PDF en canvas (V2 : OCR des PDF importés). */
  async renderPages(file, { maxPx = 2000, pageIndexes = null, onProgress } = {}) {
    if (typeof pdfjsLib === 'undefined') await Assets.ensureLoaded();
    if (typeof pdfjsLib === 'undefined') throw new Error('pdf.js indisponible');
    pdfjsLib.GlobalWorkerOptions.workerSrc = await Assets.pdfWorkerSrc();
    const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: buf, ...PDF_SAFE_OPTS }).promise;
    const idx = pageIndexes || Array.from({ length: doc.numPages }, (_, i) => i + 1);
    const out = [];
    for (let i = 0; i < idx.length; i++) {
      onProgress && onProgress(i / idx.length, `Page ${idx[i]}/${doc.numPages}`);
      const page = await doc.getPage(idx[i]);
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min(3, maxPx / Math.max(vp0.width, vp0.height));
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      out.push({ canvas: c, index: idx[i] });
    }
    onProgress && onProgress(1, 'Terminé');
    return out;
  },

  /** Couche texte NATIVE d'un PDF numérique (pdf.js getTextContent) : texte exact et
     positions normalisées 0-1, sans OCR. Les pages sans texte exploitable renvoient
     une page vide : l'appelant retombe alors sur le rendu + OCR pour ces pages. */
  async extractText(file) {
    if (typeof pdfjsLib === 'undefined') await Assets.ensureLoaded();
    if (typeof pdfjsLib === 'undefined') return null;
    pdfjsLib.GlobalWorkerOptions.workerSrc = await Assets.pdfWorkerSrc();
    const buf = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
    const doc = await pdfjsLib.getDocument({ data: buf, ...PDF_SAFE_OPTS }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const words = []; const linesMap = new Map();
      for (const item of tc.items) {
        const str = (item.str || '').trim(); if (!str) continue;
        const m = item.transform; const x = m[4] / vp.width; const wItem = (item.width || 0) / vp.width;
        const h = (item.height || Math.abs(m[3]) || 10) / vp.height; const y = (vp.height - m[5]) / vp.height - h;
        const parts = str.split(/\s+/).filter(Boolean);
        const totalChars = parts.join(' ').length || 1; let cursor = x;
        for (const part of parts) {
          const w = wItem * (part.length / totalChars);
          words.push({ t: part, c: 100, x: +cursor.toFixed(4), y: +y.toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4) });
          cursor += w + wItem * (1 / totalChars);
        }
        const key = Math.round(y * 200);
        if (!linesMap.has(key)) linesMap.set(key, []);
        linesMap.get(key).push({ str, x });
      }
      const text = [...linesMap.entries()].sort((a, b) => a[0] - b[0]).map(([, segs]) => segs.sort((a, b) => a.x - b.x).map(s => s.str).join(' ')).join('\n');
      pages.push({ text, words });
    }
    return pages;
  },

  /** Lit un PDF (nb de pages) et rend la 1re page en vignette. */
  async inspect(file) {
    if (typeof pdfjsLib === 'undefined') await Assets.ensureLoaded();
    if (typeof pdfjsLib === 'undefined') return { pageCount: 0, thumb: null };
    try {
      const buf = await file.arrayBuffer();
      pdfjsLib.GlobalWorkerOptions.workerSrc = await Assets.pdfWorkerSrc();
      const doc = await pdfjsLib.getDocument({ data: buf, ...PDF_SAFE_OPTS }).promise;
      let thumb = null;
      const p = await doc.getPage(1);
      const vp = p.getViewport({ scale: 1 });
      const scale = 320 / Math.max(vp.width, vp.height);
      const v = p.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      thumb = c.toDataURL('image/jpeg', 0.75);
      return { pageCount: doc.numPages, thumb };
    } catch (e) {
      console.warn('[PDF] inspect', e);
      return { pageCount: 0, thumb: null, error: e.message };
    }
  }
};

/* ---------------------------------------------------------- file helpers -- */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function dataUrlToBlob(dataUrl) {
  const [meta, b64] = dataUrl.split(',');
  const mime = (meta.match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
async function shareFile(blob, filename, title = 'ScanPro AI') {
  if (!navigator.share) throw new Error("Le partage natif n'est pas disponible sur ce navigateur.");
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title, text: title });
    return 'shared';
  }
  throw new Error("Ce navigateur ne peut pas partager ce type de fichier. Utilisez « Télécharger ».");
}
function pickFiles({ accept = 'image/*', multiple = true, capture = null } = {}) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept; inp.multiple = multiple;
    if (capture) inp.capture = capture;
    inp.style.position = 'fixed'; inp.style.left = '-9999px';
    document.body.appendChild(inp);
    inp.addEventListener('change', () => {
      const files = Array.from(inp.files || []);
      inp.remove();
      res(files);
    }, { once: true });
    // si l'utilisateur annule, on nettoie au prochain focus
    window.addEventListener('focus', () => setTimeout(() => { if (document.body.contains(inp)) inp.remove(); }, 1500), { once: true });
    inp.click();
  });
}

/* ----------------------------------------------------------- stockage info -- */
async function storageInfo() {
  let usage = null, quota = null;
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      usage = est.usage || 0; quota = est.quota || 0;
    }
  } catch (e) {}
  return { usage, quota, fallback: Store.isFallback };
}
