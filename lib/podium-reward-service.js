const fs = require('fs');
const {
  migratePodiumConfig,
  defaultPodiumConfig,
  buildCreateRewardBody,
  buildRewardPatchForReset,
  buildRewardPatchForSpotCountChange,
  planPodiumRedemption,
  resetPodiumForNewStream,
  isPodiumRewardRedemption,
  missingPodiumManageScopes,
  createPodiumQueue,
} = require('./podium-reward');

/**
 * @param {object} deps
 * @param {string} deps.configPath
 * @param {typeof fetch} deps.fetchFn
 * @param {() => Promise<{ clientId: string, token: string, broadcasterId: string }|null>} deps.getHelix
 * @param {(scopes: string[]) => Promise<string[]>} [deps.validateScopes]
 * @param {(text: string) => Promise<void>} [deps.sayChat]
 * @param {(label: string) => void} [deps.triggerDeckLabel]
 * @param {(payload: object) => void} [deps.broadcastState]
 * @param {(payload: object) => void} [deps.onClaimed]
 */
function createPodiumRewardService(deps) {
  const fetchFn = deps.fetchFn || fetch;
  const enqueue = createPodiumQueue();

  function loadConfig() {
    try {
      if (fs.existsSync(deps.configPath)) {
        return migratePodiumConfig(JSON.parse(fs.readFileSync(deps.configPath, 'utf-8')));
      }
    } catch (err) {
      console.error('[Podium] load config failed:', err.message || err);
    }
    return migratePodiumConfig(defaultPodiumConfig());
  }

  function saveConfig(config) {
    const next = migratePodiumConfig(config);
    try {
      fs.writeFileSync(deps.configPath, JSON.stringify(next, null, 2));
    } catch (err) {
      console.error('[Podium] save config failed:', err.message || err);
    }
    if (deps.broadcastState) {
      try {
        deps.broadcastState({ config: next });
      } catch (e) {
        console.warn('[Podium] broadcastState failed:', e.message || e);
      }
    }
    return next;
  }

  async function helixRequest(method, pathAndQuery, body) {
    const creds = deps.getHelix ? await deps.getHelix() : null;
    if (!creds || !creds.clientId || !creds.token || !creds.broadcasterId) {
      return { ok: false, error: 'not_connected' };
    }
    const url = `https://api.twitch.tv/helix/${pathAndQuery}`;
    const init = {
      method,
      headers: {
        'Client-ID': creds.clientId,
        Authorization: `Bearer ${creds.token}`,
        'Content-Type': 'application/json',
      },
    };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }
    const resp = await fetchFn(url, init);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error: (data && data.message) || `Twitch returned ${resp.status}`,
        data,
      };
    }
    return { ok: true, data };
  }

  async function ensureManageScope() {
    if (!deps.validateScopes) return { ok: true, missingScopes: [] };
    const scopes = await deps.validateScopes();
    const missing = missingPodiumManageScopes(scopes);
    if (missing.length) {
      return { ok: false, missingScopes: missing, error: 'missing_scope' };
    }
    return { ok: true, missingScopes: [] };
  }

  async function patchReward(rewardId, patchBody) {
    const creds = await deps.getHelix();
    if (!creds) return { ok: false, error: 'not_connected' };
    const q = `channel_points/custom_rewards?broadcaster_id=${encodeURIComponent(creds.broadcasterId)}&id=${encodeURIComponent(rewardId)}`;
    return helixRequest('PATCH', q, patchBody);
  }

  async function createRewardOnTwitch(config) {
    const scopeCheck = await ensureManageScope();
    if (!scopeCheck.ok) return scopeCheck;

    const creds = await deps.getHelix();
    if (!creds) return { ok: false, error: 'not_connected' };

    const body = buildCreateRewardBody(config);
    const q = `channel_points/custom_rewards?broadcaster_id=${encodeURIComponent(creds.broadcasterId)}`;
    const created = await helixRequest('POST', q, body);
    if (!created.ok) return created;

    const rows = created.data && Array.isArray(created.data.data) ? created.data.data : [];
    const reward = rows[0];
    if (!reward || !reward.id) {
      return { ok: false, error: 'create_missing_reward_id' };
    }

    const next = saveConfig(
      resetPodiumForNewStream({
        ...migratePodiumConfig(config),
        rewardId: reward.id,
        rewardLinked: true,
      }),
    );
    return { ok: true, reward, config: next };
  }

  async function deleteRewardOnTwitch() {
    const scopeCheck = await ensureManageScope();
    if (!scopeCheck.ok) return scopeCheck;

    const config = loadConfig();
    if (!config.rewardId) {
      const cleared = saveConfig({
        ...config,
        rewardLinked: false,
        rewardId: '',
      });
      return { ok: true, config: cleared };
    }

    const creds = await deps.getHelix();
    if (!creds) return { ok: false, error: 'not_connected' };

    const q = `channel_points/custom_rewards?broadcaster_id=${encodeURIComponent(creds.broadcasterId)}&id=${encodeURIComponent(config.rewardId)}`;
    const deleted = await helixRequest('DELETE', q);
    if (!deleted.ok && deleted.status !== 404) return deleted;

    const next = saveConfig({
      ...defaultPodiumConfig(),
      ...config,
      rewardId: '',
      rewardLinked: false,
      currentSpotIndex: 0,
      winners: [],
      claimedUserIds: [],
      pausedForStream: false,
    });
    return { ok: true, config: next };
  }

  async function applyHelixReset(config) {
    if (!config.rewardId) return { ok: true };
    const patch = buildRewardPatchForReset(config);
    return patchReward(config.rewardId, patch);
  }

  async function resetForNextStream(options = {}) {
    const config = loadConfig();
    let next = resetPodiumForNewStream(config);
    next = saveConfig(next);
    if (options.skipHelix !== true && next.rewardId) {
      const helix = await applyHelixReset(next);
      if (!helix.ok) {
        return { ok: false, error: helix.error, config: next };
      }
    }
    return { ok: true, config: next };
  }

  async function onStreamWentLive() {
    const config = loadConfig();
    if (!config.rewardId || !config.enabled) return { ok: true, skipped: true };
    return resetForNextStream();
  }

  async function saveUserConfig(partial) {
    const prev = loadConfig();
    const merged = migratePodiumConfig({ ...prev, ...partial });
    const saved = saveConfig(merged);
    if (
      saved.rewardId &&
      (merged.spotCount !== prev.spotCount || partial.spotCount != null)
    ) {
      const patch = buildRewardPatchForSpotCountChange(saved);
      const helix = await patchReward(saved.rewardId, patch);
      if (!helix.ok) {
        return { ok: false, error: helix.error, config: saved };
      }
    }
    return { ok: true, config: saved };
  }

  function tryHandleRedemption(event) {
    const config = loadConfig();
    if (!isPodiumRewardRedemption(event, config)) {
      return Promise.resolve({ handled: false });
    }

    return enqueue(async () => {
      const fresh = loadConfig();
      const plan = planPodiumRedemption(fresh, event);
      if (!plan.ok) {
        return { handled: true, ok: false, reason: plan.reason };
      }

      const helix = await patchReward(fresh.rewardId, plan.helixPatch);
      if (!helix.ok) {
        console.warn('[Podium] Helix patch failed:', helix.error);
        return { handled: true, ok: false, reason: 'helix_failed', error: helix.error };
      }

      const saved = saveConfig(plan.nextConfig);

      if (plan.chatMessage && deps.sayChat) {
        try {
          await deps.sayChat(plan.chatMessage);
        } catch (err) {
          console.warn('[Podium] chat message failed:', err.message || err);
        }
      }

      const label = saved.deckTriggerLabel && String(saved.deckTriggerLabel).trim();
      if (label && deps.triggerDeckLabel) {
        deps.triggerDeckLabel(label);
      }

      if (deps.onClaimed) {
        deps.onClaimed({
          winner: plan.winner,
          config: saved,
          event,
          spotIndex: plan.spotIndex,
        });
      }

      return {
        handled: true,
        ok: true,
        winner: plan.winner,
        config: saved,
        pauseAfter: plan.pauseAfter,
      };
    });
  }

  async function getOAuthStatusForPodium() {
    const config = loadConfig();
    let missingScopes = [];
    if (deps.validateScopes) {
      const scopes = await deps.validateScopes();
      missingScopes = missingPodiumManageScopes(scopes);
    }
    return {
      config,
      missingManageRedemptionsScope: missingScopes.includes('channel:manage:redemptions'),
      missingScopes,
    };
  }

  return {
    loadConfig,
    saveConfig,
    saveUserConfig,
    createRewardOnTwitch,
    deleteRewardOnTwitch,
    resetForNextStream,
    onStreamWentLive,
    tryHandleRedemption,
    getOAuthStatusForPodium,
    patchReward,
    applyHelixReset,
  };
}

module.exports = {
  createPodiumRewardService,
};