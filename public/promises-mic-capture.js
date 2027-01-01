/**
 * Hidden window: streamer mic only (getUserMedia audio). VAD gates PCM chunks → main → local Whisper.
 * Test hook: injectWavPath replays a WAV through the same VAD path (no getUserMedia).
 */
(async function () {
  const api = window.promisesMicAPI;
  if (!api) return;

  const TARGET_SR = 16000;
  const VAD_THRESHOLD = 0.018;
  const FRAME_SIZE = 4096;
  const SILENCE_TAIL_MS = 600;

  let stream = null;
  let ctx = null;
  let activeCapture = false;
  let config = { deviceId: '', active: false, injectWavPath: '' };
  let sessionStartedAt = null;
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

  async function sendUtterance(merged, sampleRate) {
    if (!ctx && sampleRate) {
      /* inject mode */
    }
    const audio16k = await resampleTo16k(merged, sampleRate || (ctx && ctx.sampleRate) || TARGET_SR);
    const streamOffsetMs = sessionStartedAt ? Date.now() - sessionStartedAt : null;
    api.sendChunk({
      samples: Array.from(audio16k),
      t: Date.now(),
      streamOffsetMs,
    });
  }

  async function flushSpeech() {
    if (!speechBuffer.length) return;
    const merged = mergeFloat32(speechBuffer);
    speechBuffer = [];
    await sendUtterance(merged, ctx ? ctx.sampleRate : TARGET_SR);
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
    activeCapture = false;
  }

  async function runVadOnChannel(channelData, sampleRate) {
    sessionStartedAt = Date.now();
    speechBuffer = [];
    inSpeech = false;
    lastActive = sessionStartedAt;
    for (let offset = 0; offset < channelData.length; offset += FRAME_SIZE) {
      if (!config.active) break;
      const end = Math.min(offset + FRAME_SIZE, channelData.length);
      const frame = channelData.subarray(offset, end);
      const copy = new Float32Array(frame.length);
      copy.set(frame);
      const rms = rmsFromBuffer(copy);
      const sampleMs = (offset / sampleRate) * 1000;
      const wallNow = sessionStartedAt + sampleMs;
      if (rms >= VAD_THRESHOLD) {
        inSpeech = true;
        lastActive = wallNow;
        speechBuffer.push(copy);
      } else if (inSpeech && wallNow - lastActive > SILENCE_TAIL_MS) {
        inSpeech = false;
        await flushSpeech();
      }
    }
    if (speechBuffer.length) {
      await sendUtterance(mergeFloat32(speechBuffer), sampleRate);
      speechBuffer = [];
    }
    api.injectDone({ ok: true, mode: 'wav' });
  }

  async function startInjectCapture() {
    stopTracks();
    if (!config.active || !config.injectWavPath) return;
    if (!api.getInjectWav) return;
    const res = await api.getInjectWav();
    if (!res || !res.ok) {
      api.injectDone({ ok: false, error: res && res.error });
      return;
    }
    const raw = res.data;
    const ab =
      raw instanceof ArrayBuffer
        ? raw
        : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    ctx = new AudioContext();
    const audioBuffer = await ctx.decodeAudioData(ab);
    const channel = audioBuffer.getChannelData(0);
    activeCapture = true;
    await runVadOnChannel(channel, audioBuffer.sampleRate);
    stopTracks();
  }

  async function startCapture() {
    stopTracks();
    if (!config.active) return;
    if (config.injectWavPath) {
      await startInjectCapture();
      return;
    }
    sessionStartedAt = Date.now();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: config.deviceId ? { deviceId: { exact: config.deviceId } } : true,
        video: false,
      });
      ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(FRAME_SIZE, 1, 1);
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
        } else if (inSpeech && now - lastActive > SILENCE_TAIL_MS) {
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
    config = cfg || { active: false, deviceId: '', injectWavPath: '' };
    if (config.active && !activeCapture) void startCapture();
    if (!config.active) stopTracks();
  });

  api.ready();
})();