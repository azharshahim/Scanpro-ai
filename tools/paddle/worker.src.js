import { PaddleOCR } from '@paddleocr/paddleocr-js';
let ocr = null;
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      ocr = await PaddleOCR.create({
        textDetectionModelName: m.det.name, textDetectionModelAsset: { url: m.det.url },
        textRecognitionModelName: m.rec.name, textRecognitionModelAsset: { url: m.rec.url },
        ortOptions: { backend: 'wasm', wasmPaths: m.wasmPaths, numThreads: 1, simd: true }
      });
      self.postMessage({ id: m.id, ok: true });
    } else if (m.type === 'predict') {
      const [r] = await ocr.predict(m.image, m.params || {});
      self.postMessage({ id: m.id, ok: true, items: r.items.map(i => ({ t: i.text, s: i.score, poly: i.poly })), image: r.image, metrics: r.metrics });
    } else if (m.type === 'dispose') {
      if (ocr) { try { await ocr.dispose(); } catch (_) {} ocr = null; }
      self.postMessage({ id: m.id, ok: true });
    }
  } catch (err) { self.postMessage({ id: m.id, ok: false, error: String((err && err.message) || err) }); }
};
