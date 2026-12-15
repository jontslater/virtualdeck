/**
 * Subathon reward rules: LLM prompts, parsing, and mapping to subathon config.
 */

const { TIER_KEYS, migrateSubathonConfig } = require('./subathon-config');
const { buildConfirmPreview, normalizeFieldList } = require('./ai-feature-extract');

const SUBATHON_EXTRACT_SYSTEM = `You extract Twitch subathon timer reward rules from images or spoken instructions.
Return ONLY valid JSON (no markdown) matching this schema:
{
  "startDurationHours": number,
  "newSubSeconds": { "t1": number, "t2": number, "t3": number, "prime": number },
  "resubSeconds": { "t1": number, "t2": number, "t3": number, "prime": number },
  "giftSubSeconds": { "t1": number, "t2": number, "t3": number, "prime": number },
  "bits": { "perAmount": number, "seconds": number, "minimumBits": number },
  "followSeconds": number,
  "raidSeconds": number,
  "eventsEnabled": { "sub": boolean, "resub": boolean, "gift": boolean, "bits": boolean, "follow": boolean, "raid": boolean },
  "notes": string[]
}
Use seconds internally. If the source says "5 minutes per sub", use 300 for that tier.
If a value is missing, use sensible defaults: 120 t1 new sub, match tiers scaling roughly 1x/2x/5x, bits 30s per 100 bits.
If only one sub amount is listed for all tiers, apply it to t1 and scale t2/t3 reasonably.
Set eventsEnabled true for any event type you infer; false if not mentioned and not default-worthy (follow/raid default false unless mentioned).`;

function coerceTier(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    '1000': Math.max(0, Number(src.t1 ?? src['1000'] ?? src.tier1 ?? fallback['1000']) || 0),
    '2000': Math.max(0, Number(src.t2 ?? src['2000'] ?? src.tier2 ?? fallback['2000']) || 0),
    '3000': Math.max(0, Number(src.t3 ?? src['3000'] ?? src.tier3 ?? fallback['3000']) || 0),
    prime: Math.max(0, Number(src.prime ?? fallback.prime) || 0),
  };
}

function parseSubathonExtractJson(json) {
  const base = migrateSubathonConfig({});
  const notes = Array.isArray(json?.notes) ? json.notes.map(String) : [];

  const startDurationHours = Math.max(0, Number(json?.startDurationHours ?? 4) || 4);
  const bitsRaw = json?.bits && typeof json.bits === 'object' ? json.bits : {};
  const bitsPerChunk = Math.max(1, Number(bitsRaw.perAmount ?? bitsRaw.per ?? 100) || 100);
  const secondsPerBitsChunk = Math.max(0, Number(bitsRaw.seconds ?? 30) || 0);
  const bitsMinimumBits = Math.max(0, Number(bitsRaw.minimumBits ?? bitsRaw.minimum ?? 0) || 0);

  const ev = json?.eventsEnabled && typeof json.eventsEnabled === 'object' ? json.eventsEnabled : {};
  const eventsEnabled = {
    sub: ev.sub !== false,
    resub: ev.resub !== false,
    gift: ev.gift !== false,
    bits: ev.bits !== false,
    follow: !!ev.follow,
    raid: !!ev.raid,
  };

  return {
    patch: {
      startDurationMs: Math.round(startDurationHours * 60 * 60 * 1000),
      subSecondsByTier: coerceTier(json?.newSubSeconds, base.subSecondsByTier),
      resubSecondsByTier: coerceTier(json?.resubSeconds, base.resubSecondsByTier),
      giftSubSecondsByTier: coerceTier(json?.giftSubSeconds, base.giftSubSecondsByTier),
      bitsPerChunk,
      secondsPerBitsChunk,
      bitsMinimumBits,
      followSeconds: Math.max(0, Number(json?.followSeconds ?? base.followSeconds) || 0),
      raidSeconds: Math.max(0, Number(json?.raidSeconds ?? base.raidSeconds) || 0),
      eventsEnabled,
    },
    notes,
  };
}

