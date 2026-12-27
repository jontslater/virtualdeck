/**
 * Host mic → VAD → Whisper → wake-word filter → host_voice events.
 */

import { EventEmitter } from 'events';
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import OpenAI from 'openai';
import { toFile } from 'openai/uploads';
import type { StreamEvent } from '@ai-streamer/shared';
import {
  copilotWakeRequired,
  getHostWakeNames,
  isWakeOnlyHostUtterance,
  stripWakePrefix,
  transcriptHasWakeWord,
} from '@ai-streamer/shared';

const SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 1600; // 100ms
const FRAME_MS = 100;

function envMs(name: string, fallback: number): number {
  const n = parseInt(process.env[name] || '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function framesFromMs(ms: number): number {
  return Math.max(1, Math.round(ms / FRAME_MS));
}

const MIN_SPEECH_FRAMES = framesFromMs(envMs('COPILOT_VAD_MIN_MS', 400));
const MAX_SPEECH_FRAMES = framesFromMs(envMs('COPILOT_VAD_MAX_MS', 30000));
const WAKE_ARM_MS = envMs('COPILOT_WAKE_ARM_MS', 20000);
const STALL_RESTART_MS = envMs('COPILOT_MIC_STALL_MS', 5000);
const SUPPRESS_CAPTURE_MAX_MS = envMs('COPILOT_SUPPRESS_MAX_MS', 90_000);

const GENERIC_DEVICE_TOKENS = new Set([
  'mic',
  'microphone',
  'audio',
  'input',
  'default',
  'device',
  'the',
  'a',
  'an',
]);
const VIRTUAL_CAPTURE =
  /voicemeeter|vb-audio|virtual|cable|stereo\s*mix|loopback|steam streaming|vtube/i;

function isMicNamedDevice(name: string): boolean {
  return /mic|microphone|headset/i.test(name);
}

function isVirtualCaptureDevice(name: string): boolean {
  return VIRTUAL_CAPTURE.test(name);
}

function deviceTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((token) => token && !GENERIC_DEVICE_TOKENS.has(token) && !/^\d+$/.test(token));
}

/**
 * Pick a DirectShow capture device. A saved name that Windows renamed
 * (for example "4- HyperX SoloCast" vs "HyperX QuadCast") must not be
 * opened anyway — ffmpeg fails and the wake-word listener never starts.
 */
export function pickCaptureDevice(configured: string, devices: string[]): string | null {
  const list = (devices || []).map((d) => String(d || '').trim()).filter(Boolean);
  const wanted = String(configured || '').trim();
  if (wanted) {
    const exact =
      list.find((d) => d === wanted) ||
      list.find((d) => d.toLowerCase() === wanted.toLowerCase());
    if (exact) return exact;
    const needle = wanted.toLowerCase();
    const contained = list.find((d) => d.toLowerCase().includes(needle));
    if (contained) return contained;
    const wantedTokens = deviceTokens(wanted);
    let best: { name: string; score: number } | null = null;
    for (const name of list) {
      const tokens = new Set(deviceTokens(name));
      const score = wantedTokens.reduce((n, token) => n + (tokens.has(token) ? 1 : 0), 0);
      if (score > 0 && (!best || score > best.score)) best = { name, score };
    }
    if (best) return best.name;
  }
  const micNamed = list.find((d) => isMicNamedDevice(d));
  if (micNamed) return micNamed;
  const nonVirtual = list.find((d) => !isVirtualCaptureDevice(d));
  if (nonVirtual) return nonVirtual;
  return list[0] ?? null;
}

export class HostVoiceListener extends EventEmitter {
  private openai: OpenAI | null = null;
  private proc: ChildProcess | null = null;
  private running = false;
  private wantRunning = false;
  private speaking = false;
  private speech: number[] = [];
  private silenceFrames = 0;
  private speechFrames = 0;
  private pcmCarry = Buffer.alloc(0);
  private transcribing = false;
  private transcribeStartedAt = 0;
  private rmsThreshold: number;
  private preferredDevice: string;
  private activeDevice: string | null = null;
  private armedUntil = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private watchdogTimer: NodeJS.Timeout | null = null;
  private lastPcmAt = 0;
  private suppressCapture = false;
  private suppressSince = 0;
  private pending: { samples: number[]; frames: number } | null = null;

