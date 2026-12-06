/**
 * Hidden window: captures mic RMS via Web Audio API and forwards samples to main.
 * No audio leaves the machine; used for reminder "low talk time" detection only.
 */
(async function () {
  const api = window.popoutAPI;
  if (!api) return;

  let stream = null;
  let analyser = null;
  let ctx = null;
  let cfg = null;

  async function loadCfg() {
    try {
      cfg = await api.getConfig();
    } catch {
      cfg = null;
    }
  }

  function rmsFromAnalyser() {
    if (!analyser) return 0;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / data.length);
  }

  async function start() {
    await loadCfg();
    const rem = cfg && cfg.entries && cfg.entries.find((e) => e.id === 'reminders');
    const c = (rem && rem.customization) || {};
    const deviceId = c.micDeviceId || undefined;
    const threshold = typeof c.vadThreshold === 'number' ? c.vadThreshold : 0.018;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        video: false,
      });
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
    } catch (err) {
      console.warn('[mic-monitor] getUserMedia failed', err);
      return;
    }

    setInterval(() => {
      const rms = rmsFromAnalyser();
      const active = rms >= threshold;
      api.sendMicSample({ rms, active, t: Date.now() });
    }, 500);
  }

  api.onPopoutsConfigChanged(() => {
    void loadCfg();
  });

  void start();
})();