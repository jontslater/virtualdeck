'use strict';

/**
 * Rolling voice-activity estimate from RMS samples (0–1 normalized).
 * Used for reminder "talking" condition — local Web Audio in a hidden window;
 * no cloud STT. Raven STT in this repo is wake-word / copilot via Raven sidecar,
 * not exposed as a continuous talk-time metric for VirtualDeck.
 */

function createTalkTimeTracker(windowMs) {
  const samples = [];
  const ms = Math.max(60_000, Number(windowMs) || 300_000);

  function prune(now) {
    const cutoff = now - ms;
    while (samples.length && samples[0].t < cutoff) samples.shift();
  }

  function addSample(rms, isActive, now = Date.now()) {
    prune(now);
    samples.push({ t: now, rms: Number(rms) || 0, active: !!isActive });
  }

  function talkPercent() {
    const now = Date.now();
    prune(now);
    if (!samples.length) return 0;
    const activeCount = samples.filter((s) => s.active).length;
    return (activeCount / samples.length) * 100;
  }

  function averageRms() {
    const now = Date.now();
    prune(now);
    if (!samples.length) return 0;
    const sum = samples.reduce((a, s) => a + s.rms, 0);
    return sum / samples.length;
  }

  function isBelowTalkThreshold(minTalkPercent) {
    return talkPercent() < Number(minTalkPercent);
  }

  return { addSample, talkPercent, averageRms, isBelowTalkThreshold };
}

function rmsToActive(rms, threshold) {
  return Number(rms) >= Number(threshold);
}

module.exports = { createTalkTimeTracker, rmsToActive };