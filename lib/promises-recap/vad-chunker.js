'use strict';

/** Same constants as public/promises-mic-capture.js */
const FRAME_SIZE = 4096;
const VAD_THRESHOLD = 0.018;
const SILENCE_TAIL_MS = 600;

function rmsFromBuffer(buf) {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i];
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

/**
 * Walk mono float32 PCM and emit utterance chunks (same VAD as mic capture).
 * @param {Float32Array} channelData
 * @param {number} sampleRate
 * @param {{ streamStartedAtMs?: number }} opts
 * @yields {{ samples: Float32Array, streamOffsetMs: number, t: number }}
 */
function* vadChunkUtterances(channelData, sampleRate, opts = {}) {
  const streamStart = opts.streamStartedAtMs != null ? opts.streamStartedAtMs : Date.now();
  let speechBuffer = [];
  let inSpeech = false;
  let lastActiveWall = Date.now();
  let lastActiveSample = 0;

  for (let offset = 0; offset < channelData.length; offset += FRAME_SIZE) {
    const end = Math.min(offset + FRAME_SIZE, channelData.length);
    const frame = channelData.subarray(offset, end);
    if (frame.length < FRAME_SIZE) {
      const padded = new Float32Array(FRAME_SIZE);
      padded.set(frame);
      padded.fill(0, frame.length);
    }
    const copy = new Float32Array(frame.length);
    copy.set(frame);
    const rms = rmsFromBuffer(copy);
    const sampleMs = (offset / sampleRate) * 1000;
    const wallNow = streamStart + sampleMs;
    if (rms >= VAD_THRESHOLD) {
      inSpeech = true;
      lastActiveWall = wallNow;
      lastActiveSample = offset;
      speechBuffer.push(copy);
    } else if (inSpeech && wallNow - lastActiveWall > SILENCE_TAIL_MS) {
      inSpeech = false;
      if (speechBuffer.length) {
        const merged = mergeFloat32(speechBuffer);
        speechBuffer = [];
        const streamOffsetMs = Math.max(0, ((offset - FRAME_SIZE) / sampleRate) * 1000);
        yield { samples: merged, streamOffsetMs, t: wallNow, sampleRate };
      }
    }
  }
  if (speechBuffer.length) {
    const merged = mergeFloat32(speechBuffer);
    const streamOffsetMs = (lastActiveSample / sampleRate) * 1000;
    yield { samples: merged, streamOffsetMs, t: lastActiveWall, sampleRate };
  }
}

function mergeFloat32(chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Float32Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

async function resampleTo16k(float32, sampleRate) {
  const TARGET_SR = 16000;
  if (sampleRate === TARGET_SR) return float32;
  const duration = float32.length / sampleRate;
  const outLen = Math.ceil(duration * TARGET_SR);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = (i / TARGET_SR) * sampleRate;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(float32.length - 1, i0 + 1);
    const frac = srcIdx - i0;
    out[i] = float32[i0] * (1 - frac) + float32[i1] * frac;
  }
  return out;
}

module.exports = {
  FRAME_SIZE,
  VAD_THRESHOLD,
  SILENCE_TAIL_MS,
  vadChunkUtterances,
  resampleTo16k,
  rmsFromBuffer,
};