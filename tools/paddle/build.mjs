// Construit vendor/paddle/ : worker PaddleOCR (SDK + OpenCV.js + onnxruntime-web), runtime WASM et modèles.
// Usage : cd tools/paddle && npm install && node build.mjs     (nécessite un accès réseau pour les modèles)
// Licences : PaddleOCR / PaddleOCR.js (Apache-2.0), ONNX Runtime (MIT), OpenCV.js (Apache-2.0).
import { build } from 'esbuild';
import fs from 'fs'; import path from 'path'; import https from 'https'; import crypto from 'crypto';
const OUT = path.resolve('../../vendor/paddle');
fs.mkdirSync(OUT + '/ort', { recursive: true }); fs.mkdirSync(OUT + '/models', { recursive: true });

// Le SDK convertit les images via `document` (main thread). Dans un Worker, on reçoit un ImageData :
// on lui ajoute une conversion directe vers cv.Mat. Le patch échoue bruyamment si le SDK change.
const patchSdk = {
  name: 'paddle-worker-imagedata',
  setup(b) {
    b.onLoad({ filter: /@paddleocr[\\/]paddleocr-js[\\/]dist[\\/]index\.mjs$/ }, (args) => {
      let src = fs.readFileSync(args.path, 'utf8');
      const marker = 'async function sourceToMat(cv, source) {';
      if (!src.includes(marker)) throw new Error('SDK PaddleOCR.js modifié : patch ImageData impossible (version attendue 0.4.2)');
      src = src.replace(marker, marker + `
  if (typeof ImageData !== "undefined" && source instanceof ImageData) {
    const m = cv.matFromArray(source.height, source.width, cv.CV_8UC4, source.data);
    return { width: source.width, height: source.height, mat: m, dispose() { m.delete(); } };
  }`);
      return { contents: src, loader: 'js' };
    });
  }
};
await build({
  entryPoints: ['worker.src.js'], bundle: true, format: 'iife', platform: 'browser', minify: true,
  external: ['fs', 'path', 'crypto', 'os'], define: { 'import.meta.url': '""' },
  plugins: [patchSdk], outfile: OUT + '/paddle-worker.js', logLevel: 'error'
});
// Runtime WASM (CPU, un seul thread : GitHub Pages ne permet pas COOP/COEP, donc pas de multi-thread)
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  fs.copyFileSync(path.resolve('node_modules/onnxruntime-web/dist', f), OUT + '/ort/' + f);
// Modèles PP-OCRv6 small (détection + reconnaissance, 50 langues dont français et anglais)
const BASE = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';
const get = (url, dest) => new Promise((res, rej) => https.get(url, r => { if (r.statusCode !== 200) return rej(new Error(r.statusCode + ' ' + url)); r.pipe(fs.createWriteStream(dest)).on('finish', res); }).on('error', rej));
for (const m of ['PP-OCRv6_small_det', 'PP-OCRv6_small_rec']) { const d = `${OUT}/models/${m}.tar`; if (!fs.existsSync(d)) await get(`${BASE}${m}_onnx_infer.tar`, d); }
// Manifeste : tailles + empreintes SHA-256 (utilisé par l'application pour vérifier le téléchargement du pack)
const files = ['paddle-worker.js', 'ort/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.wasm', 'models/PP-OCRv6_small_det.tar', 'models/PP-OCRv6_small_rec.tar'];
const manifest = { version: 1, engine: 'PP-OCRv6_small', files: files.map(f => { const b = fs.readFileSync(`${OUT}/${f}`); return { path: f, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }; }) };
fs.writeFileSync(OUT + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('Pack construit :', manifest.files.map(f => `${f.path} ${(f.size / 1048576).toFixed(1)} Mo`).join(' · '));
