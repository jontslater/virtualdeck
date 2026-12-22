/**
 * AI Status API
 * 
 * HTTP API endpoint to expose AI status (idle, listening, thinking, speaking)
 * and manage simplified AI mode surface (CHAT, STORY).
 */

import * as http from 'http';
import type { AIStatusManager } from './ai-status-manager';
import type { Director } from '@ai-streamer/director';
import type { StreamMode } from '@ai-streamer/shared';
import { isUwUModeEnabled } from '@ai-streamer/shared';

export interface RavenPowerApi {
  isEnabled: () => boolean;
  getState: () => { enabled: boolean; updatedAt: number };
  enable: (reason?: string) => { enabled: boolean; updatedAt: number };
  disable: (options?: { exitProcess?: boolean; reason?: string }) => { enabled: boolean; updatedAt: number };
}

export interface CopilotMicApi {
  listDevices: () => Promise<string[]>;
  getDevice: () => string;
  isListening: () => boolean;
  setDevice: (name: string) => Promise<{ device: string; listening: boolean }>;
}

export interface AudioOutputApi {
  listDevices: () => Promise<string[]>;
  getDevice: () => string;
  setDevice: (name: string) => Promise<{ device: string }>;
}

function toSurfaceMode(mode: string): 'CHAT' | 'STORY' | 'COPILOT' {
  if (mode === 'STORYTIME') return 'STORY';
  if (mode === 'COPILOT') return 'COPILOT';
  return 'CHAT';
}

const INTERNAL_MODES: StreamMode[] = [
  'JUST_CHATTING',
  'CHILL',
  'HYPE',
  'QA',
  'STORYTIME',
  ...(isUwUModeEnabled() ? (['UWU'] as StreamMode[]) : []),
  'DND',
  'AFK',
  'SAFE',
  'MUTED',
  'COPILOT',
];