  constructor(apiKey?: string, preferredDevice?: string) {
    super();
    if (apiKey && apiKey !== 'test-key-will-fail-on-actual-use') {
      this.openai = new OpenAI({ apiKey });
    }
    this.rmsThreshold = parseFloat(process.env.COPILOT_VAD_RMS || '0.018');
    this.preferredDevice = (preferredDevice || process.env.COPILOT_MIC_DEVICE || '').trim();
  }

  isRunning(): boolean {
    return this.running;
  }

  getPreferredDevice(): string {
    return this.preferredDevice || this.activeDevice || '';
  }

  getActiveDevice(): string | null {
    return this.activeDevice;
  }

  /** Ignore speaker playback in the mic so her own TTS does not steal the next wake word. */
  setSuppressCapture(on: boolean): void {
    this.suppressCapture = !!on;
    if (on) {
      this.suppressSince = Date.now();
      this.speaking = false;
      this.speech = [];
      this.speechFrames = 0;
      this.silenceFrames = 0;
    } else {
      this.suppressSince = 0;
    }
  }

  /** Release mic if TTS end events were missed (overlay / hung playback). */
  forceReleaseSuppressCapture(reason: string): void {
    if (!this.suppressCapture) return;
    console.warn(`🎤 Releasing suppressCapture (${reason})`);
    this.setSuppressCapture(false);
    this.extendWakeArm();
  }

  extendWakeArm(ms = WAKE_ARM_MS): void {
    this.armedUntil = Date.now() + ms;
  }

  async listDevices(): Promise<string[]> {
    return listDshowAudioDevices();
  }

  async setPreferredDevice(name: string): Promise<{ device: string; listening: boolean }> {
    const trimmed = String(name || '').trim();
    this.preferredDevice = trimmed;
    if (trimmed) {
      process.env.COPILOT_MIC_DEVICE = trimmed;
    }
    const wasRunning = this.wantRunning || this.running;
    if (wasRunning) {
      this.stop();
      await this.start();
    }
    return { device: this.getPreferredDevice(), listening: this.running };
  }

