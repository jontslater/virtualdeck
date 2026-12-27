/**
 * Deterministic phrase → JARVIS tool mapping (no LLM). Runs after macro matching.
 */

const { stripLeadingWake, words } = require('./macro-voice');
const { utteranceIsNegated } = require('./voice-command-safety');
const { parsePlacementFromUtterance } = require('./scene-layout-presets');

const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
};

function parseSpokenNumber(token) {
  if (!token) return null;
  const w = token.toLowerCase();
  if (NUMBER_WORDS[w] !== undefined) return NUMBER_WORDS[w];
  if (/^\d+$/.test(w)) return parseInt(w, 10);
  if (w === 'a' || w === 'an') return 1;
  return null;
}

function extractMinutesSeconds(hay) {
  let minutes = 0;
  let seconds = 0;
  for (let i = 0; i < hay.length; i++) {
    const n = parseSpokenNumber(hay[i]);
    const next = hay[i + 1];
    if (n != null && next) {
      if (next.startsWith('minute')) minutes += n;
      else if (next.startsWith('second') || next === 'sec' || next === 'secs') seconds += n;
      else if (next === 'min') minutes += n;
    }
  }
  if (!minutes && !seconds) {
    const n = parseSpokenNumber(hay.find((t) => parseSpokenNumber(t) != null));
    if (n != null) minutes = n;
  }
  return minutes * 60 + seconds;
}

function joinRest(hay, startIdx) {
  return hay
    .slice(startIdx)
    .filter((w) => !['the', 'to', 'my', 'a', 'an', 'please', 'now'].includes(w))
    .join(' ')
    .trim();
}

/**
 * @param {string} utterance
 * @param {{ wakeNames?: string[], enabledTools?: string[] }} opts
 * @returns {{ matched: boolean, tool?: string, arguments?: object, summary?: string, reason?: string }}
 */
function matchVoiceCommandPattern(utterance, opts = {}) {
  if (utteranceIsNegated(utterance, opts)) {
    return { matched: false, reason: 'negated' };
  }

  const enabled = new Set((opts.enabledTools || []).map((t) => t.toLowerCase()));
  const allow = (tool) => !enabled.size || enabled.has(tool.toLowerCase());

  const hay = stripLeadingWake(words(utterance), opts.wakeNames || []);
  const text = hay.join(' ');
  if (!text) return { matched: false, reason: 'empty' };

  if (
    allow('mute_mic') &&
    (/\bmute\b/.test(text) && (/\bmic\b/.test(text) || /\bmicrophone\b/.test(text))) &&
    !/\bunmute\b/.test(text)
  ) {
    return { matched: true, tool: 'mute_mic', arguments: {}, summary: 'Muting your microphone.' };
  }

  if (
    allow('unmute_mic') &&
    (/\bunmute\b/.test(text) || /\bun\s*mute\b/.test(text)) &&
    (/\bmic\b/.test(text) || /\bmicrophone\b/.test(text))
  ) {
    return { matched: true, tool: 'unmute_mic', arguments: {}, summary: 'Unmuting your microphone.' };
  }

  if (allow('twitch_create_clip') && /\bclip\b/.test(text) && (/\bthat\b/.test(text) || /\bmake\b/.test(text) || /\bcreate\b/.test(text))) {
    return { matched: true, tool: 'twitch_create_clip', arguments: {}, summary: 'Creating a Twitch clip.' };
  }

  if (allow('meld_record_clip') && /\bclip\b/.test(text) && /\bmeld\b/.test(text)) {
    return { matched: true, tool: 'meld_record_clip', arguments: {}, summary: 'Recording a Meld clip.' };
  }

  const sceneIdx = hay.findIndex((w, i) =>
    (w === 'switch' || w === 'change' || w === 'go') &&
    (hay[i + 1] === 'to' || hay[i + 1] === 'scene' || w === 'go'),
  );
  if (allow('change_scene') && sceneIdx >= 0) {
    let start = sceneIdx;
    while (start < hay.length && ['switch', 'change', 'go', 'to', 'scene', 'the'].includes(hay[start])) start++;
    const sceneName = joinRest(hay, start);
    if (sceneName) {
      return {
        matched: true,
        tool: 'change_scene',
        arguments: { sceneName },
        summary: `Switching to scene ${sceneName}.`,
      };
    }
  }

  if (allow('change_scene') && /\bscene\b/.test(text)) {
    const i = hay.indexOf('scene');
    const sceneName = joinRest(hay, i + 1);
    if (sceneName) {
      return {
        matched: true,
        tool: 'change_scene',
        arguments: { sceneName },
        summary: `Switching to scene ${sceneName}.`,
      };
    }
  }

  if (allow('subathon_control')) {
    const addTime =
      (/\badd\b/.test(text) || /\bplus\b/.test(text)) &&
      (/\bminute\b/.test(text) || /\bsecond\b/.test(text) || /\btimer\b/.test(text) || /\bsubathon\b/.test(text));
    const removeTime = /\bremove\b/.test(text) || /\bsubtract\b/.test(text);
    if (addTime) {
      const sec = extractMinutesSeconds(hay);
      if (sec > 0) {
        return {
          matched: true,
          tool: 'subathon_control',
          arguments: { action: 'add_time', seconds: sec },
          summary: `Adding ${sec} seconds to the subathon timer.`,
        };
      }
    }
    if (removeTime) {
      const sec = extractMinutesSeconds(hay);
      if (sec > 0) {
        return {
          matched: true,
          tool: 'subathon_control',
          arguments: { action: 'remove_time', seconds: sec },
          summary: `Removing ${sec} seconds from the subathon timer.`,
        };
      }
    }
    if (/\bpause\b/.test(text) && /\bsubathon\b/.test(text)) {
      return {
        matched: true,
        tool: 'subathon_control',
        arguments: { action: 'pause' },
        summary: 'Pausing the subathon timer.',
      };
    }
    if (/\bresume\b/.test(text) && /\bsubathon\b/.test(text)) {
      return {
        matched: true,
        tool: 'subathon_control',
        arguments: { action: 'resume' },
        summary: 'Resuming the subathon timer.',
      };
    }
  }

  if (allow('twitch_start_commercial') && (/\bcommercial\b/.test(text) || /\brun ads\b/.test(text) || /\brun ad\b/.test(text))) {
    return {
      matched: true,
      tool: 'twitch_start_commercial',
      arguments: { length: 60 },
      summary: 'Starting a Twitch commercial.',
    };
  }

  if (allow('play_sound') && /\bplay\b/.test(text)) {
    const pi = hay.indexOf('play');
    const name = joinRest(hay, pi + 1);
    if (name) {
      return {
        matched: true,
        tool: 'play_sound',
        arguments: { name },
        summary: `Playing sound ${name}.`,
      };
    }
  }

  if (allow('set_scene_source_layout')) {
    const placement = parsePlacementFromUtterance(utterance);
    if (placement) {
      return {
        matched: true,
        tool: 'set_scene_source_layout',
        arguments: { preset: placement },
        summary: `Camera layout: ${placement.replace(/-/g, ' ')}.`,
      };
    }
  }

  if (allow('get_stream_status') && (text === 'am i live' || (/\bstream\b/.test(text) && /\bstatus\b/.test(text)))) {
    return {
      matched: true,
      tool: 'get_stream_status',
      arguments: {},
      summary: 'Checking stream status.',
    };
  }

  return { matched: false, reason: 'no pattern' };
}

module.exports = {
  matchVoiceCommandPattern,
};