function toInternalMode(mode?: string): StreamMode | null {
  const m = (mode || '').toUpperCase().trim();
  if (m === 'CHAT') return 'JUST_CHATTING';
  if (m === 'STORY') return 'STORYTIME';
  if ((INTERNAL_MODES as string[]).includes(m)) {
    return m as StreamMode;
  }
  return null;
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8').trim();
        resolve((raw ? JSON.parse(raw) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

export function createAIStatusAPI(
  statusManager: AIStatusManager,
  director?: Director,
  port: number = 3001,
  copilotMic?: CopilotMicApi,
  audioOutput?: AudioOutputApi,
  ravenPower?: RavenPowerApi,
): http.Server {
  const server = http.createServer(async (req, res) => {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    // The VirtualDeck dashboard runs on a different origin/port (e.g. :8080),
    // so browsers will preflight POST requests. We must explicitly allow POST here.
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    // Handle OPTIONS preflight
    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    const powerPath = urlPath(req.url);
    if ((powerPath === '/api/ai/enabled' || powerPath === '/api/ai/power') && req.method === 'GET') {
      const state = ravenPower?.getState() ?? { enabled: true, updatedAt: 0 };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, enabled: state.enabled, updatedAt: state.updatedAt }));
      return;
    }

    if ((powerPath === '/api/ai/enabled' || powerPath === '/api/ai/power') && req.method === 'POST') {
      try {
        if (!ravenPower) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Raven power API not available' }));
          return;
        }
        const body = await readJsonBody<{
          enabled?: boolean;
          on?: boolean;
          power?: string;
          stopSidecar?: boolean;
          shutdown?: boolean;
          keepProcessAlive?: boolean;
          reason?: string;
        }>(req);
        let enabled = true;
        if (typeof body.enabled === 'boolean') enabled = body.enabled;
        else if (typeof body.on === 'boolean') enabled = body.on;
        else if (body.power === 'off') enabled = false;

        const state = enabled
          ? ravenPower.enable(body.reason || 'api')
          : ravenPower.disable({
              exitProcess: body.keepProcessAlive !== true,
              reason: body.reason || 'api',
            });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, enabled: state.enabled, updatedAt: state.updatedAt }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to set Raven power state' }));
      }
      return;
    }

    // GET /api/ai/status - Get current AI status
    if (req.url === '/api/ai/status' && req.method === 'GET') {
      try {
        const status = statusManager.getStatus();
        (status as any).ravenEnabled = ravenPower?.isEnabled() ?? true;
        
        // Include current mode from director if available
        if (director) {
          const directorState = director.getState();
          status.currentMode = toSurfaceMode(directorState.mode);
          (status as any).internalMode = directorState.mode;
        }
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(status));
      } catch (err: any) {
        console.error('❌ Error in /api/ai/status:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message || 'Failed to get status' }));
      }
      return;
    }

    // GET /api/ai/mode - Get current mode
    if (req.url === '/api/ai/mode' && req.method === 'GET') {
      try {
        if (!director) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Director not available' }));
          return;
        }
        
        const state = director.getState();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ mode: toSurfaceMode(state.mode), internalMode: state.mode }));
      } catch (err: any) {
        console.error('❌ Error in /api/ai/mode:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message || 'Failed to get mode' }));
      }
      return;
    }

    // POST /api/ai/mode - Set mode
    if (req.url === '/api/ai/mode' && req.method === 'POST') {
      try {
        if (!director) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Director not available' }));
          return;
        }
        
        const body = await readJsonBody<{ mode?: string }>(req);
        const requestedMode = body.mode?.toUpperCase();
        
        if (!requestedMode) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing required field: mode' }));
          return;
        }
        
        const internalMode = toInternalMode(requestedMode);
        if (!internalMode) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid mode. Must be CHAT, STORY, COPILOT, or an internal StreamMode' }));
          return;
        }
        
        director.setMode(internalMode as any);
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, mode: toSurfaceMode(internalMode), internalMode }));
      } catch (err: any) {
        console.error('❌ Error in /api/ai/mode:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message || 'Failed to set mode' }));
      }
      return;
    }

    if (urlPath(req.url) === '/api/copilot/mic' && req.method === 'GET') {
      try {
        if (!copilotMic) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Copilot mic API not available' }));
          return;
        }
        const devices = await copilotMic.listDevices();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          devices,
          selected: copilotMic.getDevice(),
          listening: copilotMic.isListening(),
        }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to list mics' }));
      }
      return;
    }

    if (urlPath(req.url) === '/api/audio/output' && req.method === 'GET') {
      try {
        if (!audioOutput) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Audio output API not available' }));
          return;
        }
        const devices = await audioOutput.listDevices();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          devices,
          selected: audioOutput.getDevice(),
        }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to list speakers' }));
      }
      return;
    }

    if (urlPath(req.url) === '/api/audio/output' && req.method === 'POST') {
      try {
        if (!audioOutput) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Audio output API not available' }));
          return;
        }
        const body = await readJsonBody<{ device?: string; output?: string }>(req);
        const device = String(body.device || body.output || '').trim();
        const result = await audioOutput.setDevice(device);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to set speaker' }));
      }
      return;
    }

    if (urlPath(req.url) === '/api/copilot/mic' && req.method === 'POST') {
      try {
        if (!copilotMic) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Copilot mic API not available' }));
          return;
        }
        const body = await readJsonBody<{ device?: string; mic?: string }>(req);
        const device = String(body.device || body.mic || '').trim();
        if (!device) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing device' }));
          return;
        }
        const result = await copilotMic.setDevice(device);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || 'Failed to set mic' }));
      }
      return;
    }

    // 404 for unknown routes
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(port, () => {
    console.log(`✅ AI Status API listening on http://localhost:${port}`);
    console.log(`   - GET  http://localhost:${port}/api/ai/status`);
    console.log(`   - GET  http://localhost:${port}/api/ai/mode`);
    console.log(`   - POST http://localhost:${port}/api/ai/mode`);
    console.log(`   - GET  http://localhost:${port}/api/ai/enabled`);
    console.log(`   - POST http://localhost:${port}/api/ai/enabled`);
    console.log(`   - GET  http://localhost:${port}/api/copilot/mic`);
    console.log(`   - POST http://localhost:${port}/api/copilot/mic`);
    console.log(`   - GET  http://localhost:${port}/api/audio/output`);
    console.log(`   - POST http://localhost:${port}/api/audio/output`);
  });

  return server;
}

function urlPath(raw?: string): string {
  return String(raw || '/').split('?')[0];
}
