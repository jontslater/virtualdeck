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

const COMMAND_LEAD_INS = new Set([
  'please',
  'can',
  'you',
  'could',
  'would',
  'will',
  'go',
  'ahead',
  'and',
  'kindly',
  'just',
]);

/** Determiners / context that turn "play" into narration, not a sound command. */
const PLAY_BLOCKED_PREV_WORD = new Set([
  'that',
  'a',
  'an',
  'the',
  'what',
  'nice',
  'good',
  'great',
  'sick',
  'insane',
  'crazy',
  'big',
  'last',
  'previous',
  'this',
  'my',
  'your',
  'their',
  'another',
  'every',
  'such',
  'same',
  'some',
]);

function isCommandVerbAt(hay, verb, idx) {
  if (idx < 0 || hay[idx] !== verb) return false;
  if (idx > 0 && PLAY_BLOCKED_PREV_WORD.has(hay[idx - 1])) return false;
  const before = hay.slice(0, idx);
  if (!before.length) return true;
  let i = 0;
  while (i < before.length && COMMAND_LEAD_INS.has(before[i])) i += 1;
  return i === before.length;
}

function findCommandVerb(hay, verb) {
  for (let i = 0; i < hay.length; i += 1) {
    if (isCommandVerbAt(hay, verb, i)) return i;
  }
  return -1;
}

function parseDurationToken(token) {
  if (!token) return null;
  const w = token.toLowerCase();
  const secSuffix = /^(\d+)s$/.exec(w);
  if (secSuffix) return parseInt(secSuffix[1], 10);
  return parseSpokenNumber(w);
}

function extractCommercialDurationSeconds(hay) {
  let minutes = 0;
  let seconds = 0;
  for (let i = 0; i < hay.length; i += 1) {
    const n = parseDurationToken(hay[i]);
    const next = hay[i + 1];
    if (n != null && next) {
      if (next.startsWith('minute') || next === 'min' || next === 'mins') minutes += n;
      else if (next.startsWith('second') || next === 'sec' || next === 'secs') seconds += n;
    } else if (n != null && /^\d+s$/.test(hay[i].toLowerCase())) {
      seconds += n;
    }
  }
  const forIdx = hay.indexOf('for');
  if (forIdx >= 0) {
    const tail = hay.slice(forIdx + 1);
    let m = 0;
    let s = 0;
    for (let i = 0; i < tail.length; i += 1) {
      const n = parseDurationToken(tail[i]);
      const next = tail[i + 1];
      if (n != null && next) {
        if (next.startsWith('minute') || next === 'min' || next === 'mins') m += n;
        else if (next.startsWith('second') || next === 'sec' || next === 'secs') s += n;
      }
    }
    if (m || s) return m * 60 + s;
  }
  const total = minutes * 60 + seconds;
  if (total > 0) return total;
  const lone = hay.map((t) => parseDurationToken(t)).find((n) => n != null);
  return lone != null ? lone : 0;
}

function clampTwitchCommercialLength(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return 60;
  return Math.min(180, Math.max(30, Math.round(sec)));
}

function utteranceRequestsCommercial(text) {
  if (/\bcommercial\b/.test(text)) return true;
  if (/\brun\s+ads?\b/.test(text)) return true;
  if (/\b(run|start|roll)\b/.test(text) && /\bad\b/.test(text)) return true;
  return false;
}

function soundNameAfterHit(hay, hitIdx) {
  let start = hitIdx + 1;
  if (hay[start] === 'the') start += 1;
  const slice = hay.slice(start);
  if (slice.length && slice[slice.length - 1] === 'sound') slice.pop();
  return joinRest(slice, 0);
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

  if (allow('twitch_start_commercial') && utteranceRequestsCommercial(text)) {
    const parsed = extractCommercialDurationSeconds(hay);
    const length = clampTwitchCommercialLength(parsed || 60);
    return {
      matched: true,
      tool: 'twitch_start_commercial',
      arguments: { length },
      summary: `Starting a ${length}-second Twitch commercial.`,
    };
  }

  if (allow('play_sound')) {
    const pi = findCommandVerb(hay, 'play');
    if (pi >= 0) {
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
    const hi = findCommandVerb(hay, 'hit');
    if (hi >= 0) {
      const hitName = soundNameAfterHit(hay, hi);
      if (hitName) {
        return {
          matched: true,
          tool: 'play_sound',
          arguments: { name: hitName },
          summary: `Playing sound ${hitName}.`,
        };
      }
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