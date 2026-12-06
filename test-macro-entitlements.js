#!/usr/bin/env node
/**
 * Free-tier macro cap (5 macros): entitlements, save/run gating.
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  computeMacroEntitlements,
  FREE_MACRO_CAP,
} = require('./lib/license/macro-entitlements');
const { LicenseManager } = require('./lib/license/license-manager');

console.log('🧪 Macro entitlement tests\n');

const macros = Array.from({ length: 7 }, (_, i) => ({
  id: `m${i}`,
  name: `Macro ${i}`,
  createdAt: new Date(2020, 0, 1 + i).toISOString(),
}));

const deck = computeMacroEntitlements(macros, false);
assert.strictEqual(deck.activeIds.size, FREE_MACRO_CAP);
assert.strictEqual(deck.lockedIds.size, 7 - FREE_MACRO_CAP);
assert.strictEqual(deck.canAddMacro, false);
assert.strictEqual(deck.macroCount, 7);
console.log('✅ Free tier locks macros beyond', FREE_MACRO_CAP, '(grandfathered extras stay on disk)');

const deckPro = computeMacroEntitlements(macros, true);
assert.strictEqual(deckPro.lockedIds.size, 0);
assert.strictEqual(deckPro.canAddMacro, true);
console.log('✅ Pro tier has no locked macros');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-macro-ent-'));
process.env.VD_LICENSE_PROVIDER = 'mock';

const manager = new LicenseManager({
  userDataPath: tmp,
  safeStorage: null,
  onStatusChange: () => {},
});

const triggerLocked = manager.canTriggerMacro(macros, 'm6');
assert.strictEqual(triggerLocked.allowed, false);
assert.strictEqual(triggerLocked.reason, 'locked_macro');

const triggerActive = manager.canTriggerMacro(macros, 'm0');
assert.strictEqual(triggerActive.allowed, true);

const addBlocked = manager.canAddMacro(macros);
assert.strictEqual(addBlocked.allowed, false);
assert.strictEqual(addBlocked.reason, 'macro_cap');

const saveLocked = manager.canSaveMacro(macros, 'm6');
assert.strictEqual(saveLocked.allowed, false);

const saveActive = manager.canSaveMacro(macros, 'm2');
assert.strictEqual(saveActive.allowed, true);

console.log('✅ Save/run gating respects active macro slots (free tier)');

(async () => {
  const act = await manager.activate('VD-MOCK-MACRO-CAP-12345');
  assert.strictEqual(act.success, true);
  assert.strictEqual(manager.canAddMacro(macros).allowed, true);
  assert.strictEqual(manager.canTriggerMacro(macros, 'm6').allowed, true);
  console.log('✅ Licensed users have unlimited macros');

  console.log('\n✅ All macro entitlement tests passed');
})().catch((err) => {
  console.error('❌ Macro entitlement tests failed:', err);
  process.exit(1);
});