  async start(): Promise<void> {
    this.wantRunning = true;
    if (this.running) return;
    if (!this.openai) {
      console.warn('🎤 Copilot STT disabled: LLM_API_KEY missing (use POST /api/copilot/ask to test without a mic).');
      return;
    }
    if (process.platform !== 'win32') {
      console.warn('🎤 Copilot mic listener currently supports Windows (DirectShow) only.');
      return;
    }

    const device = await this.resolveMicDevice();
    if (!device) {
      console.warn('🎤 No capture device found. Set COPILOT_MIC_DEVICE or install ffmpeg with DirectShow.');
      return;
    }

    const ffmpegBin = resolveFfmpegBin();
    console.log(`🎤 Starting mic capture with ${ffmpegBin} (device: ${device})`);

    this.running = true;
    this.lastPcmAt = Date.now();
    this.proc = spawn(
      ffmpegBin,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'dshow',
        '-i',
        `audio=${device}`,
        '-ac',
        '1',
        '-ar',
        String(SAMPLE_RATE),
        '-f',
        's16le',
        'pipe:1',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    );

    this.proc.on('error', (err) => {
      console.warn('🎤 ffmpeg spawn failed:', err.message);
    });
    this.proc.stdout?.on('data', (chunk: Buffer) => this.onPcm(chunk));
    this.proc.stderr?.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf8').trim();
      if (msg) {
        console.warn('🎤 ffmpeg:', msg);
      }
    });
    this.proc.on('exit', (code) => {
      const shouldRestart = this.wantRunning;
      this.running = false;
      this.proc = null;
      if (code && code !== 0) {
        console.warn(`🎤 ffmpeg mic capture exited (${code})`);
      }
      if (shouldRestart) {
        this.scheduleRestart(1500);
      }
    });
    this.activeDevice = device;
    this.startWatchdog();
    console.log(`🎤 Copilot mic listener started (device: ${device})`);
  }

  stop(): void {
    this.wantRunning = false;
    this.running = false;
    this.clearTimers();
    if (this.proc && !this.proc.killed) {
      this.proc.kill();
    }
    this.proc = null;
    this.speaking = false;
    this.speech = [];
    this.pcmCarry = Buffer.alloc(0);
    this.pending = null;
    this.activeDevice = null;
    this.suppressCapture = false;
  }

  private startWatchdog(): void {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = setInterval(() => {
      if (!this.wantRunning) return;
      if (this.suppressCapture && this.suppressSince > 0 && Date.now() - this.suppressSince > SUPPRESS_CAPTURE_MAX_MS) {
        this.forceReleaseSuppressCapture('suppress_timeout');
      }
      if (
        this.transcribing &&
        this.transcribeStartedAt > 0 &&
        Date.now() - this.transcribeStartedAt > envMs('COPILOT_TRANSCRIBE_STUCK_MS', 45_000)
      ) {
        console.warn('🎤 Whisper transcribe watchdog — clearing stuck transcribing flag');
        this.transcribing = false;
        this.transcribeStartedAt = 0;
        this.pending = null;
      }
      if (Date.now() - this.lastPcmAt < STALL_RESTART_MS) return;
      console.warn('🎤 Mic capture stalled — restarting ffmpeg');
      this.lastPcmAt = Date.now();
      if (this.proc && !this.proc.killed) {
        this.proc.kill();
        return;
      }
      this.scheduleRestart(200);
    }, 2000);
  }

  private scheduleRestart(delayMs: number): void {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (this.wantRunning && !this.running) {
        void this.start();
      }
    }, delayMs);
  }

  private clearTimers(): void {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  /** Longer hangover as the utterance gets longer so "um" / breaths don't cut a question off. */
  private silenceFramesNeeded(): number {
    const shortMs = envMs('COPILOT_VAD_SILENCE_MS', 2000);
    if (this.speechFrames < 15) return framesFromMs(Math.min(shortMs, 1200));
    if (this.speechFrames < 40) return framesFromMs(shortMs);
    return framesFromMs(Math.max(shortMs, 2400));
  }

  private onPcm(chunk: Buffer): void {
    this.lastPcmAt = Date.now();
    this.pcmCarry = Buffer.concat([this.pcmCarry, chunk]);
    const frameBytes = FRAME_SAMPLES * 2;
    while (this.pcmCarry.length >= frameBytes) {
      const frame = this.pcmCarry.subarray(0, frameBytes);
      this.pcmCarry = this.pcmCarry.subarray(frameBytes);
      if (this.suppressCapture) {
        continue;
      }
      const rms = rmsS16(frame);
      if (rms >= this.rmsThreshold) {
        if (!this.speaking) {
          this.speaking = true;
          this.speech = [];
          this.speechFrames = 0;
          this.emit('vad', 'start');
        }
        this.silenceFrames = 0;
        this.pushFrame(frame);
        this.speechFrames += 1;
        if (this.speechFrames >= MAX_SPEECH_FRAMES) {
          void this.finishUtterance();
        }
      } else if (this.speaking) {
        this.silenceFrames += 1;
        this.pushFrame(frame);
        if (this.silenceFrames >= this.silenceFramesNeeded()) {
          void this.finishUtterance();
        }
      }
    }
  }

  private pushFrame(frame: Buffer): void {
    for (let i = 0; i < frame.length; i += 2) {
      this.speech.push(frame.readInt16LE(i));
    }
  }

  private async finishUtterance(): Promise<void> {
    const samples = this.speech;
    const frames = this.speechFrames;
    this.speaking = false;
    this.speech = [];
    this.speechFrames = 0;
    this.silenceFrames = 0;
    this.emit('vad', 'end');
    if (frames < MIN_SPEECH_FRAMES) {
      return;
    }
    if (this.transcribing) {
      this.pending = { samples, frames };
      console.log('🎤 Held overlapping speech until Whisper finished');
      return;
    }
    await this.transcribeUtterance(samples, frames);
    if (this.pending) {
      const next = this.pending;
      this.pending = null;
      if (next.frames >= MIN_SPEECH_FRAMES) {
        await this.transcribeUtterance(next.samples, next.frames);
      }
    }
  }

  private async transcribeUtterance(samples: number[], frames: number): Promise<void> {
    this.transcribing = true;
    this.transcribeStartedAt = Date.now();
    try {
      const wav = pcmToWav(samples, SAMPLE_RATE);
      const file = await toFile(wav, 'utterance.wav');
      const result = await this.openai!.audio.transcriptions.create({
        file,
        model: process.env.COPILOT_STT_MODEL || 'whisper-1',
      });
      const raw = (result.text || '').trim();
      if (!raw) return;
      const armed = Date.now() < this.armedUntil;
      const needsWake = copilotWakeRequired() && !armed;
      if (needsWake && !transcriptHasWakeWord(raw)) {
        console.log(`🎤 Ignored (no wake word): "${raw}"`);
        this.emit('ignored', { text: raw, reason: 'no_wake_word' });
        return;
      }
      const command = stripWakePrefix(raw);
      if (!command || isWakeOnlyHostUtterance(command)) {
        this.armedUntil = Date.now() + WAKE_ARM_MS;
        console.log(`🎤 Wake only: "${raw}" — listening for the ask`);
        const event = this.toEvent('', raw);
        event.meta = { ...event.meta, wakeOnly: true };
        this.emit('utterance', event);
        return;
      }
      this.armedUntil = Date.now() + WAKE_ARM_MS;
      console.log(`🎤 Host voice: "${command}" (raw: "${raw}")`);
      const event = this.toEvent(command, raw);
      this.emit('utterance', event);
    } catch (err: any) {
      console.warn('🎤 Transcription failed:', err?.message || err);
    } finally {
      this.transcribing = false;
      this.transcribeStartedAt = 0;
    }
  }

  toEvent(command: string, rawTranscript: string): StreamEvent {
    return {
      id: `host-voice-${Date.now()}`,
      source: 'host_mic',
      type: 'host_voice',
      timestamp: Date.now(),
      priority: 0,
      message: command,
      user: {
        name: 'host',
        displayName: 'Host',
      },
      meta: {
        hostVoice: true,
        bypassSpeakCooldown: true,
        rawTranscript,
        wakeNames: getHostWakeNames(),
      },
    };
  }

  private async resolveMicDevice(): Promise<string | null> {
    const configured = (this.preferredDevice || process.env.COPILOT_MIC_DEVICE || '').trim();
    const devices = await listDshowAudioDevices();
    if (devices.length) {
      console.log(`🎤 Capture devices: ${devices.join(' | ')}`);
    }
    const device = pickCaptureDevice(configured, devices);
    if (configured && device && device !== configured) {
      console.warn(`🎤 Preferred mic "${configured}" is not available; using "${device}"`);
    }
    return device;
  }
}