function subathonPatchToPreviewFields(patch) {
  const cfg = migrateSubathonConfig(patch);
  const fields = [];
  fields.push({
    key: 'startDurationHours',
    label: 'Start length (hours)',
    type: 'number',
    value: Math.round((cfg.startDurationMs / (60 * 60 * 1000)) * 100) / 100,
    group: 'Timer',
  });

  const tierLabels = { '1000': 'T1', '2000': 'T2', '3000': 'T3', prime: 'Prime' };
  for (const tier of TIER_KEYS) {
    const lab = tierLabels[tier];
    fields.push({
      key: `sub_${tier}`,
      label: `New sub ${lab} (sec)`,
      type: 'number',
      value: cfg.subSecondsByTier[tier],
      group: 'New subs',
    });
    fields.push({
      key: `resub_${tier}`,
      label: `Resub ${lab} (sec)`,
      type: 'number',
      value: cfg.resubSecondsByTier[tier],
      group: 'Resubs',
    });
    fields.push({
      key: `gift_${tier}`,
      label: `Gift sub ${lab} (sec)`,
      type: 'number',
      value: cfg.giftSubSecondsByTier[tier],
      group: 'Gift subs',
    });
  }

  fields.push(
    { key: 'bitsPerChunk', label: 'Bits chunk size', type: 'number', value: cfg.bitsPerChunk, group: 'Bits' },
    {
      key: 'secondsPerBitsChunk',
      label: 'Seconds per chunk',
      type: 'number',
      value: cfg.secondsPerBitsChunk,
      group: 'Bits',
    },
    {
      key: 'bitsMinimumBits',
      label: 'Minimum bits',
      type: 'number',
      value: cfg.bitsMinimumBits,
      group: 'Bits',
    },
    { key: 'followSeconds', label: 'Follow (sec)', type: 'number', value: cfg.followSeconds, group: 'Other' },
    { key: 'raidSeconds', label: 'Raid (sec)', type: 'number', value: cfg.raidSeconds, group: 'Other' },
  );

  const ev = cfg.eventsEnabled || {};
  for (const [k, label] of [
    ['sub', 'Enable new subs'],
    ['resub', 'Enable resubs'],
    ['gift', 'Enable gift subs'],
    ['bits', 'Enable bits'],
    ['follow', 'Enable follows'],
    ['raid', 'Enable raids'],
  ]) {
    fields.push({
      key: `ev_${k}`,
      label,
      type: 'boolean',
      value: !!ev[k],
      group: 'Event toggles',
    });
  }

  return normalizeFieldList(fields);
}

function previewFieldsToSubathonPatch(fields) {
  const obj = {};
  for (const f of normalizeFieldList(fields)) {
    obj[f.key] = f.type === 'boolean' ? Boolean(f.value) : f.type === 'number' ? Number(f.value) : f.value;
  }
  const subSecondsByTier = {};
  const resubSecondsByTier = {};
  const giftSubSecondsByTier = {};
  for (const tier of TIER_KEYS) {
    subSecondsByTier[tier] = Math.max(0, Number(obj[`sub_${tier}`]) || 0);
    resubSecondsByTier[tier] = Math.max(0, Number(obj[`resub_${tier}`]) || 0);
    giftSubSecondsByTier[tier] = Math.max(0, Number(obj[`gift_${tier}`]) || 0);
  }
  const eventsEnabled = {
    sub: !!obj.ev_sub,
    resub: !!obj.ev_resub,
    gift: !!obj.ev_gift,
    bits: !!obj.ev_bits,
    follow: !!obj.ev_follow,
    raid: !!obj.ev_raid,
  };
  return {
    startDurationMs: Math.max(0, Math.round(Number(obj.startDurationHours) * 60 * 60 * 1000)),
    subSecondsByTier,
    resubSecondsByTier,
    giftSubSecondsByTier,
    bitsPerChunk: Math.max(1, Number(obj.bitsPerChunk) || 100),
    secondsPerBitsChunk: Math.max(0, Number(obj.secondsPerBitsChunk) || 0),
    bitsMinimumBits: Math.max(0, Number(obj.bitsMinimumBits) || 0),
    followSeconds: Math.max(0, Number(obj.followSeconds) || 0),
    raidSeconds: Math.max(0, Number(obj.raidSeconds) || 0),
    eventsEnabled,
  };
}

function buildSubathonConfirmPreview(parsed, rawJson) {
  const fields = subathonPatchToPreviewFields(parsed.patch);
  return buildConfirmPreview({
    featureId: 'subathon',
    title: 'Subathon rewards — confirm before applying',
    fields,
    raw: rawJson,
    notes: parsed.notes,
  });
}

module.exports = {
  SUBATHON_EXTRACT_SYSTEM,
  parseSubathonExtractJson,
  buildSubathonConfirmPreview,
  previewFieldsToSubathonPatch,
  subathonPatchToPreviewFields,
};