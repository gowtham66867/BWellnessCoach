/**
 * Reads text in a photo on the phone with Tesseract (bundled, no upload).
 * The model loads only when it is first needed.
 */
let workerPromise = null;

export const OCR_FILES = Object.freeze([
  './vendor/ocr/tesseract.min.js',
  './vendor/ocr/worker.min.js',
  './vendor/ocr/tesseract-core-simd-lstm.wasm.js',
  './vendor/ocr/eng.traineddata.gz',
]);

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('OCR_LOAD_FAILED'));
    document.head.appendChild(s);
  });
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const base = new URL('./vendor/ocr/', document.baseURI).href;
      if (!window.Tesseract) await loadScript(`${base}tesseract.min.js`);
      return window.Tesseract.createWorker('eng', 1, {
        workerPath: `${base}worker.min.js`,
        corePath: `${base}tesseract-core-simd-lstm.wasm.js`,
        langPath: base.replace(/\/$/, ''),
        workerBlobURL: false,
        gzip: true,
      });
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

/** @returns {Promise<{ text: string, confidence: number, ms: number }>} */
export async function readTextInPhoto(source) {
  const t0 = Date.now();
  const worker = await getWorker();
  const { data } = await worker.recognize(source);
  const lines = String(data.text || '').split('\n').map((l) => l.trim()).filter((l) => /[A-Za-z0-9]{2,}/.test(l));
  // Below this the result is usually noise from textures, not words.
  const usable = data.confidence >= 35 ? lines.join(' ') : '';
  return { text: usable, confidence: Math.round(data.confidence), ms: Date.now() - t0 };
}
