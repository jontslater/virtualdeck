'use strict';

/**
 * Windows global hold-to-talk via GetAsyncKeyState polling (no extra native npm deps).
 */

const { spawn } = require('child_process');
const { parseAccelerator } = require('../public/macro-hotkeys');

const NAMED_VK = {
  Space: 0x20,
  Tab: 0x09,
  Enter: 0x0d,
  Escape: 0x1b,
  Backspace: 0x08,
  Delete: 0x2e,
  Insert: 0x2d,
  Home: 0x24,
  End: 0x23,
  PageUp: 0x21,
  PageDown: 0x22,
  Up: 0x26,
  Down: 0x28,
  Left: 0x25,
  Right: 0x27,
  Plus: 0xbb,
  PrintScreen: 0x2c,
};

function vkFromKeyToken(token) {
  if (!token) return null;
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(token)) {
    return 0x70 + (parseInt(token.slice(1), 10) - 1);
  }
  const numpad = /^num([0-9])$/i.exec(token);
  if (numpad) return 0x60 + parseInt(numpad[1], 10);
  if (/^[A-Z]$/.test(token)) return token.charCodeAt(0);
  if (/^[0-9]$/.test(token)) return token.charCodeAt(0);
  return NAMED_VK[token] || null;
}

function acceleratorToSpec(accel) {
  const parsed = parseAccelerator(accel);
  if (!parsed.valid) return { ok: false, error: parsed.errors.join('; ') };
  const parts = parsed.accelerator.split('+');
  const mods = { ctrl: false, alt: false, shift: false, super: false };
  let key = null;
  for (const part of parts) {
    if (part === 'Ctrl') mods.ctrl = true;
    else if (part === 'Alt') mods.alt = true;
    else if (part === 'Shift') mods.shift = true;
    else if (part === 'Super') mods.super = true;
    else key = vkFromKeyToken(part);
  }
  if (key == null) return { ok: false, error: `Unsupported PTT key in ${accel}` };
  return { ok: true, key, ...mods };
}

function createWindowsPttBackend({ log = console } = {}) {
  if (process.platform !== 'win32') {
    return {
      start() {
        log.warn('[VoicePTT] Hold-to-talk backend is only available on Windows');
      },
      stop() {},
    };
  }

  let child = null;
  let lastDown = false;

  const loopScript = (spec) => `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class VkState {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  public static bool Down(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }
}
"@;
$key = ${spec.key}
$wantCtrl = ${spec.ctrl ? '$true' : '$false'}
$wantAlt = ${spec.alt ? '$true' : '$false'}
$wantShift = ${spec.shift ? '$true' : '$false'}
$wantSuper = ${spec.super ? '$true' : '$false'}
function IsDown() {
  if (-not [VkState]::Down($key)) { return $false }
  if ($wantCtrl -and -not [VkState]::Down(0x11)) { return $false }
  if ($wantAlt -and -not [VkState]::Down(0x12)) { return $false }
  if ($wantShift -and -not [VkState]::Down(0x10)) { return $false }
  if ($wantSuper -and -not ([VkState]::Down(0x5B) -or [VkState]::Down(0x5C))) { return $false }
  return $true
}
$prev = $false
while ($true) {
  $cur = IsDown
  if ($cur -ne $prev) { Write-Output $(if ($cur) { 'down' } else { 'up' }) }
  $prev = $cur
  Start-Sleep -Milliseconds 35
}
`;

  return {
    start(accel, { onDown, onUp }) {
      this.stop();
      const spec = acceleratorToSpec(accel);
      if (!spec.ok) {
        log.warn('[VoicePTT]', spec.error);
        return;
      }
      lastDown = false;
      child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', loopScript(spec)],
        { windowsHide: true },
      );
      child.stdout.on('data', (chunk) => {
        const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
        for (const line of lines) {
          if (line === 'down' && !lastDown) {
            lastDown = true;
            if (onDown) onDown();
          } else if (line === 'up' && lastDown) {
            lastDown = false;
            if (onUp) onUp();
          }
        }
      });
      child.on('exit', () => {
        if (lastDown && onUp) onUp();
        lastDown = false;
        child = null;
      });
    },
    stop() {
      if (child) {
        try {
          child.kill();
        } catch (_) {
          /* ignore */
        }
        child = null;
      }
      lastDown = false;
    },
  };
}

module.exports = { createWindowsPttBackend, acceleratorToSpec };