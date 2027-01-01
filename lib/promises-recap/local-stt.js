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

function modelCacheDir(userDataPath) {
  return path.join(ensurePromisesRecapDirs(userDataPath), 'models');
}

/**
 * Lazy-load @xenova/transformers (downloaded on first enable, not in installer).
 * @param {{ userDataPath: string, modelSize?: 'tiny'|'base' }} opts
 */
async function getTranscriber(opts) {
  const modelSize = opts.modelSize === 'base' ? 'base' : 'tiny';
  if (pipelinePromise && activeModelSize === modelSize) {
    return pipelinePromise;
  }
  activeModelSize = modelSize;
  const cacheDir = modelCacheDir(opts.userDataPath);
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

  pipelinePromise = (async () => {
    const { env, pipeline } = await import('@xenova/transformers');
    env.cacheDir = cacheDir;
    env.allowLocalModels = true;
    const modelId = MODEL_IDS[modelSize];
    return pipeline('automatic-speech-recognition', modelId, {
      quantized: true,
    });
  })();
  return pipelinePromise;
}

/**
 * @param {Float32Array|number[]} audio16k mono float -1..1
 * @param {{ userDataPath: string, modelSize?: string }} opts
 */
async function transcribeFloat32(audio16k, opts) {
  if (!audio16k || !audio16k.length) return { ok: true, text: '' };
  const transcriber = await getTranscriber(opts);
  const result = await transcriber(audio16k, {
    chunk_length_s: 15,
    stride_length_s: 3,
    return_timestamps: false,
  });
  const text = String(result?.text || '').trim();
  return { ok: true, text };
}

function resetTranscriberCache() {
  pipelinePromise = null;
  activeModelSize = null;
}

module.exports = {
  MODEL_IDS,
  getTranscriber,
  transcribeFloat32,
  resetTranscriberCache,
  modelCacheDir,
};