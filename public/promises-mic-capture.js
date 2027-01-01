/**
 * Hidden window: streamer mic only (getUserMedia audio). VAD gates PCM chunks → main → local Whisper.
 * No network; does not capture desktop/stream audio.
 */
(async function () {
  const api = window.promisesMicAPI;
  if (!api) return;

  let stream = null;
  let ctx = null;
  let source = null;
  let activeCapture = false;
  let config = { deviceId: '', active: false };
  let sessionStartedAt = null;
  const TARGET_SR = 16000;
  const CHUNK_MS = 4000;
  const VAD_THRESHOLD = 0.018;

  let speechBuffer = [];
  let inSpeech = false;
  let lastActive = 0;

  function rmsFromBuffer(buf) {
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      sum += v * v;
    }
    return Math.sqrt(sum / buf.length);
  }

  async function resampleTo16k(float32, sampleRate) {
    if (sampleRate === TARGET_SR) return float32;
    const duration = float32.length / sampleRate;
    const off = new OfflineAudioContext(1, Math.ceil(duration * TARGET_SR), TARGET_SR);
    const buffer = off.createBuffer(1, float32.length, sampleRate);
    buffer.copyToChannel(float32, 0);
    const src = off.createBufferSource();
    src.buffer = buffer;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  }

  async function flushSpeech() {
    if (!speechBuffer.length) return;
    const merged = mergeFloat32(speechBuffer);
    speechBuffer = [];
    if (!ctx) return;
    const audio16k = await resampleTo16k(merged, ctx.sampleRate);
    const streamOffsetMs = sessionStartedAt ? Date.now() - sessionStartedAt : null;
    api.sendChunk({
      samples: Array.from(audio16k),
      t: Date.now(),
      streamOffsetMs,
    });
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

  function stopTracks() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
    source = null;
    activeCapture = false;
  }

  async function startCapture() {
    stopTracks();
    if (!config.active) return;
    sessionStartedAt = Date.now();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: config.deviceId ? { deviceId: { exact: config.deviceId } } : true,
        video: false,
      });
      ctx = new AudioContext();
      source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      source.connect(processor);
      processor.connect(ctx.destination);
      processor.onaudioprocess = (ev) => {
        if (!config.active) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        const rms = rmsFromBuffer(copy);
        const now = Date.now();
        if (rms >= VAD_THRESHOLD) {
          inSpeech = true;
          lastActive = now;
          speechBuffer.push(copy);
        } else if (inSpeech && now - lastActive > 600) {
          inSpeech = false;
          void flushSpeech();
        }
      };
      activeCapture = true;
    } catch (err) {
      console.warn('[promises-mic] capture failed', err);
    }
  }

  api.onConfig((cfg) => {
    config = cfg || { active: false, deviceId: '' };
    if (config.active && !activeCapture) void startCapture();
    if (!config.active) stopTracks();
  });

  api.ready();
})();