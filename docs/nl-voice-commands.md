# Natural-language voice commands

VirtualDeck interprets spoken requests after deterministic **saved-macro** matching. Raven calls `POST /api/ai/trigger-macro` with the transcript; the host runs `run_voice_command`, which:

1. Matches enabled macro trigger phrases (unchanged)
2. Runs pattern rules (mute, scenes, clips, subathon, **camera layout**, etc.)
3. Optionally calls a small JSON LLM pass (BYOK) when patterns do not match
4. Asks for confirmation on risky public actions unless disabled

`mute_mic`, `unmute_mic`, and `set_volume` target the **microphone (or desktop audio) input in the connected streaming app** (OBS or Streamlabs Desktop). Meld Studio is not supported for mixer control yet; those tools return a clear error instead of faking success.

## Settings (`raven.env` / AI Audio panel)

| Key | Purpose |
|-----|---------|
| `VOICE_ACTIVATION_MODE` | `wake`, `ptt`, or `both` — VirtualDeck gates `trigger-macro` / `run_voice_command` |
| `VOICE_PTT_HOTKEY` | Default `Ctrl+Shift+Space` — while held, VirtualDeck calls Raven `POST /api/copilot/wake-arm` so Whisper transcripts reach the bridge without a wake word; also opens a short VirtualDeck accept window after release (~2.5s) for late transcripts |
| `VOICE_NL_COMMANDS_ENABLED` | Master switch for NL layer after macros |
| `VD_CAMERA_SOURCE_NAME` | Webcam/layer name when auto-detect is ambiguous |
| `VD_MIC_SOURCE_NAME` | Microphone **audio** input in OBS/Streamlabs when auto-detect is ambiguous (independent of camera video source) |
| `VOICE_CONFIRM_RISKY_ACTIONS` | Confirm chat, Discord, raids, ads |
| `VOICE_COMMAND_LLM_MODEL` | Override cheap model (default mini/haiku tier) |

## Macros and buttons

**Macros are unchanged** — hotkeys, deck flows, and voice trigger phrases still run saved step lists first.

Allowlisted **macro steps** include `set_scene_source_layout`, `mute_mic`, `unmute_mic`, and `set_volume`, so deck buttons and hotkeys can change camera layout or streaming-app mic volume without voice.

Push-to-talk does **not** start a separate microphone capture in VirtualDeck; Raven’s copilot listener must already be running (Windows DirectShow + LLM API key). If an older Raven build lacks `/api/copilot/wake-arm`, hold-to-talk only filters transcripts that Raven already forwarded (wake word still required upstream).

## External AI

The existing localhost JARVIS API (`http://127.0.0.1:8091/jarvis/tools`) lists and invokes the same tools with `.vd-auth-token` auth.