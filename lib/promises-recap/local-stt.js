'use strict';

const path = require('path');
const fs = require('fs');
const { ensurePromisesRecapDirs } = require('./config');

const MODEL_IDS = {
  tiny: 'Xenova/whisper-tiny.en',
  base: 'Xenova/whisper-base.en',
};

let pipelinePromise = null;
let activeModelSize = null;
let lastModelLoadStats = null;

function modelCacheDir(userDataPath) {
  return path.join(ensurePromisesRecapDirs(userDataPath), 'models');
}

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) total += dirSizeBytes(p);
    else total += st.size;
  }
  return total;
}

/**
 * @param {{ userDataPath: string, modelSize?: 'tiny'|'base', forceOffline?: boolean }} opts
 */
async function getTranscriber(opts) {
  const modelSize = opts.modelSize === 'base' ? 'base' : 'tiny';
  if (pipelinePromise && activeModelSize === modelSize) {
    return pipelinePromise;
  }
  activeModelSize = modelSize;
  const cacheDir = modelCacheDir(opts.userDataPath);
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

  const beforeBytes = dirSizeBytes(cacheDir);
  const t0 = Date.now();
  const bytesBeforeLoad = beforeBytes;

  pipelinePromise = (async () => {
    const { env, pipeline } = await import('@xenova/transformers');
    env.cacheDir = cacheDir;
    env.allowLocalModels = true;
    if (opts.forceOffline) {
      env.remoteHost = '';
      env.allowRemoteModels = false;
    }
    const modelId = MODEL_IDS[modelSize];
    try {
      const pipe = await pipeline('automatic-speech-recognition', modelId, {
        quantized: true,
      });
      const loadMs = Date.now() - t0;
      const afterBytes = dirSizeBytes(cacheDir);
      lastModelLoadStats = {
        modelSize,
        loadMs,
        downloadBytes: Math.max(0, afterBytes - bytesBeforeLoad),
        cacheDirBytes: afterBytes,
        loadedAt: Date.now(),
      };
      return pipe;
    } catch (err) {
      lastModelLoadStats = {
        modelSize,
        loadMs: Date.now() - t0,
        error: err.message || String(err),
      };
      throw err;
    }
  })();
  return pipelinePromise;
}

/**
 * @param {Float32Array|number[]} audio16k mono float -1..1
 * @param {{ userDataPath: string, modelSize?: string, forceOffline?: boolean }} opts
 */
async function transcribeFloat32(audio16k, opts) {
  if (!audio16k || !audio16k.length) return { ok: true, text: '' };
  const t0 = Date.now();
  const memBefore = process.memoryUsage().rss;
  try {
    const transcriber = await getTranscriber(opts);
    const result = await transcriber(audio16k, {
      chunk_length_s: 15,
      stride_length_s: 3,
      return_timestamps: false,
    });
    const text = String(result?.text || '').trim();
    const memAfter = process.memoryUsage().rss;
    return {
      ok: true,
      text,
      transcribeMs: Date.now() - t0,
      peakRssDelta: Math.max(0, memAfter - memBefore),
      rssAfter: memAfter,
    };
  } catch (err) {
    const msg = err.message || String(err);
    const friendly =
      opts.forceOffline || /fetch|network|offline|connect/i.test(msg)
        ? 'Local speech model could not download. Check your internet, then try again in Settings → Stream Promises Recap.'
        : `Local transcription failed: ${msg}`;
    return {
      ok: false,
      error: msg,
      friendly,
      transcribeMs: Date.now() - t0,
    };
  }
}

function resetTranscriberCache() {
  pipelinePromise = null;
  activeModelSize = null;
}

function getLastModelLoadStats() {
  return lastModelLoadStats;
}

module.exports = {
  MODEL_IDS,
  getTranscriber,
  transcribeFloat32,
  resetTranscriberCache,
  modelCacheDir,
  getLastModelLoadStats,
  dirSizeBytes,
};