export { listDshowAudioDevices };

function resolveFfmpegBin(): string {
  const sibling = process.env.TTS_FFPLAY_PATH
    ? path.join(path.dirname(process.env.TTS_FFPLAY_PATH), process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
    : '';
  const candidates = [process.env.FFMPEG_PATH, process.env.FFMPEG_BIN, sibling].filter(Boolean) as string[];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
}

function rmsS16(frame: Buffer): number {
  let sum = 0;
  const n = frame.length / 2;
  for (let i = 0; i < frame.length; i += 2) {
    const s = frame.readInt16LE(i) / 32768;
    sum += s * s;
  }
  return Math.sqrt(sum / Math.max(1, n));
}

function pcmToWav(samples: number[], sampleRate: number): Buffer {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    buf.writeInt16LE(samples[i], 44 + i * 2);
  }
  return buf;
}

async function listDshowAudioDevices(): Promise<string[]> {
  return new Promise((resolve) => {
    const proc = spawn(resolveFfmpegBin(), ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], {
      windowsHide: true,
    });
    let err = '';
    proc.stderr.on('data', (c: Buffer) => {
      err += c.toString('utf8');
    });
    proc.on('close', () => {
      const names: string[] = [];
      for (const line of err.split(/\r?\n/)) {
        const m = line.match(/"([^"]+)"\s+\(audio\)/i) || line.match(/\[dshow[^\]]*\]\s+"([^"]+)"/);
        if (m && m[1] && !names.includes(m[1])) {
          names.push(m[1]);
        }
      }
      resolve(names);
    });
    proc.on('error', () => resolve([]));
  });
}
