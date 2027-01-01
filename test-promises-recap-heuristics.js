#!/usr/bin/env node
const assert = require('assert');
const { isPromiseCandidateLine, scorePromiseLine } = require('./lib/promises-recap/heuristics');

console.log('🧪 test-promises-recap-heuristics.js\n');

assert.strictEqual(isPromiseCandidateLine("I'll play Elden Ring next stream"), true);
assert.strictEqual(isPromiseCandidateLine('Remind me to shout out CoolViewer'), true);
assert.strictEqual(isPromiseCandidateLine('Giveaway at 100 followers'), true);
assert.strictEqual(isPromiseCandidateLine("I'll fix my mic after this"), true);

assert.strictEqual(isPromiseCandidateLine("I'll be right back"), false);
assert.strictEqual(isPromiseCandidateLine('I will die here lol'), false);
assert.strictEqual(isPromiseCandidateLine('brb getting water'), false);
assert.strictEqual(isPromiseCandidateLine('I promise that boss is broken'), false);
assert.strictEqual(isPromiseCandidateLine("I'm gonna grab water"), false);
assert.strictEqual(isPromiseCandidateLine('nice play chat'), false);
assert.strictEqual(isPromiseCandidateLine("Saturday we're doing the Underplayed show"), true);

const scored = scorePromiseLine("We'll do a subathon next week");
assert.ok(scored.isCandidate && scored.score > 0.4);

console.log('✅ promises recap heuristics OK\n');