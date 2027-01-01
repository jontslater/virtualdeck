'use strict';

const fs = require('fs');

/**
 * Decode PCM WAV (16-bit mono/stereo) to Float32 mono -1..1.
 * @param {string|Buffer} input
 */
function decodeWavToMonoFloat32(input) {
  const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input);
  if (buf.toString('ascii', 0, 4) !== 'RIFF') {
    throw new Error('Not a RIFF WAV file');
  }
  const sampleRate = buf.readUInt32LE(24);
  const numChannels = buf.readUInt16LE(22);
  const bitsPerSample = buf.readUInt16LE(34);
  if (bitsPerSample !== 16) throw new Error(`Unsupported WAV bits: ${bitsPerSample}`);

  let dataOffset = 12;
  while dataOffset < buf.length - 8) {
    const id = buf.toString('ascii', dataOffset, dataOffset + 4);
    const size = buf.readUInt32LE(dataOffset + 4);
    if (id === 'data') {
      dataOffset += 8;
      const dataEnd = dataOffset + size;
      const sampleCount = Math.floor((dataEnd - dataOffset) / 2 / numChannels);
      const mono = new Float32Array(sampleCount);
      let idx = 0;
      for (let i = 0; i < sampleCount; i++) {
        let sum = 0;
        for (let ch = 0; ch < numChannels; ch++) {
          const s = buf.readInt16LE(dataOffset + (i * numChannels + ch) * 2);
          sum += s / 32768;
        }
        mono[idx++] = sum / numChannels;
      }
      return { samples: mono, sampleRate };
    }
    dataOffset += 8 + size;
  }
  throw new Error('WAV data chunk not found');
}

module.exports = { decodeWavToMonoFloat32 };