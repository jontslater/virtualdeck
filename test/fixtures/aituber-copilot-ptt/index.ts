/**
 * AI Controller - Main Entry Point
 * 
 * Orchestrates all components:
 * - Event consumer (VirtualDeck bridge)
 * - Event bus
 * - Director (pacing, queue)
 * - LLM (intent generation)
 * - Execution engine (TTS, captions, macros)
 */

import * as path from 'path';
import * as fs from 'fs';
import { bootstrapEnvironment, reloadRavenEnv, watchRavenEnv } from './environment';

const { projectRoot } = bootstrapEnvironment(__dirname);

import { EventConsumer } from './event-consumer';

function isVoiceOnlyMode(): boolean {
  const raw = (process.env.RAVEN_VOICE_ONLY || '').trim().toLowerCase();
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  return process.env.VTUBE_STUDIO_ENABLED === 'false';
}
import { MacroExecutor } from './macro-executor';
import { EventBus } from './event-bus';
import { Director } from '@ai-streamer/director';
import { LLMClient } from '@ai-streamer/llm';
import { TTSManager } from './tts-manager';
import { ExecutionEngine } from './execution-engine';
import { AvatarManager } from './avatar-manager';
import { createAvatarAPI } from './avatar-api';
import { JarvisBridge } from '@ai-streamer/integrations-virtualdeck';
import { createDevAPI } from './dev-api';
import { createTriviaAPI } from './trivia-api';
import { TriviaManager } from './trivia-manager';
import { QuestionGenerator } from '@ai-streamer/trivia';
import { AIStatusManager } from './ai-status-manager';
import { createAIStatusAPI } from './ai-status-api';
import { RavenPowerManager } from './raven-power-manager';
import { AnalyticsManager } from './analytics-manager';
import { createAnalyticsAPI } from './analytics-api';
import { createElevenLabsVoicesAPI } from './elevenlabs-voices-api';
import { loadConfig } from './config';
import { logRuntimeChatDiagnostics } from './runtime-diagnostics';
import type { StreamEvent, Intent, Config } from '@ai-streamer/shared';
import {
  MemoryManager,
  isStreamDev,
  isCopilotMode,
  isCopilotHostVoice,
  isHostClipCommand,
  resetStreamDevCache,
  getHostWakeNames,
} from '@ai-streamer/shared';

import { SafetyFilter } from './safety-filter';
import { CharacterVoiceDetector } from './character-voice-detector';
import { ResponseCache } from './response-cache';
import { StreamContextManager } from './stream-context';
import { buildMemoryRetrievalQuery } from './memory-retrieval';
import { HostSelfMemoryWriter } from './host-self-memory';
import { HostProfileManager, HOST_LOGIN } from './host-profile';
import { TokenTracker } from './token-tracker';
import { resolveTriviaPaths } from './trivia-paths';
import { ViewerIgnoreList } from './viewer-ignore';
import { DecisionManager } from './decision-manager';
import { createDecisionAPI } from './decision-api';
import { VotingManager } from './voting-manager';
import { DndGameManager } from './dnd-game-manager';
import type { SceneTemplate } from './dnd-game-manager';
import { createDndAPI } from './dnd-api';
import { DndNarrationManager } from './dnd-narration-manager';
import { MusicManager } from './music-manager';
import { ConversationHookManager } from './conversation-hook-manager';
import { ClipBaitManager } from './clip-bait-manager';
import { ViewerRelationshipManager } from './viewer-relationship-manager';
import { EmotionalStateManager } from './emotional-state-manager';
import { VTubeStudioClient } from './vtube-studio-client';
import { RunningJokesManager } from './running-jokes-manager';
import { StreamEnergyTracker } from './stream-energy-tracker';
import { CulturalRelevanceManager } from './cultural-relevance-manager';
import { CommunityMythologyManager } from './community-mythology-manager';
import { getRandomSceneTemplate, SCENE_TEMPLATES } from './scene-templates';
import { BookReadingManager } from './book-reading-manager';
import { createBookReadingAPI } from './book-reading-api';
import { KnowledgeAPI } from '@ai-streamer/shared';
import { StoryFlowManager } from './story-flow-manager';
import { buildCacheKey, getStaleChatDecisionTrace, resolveControlPolicy, shouldSkipCachedIntentReplay } from './control-policy';
import { TurnMemoryManager } from './turn-memory-manager';
import { SessionMemoryManager } from './session-memory-manager';
import { assemblePromptContext } from './context-assembler';
import { looksLikeContinuityDeferral, looksLikeStoryReOffer } from './continuity-validator';
import { StaleGuardMetrics } from './stale-guard-metrics';
import { CopilotHudServer } from './copilot-hud-api';
import { GameContextTracker } from './game-context-tracker';
import { HostVoiceListener } from './host-voice-listener';
import { routeHostUtterance } from './host-voice-pipeline';
import { refreshMacroCatalogFromVirtualDeck } from './macro-catalog-sync';
import { listPlaybackDevices, loadSavedOutputDevice, saveOutputDevice, sanitizeOutputDeviceOnStartup } from './audio-output';
import { enrichCopilotEvent } from './copilot-enrich';
import { quickReplyFor, isDismissal, needsLookup, describeLlmError } from './host-quick-reply';

// Load configuration
let config: Config;
try {
  config = loadConfig();
} catch (err) {
  console.error('❌ Configuration error:', err);
  process.exit(1);
}

// Initialize components
const eventBus = new EventBus();
const eventConsumer = new EventConsumer({
  bridgeWsUrl: config.virtualdeck.wsUrl,
});

const macroExecutor = new MacroExecutor({
  bridgeHttpUrl: config.virtualdeck.httpUrl,
});

const jarvisBridge = new JarvisBridge({
  enabled: process.env.JARVIS_ENABLED !== 'false',
  autoDetect: true,
  failSoft: true,
});

// Check if auto mode switching is enabled
const autoModeSwitching = process.env.AUTO_MODE_SWITCHING !== 'false'; // Enabled by default

function resolveInitialDirectorMode(): string {
  const explicit = (process.env.DIRECTOR_INITIAL_MODE || '').trim();
  if (explicit) return explicit;
  if (isVoiceOnlyMode()) return 'COPILOT';
  return 'JUST_CHATTING';
}

const ravenPower = new RavenPowerManager(config.virtualdeck.userDataPath);

const director = new Director({
  initialMode: resolveInitialDirectorMode() as any,
  maxQueueSize: 100,
  autoModeSwitching,
  // Make Just Chatting feel like a real streamer: if chat goes quiet,
  // start light conversation sooner (but still not as aggressive as D&D narration).
  idleBanterConfig: {
    minSilenceSeconds: 75,
    maxSilenceSeconds: 180,
  },
  modeAnalyzerConfig: {
    minTimeBetweenModeChanges: parseInt(process.env.MODE_CHANGE_COOLDOWN || '30', 10),
    modeCooldown: parseInt(process.env.MODE_COOLDOWN || '60', 10),
  },
  enableIntentPrediction: process.env.ENABLE_INTENT_PREDICTION !== 'false', // Enabled by default
  enableQueueCleaning: process.env.ENABLE_QUEUE_CLEANING !== 'false', // Enabled by default
  noopSkipThreshold: parseFloat(process.env.NOOP_SKIP_THRESHOLD || '0.75'), // 75% confidence to skip LLM
});

// Initialize LLM client
const llmClient = new LLMClient(
  config.llm,
  config.persona,
  [] // Will be updated when macros are loaded
);

// Track recent events for context
const recentEvents: StreamEvent[] = [];
const MAX_RECENT_EVENTS = 20;
let latestChatEventTimestamp = 0;
let latestChatEventId = '';
let latestChatUserName = '';
const STALE_CHAT_SKIP_MS = parseInt(process.env.STALE_CHAT_SKIP_MS || '8000', 10);
const STALE_CHAT_SAME_USER_GRACE_MS = parseInt(process.env.STALE_CHAT_SAME_USER_GRACE_MS || '20000', 10);
let lastSelectedChatUserName = '';
const ENABLE_POLICY_TRACE_LOGS = process.env.ENABLE_POLICY_TRACE_LOGS !== 'false';
const ENABLE_CONTINUITY_VALIDATOR = process.env.ENABLE_CONTINUITY_VALIDATOR !== 'false';
const ENABLE_CACHE_CONTINUITY_GUARD = process.env.ENABLE_CACHE_CONTINUITY_GUARD !== 'false';
const ENABLE_STALE_GUARD_METRICS = process.env.ENABLE_STALE_GUARD_METRICS !== 'false';
const STALE_GUARD_METRICS_LOG_MS = parseInt(process.env.STALE_GUARD_METRICS_LOG_MS || '60000', 10);
const staleGuardMetrics = new StaleGuardMetrics(ENABLE_STALE_GUARD_METRICS);

function isNarrativeContinuationCue(message?: string): boolean {
  if (!message) return false;
  const m = message.toLowerCase().trim();
  return [
    'go on',
    'continue',
    'keep going',
    'tell me more',
    'well?',
    'well',
    'what is it',
    'well what is it',
    'and then',
    'what happens next',
  ].some((cue) => m.includes(cue));
}

// Initialize memory manager
const memoryDbPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'ai-memories.json'
);
const memoryManager = new MemoryManager(memoryDbPath);
console.log(`📚 Memory database: ${memoryDbPath}`);

const hostSelfMemoryWriter = new HostSelfMemoryWriter(
  memoryManager,
  config.persona.name,
  parseInt(process.env.HOST_SELF_MEMORY_MIN_INTERVAL_MS || '120000', 10),
  parseInt(process.env.HOST_SELF_MEMORY_MIN_LENGTH || '40', 10),
);
const hostProfilePath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'host-profile.json',
);
const hostProfile = new HostProfileManager(hostProfilePath);
console.log(
  `📛 Host profile: ${hostProfilePath}${hostProfile.getPreferredName() ? ` (call them ${hostProfile.getPreferredName()})` : ''}`,
);

// Ephemeral conversation continuity (Just Chatting)
const conversationHooks = new ConversationHookManager({
  ttlMs: parseInt(process.env.JUST_CHAT_HOOK_TTL_MS || `${10 * 60 * 1000}`, 10),
  maxKeywords: parseInt(process.env.JUST_CHAT_HOOK_MAX_KEYWORDS || '4', 10),
});

// Chat spike → occasional “clip it” one-liner (cool + sassy gremlin energy)
const clipBait = new ClipBaitManager({
  windowMs: parseInt(process.env.CLIP_BAIT_WINDOW_MS || '20000', 10),
  spikeCount: parseInt(process.env.CLIP_BAIT_SPIKE_COUNT || '12', 10),
  cooldownMs: parseInt(process.env.CLIP_BAIT_COOLDOWN_MS || `${6 * 60 * 1000}`, 10),
});

// Viewer relationship tracking for personalized interactions
const viewerRelationships = new ViewerRelationshipManager({
  relationshipThresholds: {
    regular: parseInt(process.env.RELATIONSHIP_REGULAR_THRESHOLD || '10', 10),
    friend: parseInt(process.env.RELATIONSHIP_FRIEND_THRESHOLD || '50', 10),
    vip: parseInt(process.env.RELATIONSHIP_VIP_THRESHOLD || '200', 10),
  },
});

// VTube Studio is optional — voice-only / VirtualDeck installs skip Live2D.
const vtubeClient = isVoiceOnlyMode()
  ? null
  : new VTubeStudioClient({
      wsUrl: process.env.VTUBE_STUDIO_WS_URL || 'ws://localhost:8002',
      apiKey: process.env.VTUBE_STUDIO_API_KEY,
    });
if (vtubeClient) {
  vtubeClient.on('error', (err: any) => {
    const msg = err?.message || String(err);
    console.warn(`⚠️  Secondary VTube client error (non-fatal): ${msg}`);
  });
}

const emotionalState = new EmotionalStateManager({
  vtubeClient: vtubeClient || undefined,
});

// Running jokes and bits tracking for conversation continuity
const runningJokes = new RunningJokesManager();

// Stream energy tracking for dynamic behavior adjustments
const streamEnergy = new StreamEnergyTracker();

// Cultural relevance tracking for gaming culture, memes, and trends
const culturalRelevance = new CulturalRelevanceManager();

// Community mythology for shared stories and traditions
const communityMythology = new CommunityMythologyManager();

// Initialize response cache (cost optimization)
const cacheDbPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'response-cache.json'
);
const responseCache = new ResponseCache(cacheDbPath);
console.log(`💾 Response cache: ${cacheDbPath}`);

// Initialize stream context manager (for game/title/viewer info)
// Will automatically read Twitch credentials from VirtualDeck's tc_config.json if available
const streamContextPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'stream-context.json'
);
const streamContextManager = new StreamContextManager(
  streamContextPath,
  process.env.TWITCH_API_KEY, // Optional: can override VirtualDeck's credentials
  process.env.TWITCH_CHANNEL_NAME, // Optional: can override VirtualDeck's channel
  config.virtualdeck.userDataPath // Pass VirtualDeck path to read tc_config.json
);
console.log(`📺 Stream context: ${streamContextPath}`);
const storyFlow = new StoryFlowManager();
const turnMemory = new TurnMemoryManager();
const sessionMemoryPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'session-memory.json'
);
const sessionMemory = new SessionMemoryManager(
  parseInt(process.env.SESSION_MEMORY_MAX_FACTS || '80', 10),
  sessionMemoryPath
);
console.log(`🧾 Session memory: ${sessionMemoryPath}`);

// Initialize token tracker (for cost monitoring)
const tokenLogPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'token-usage.json'
);
const tokenTracker = new TokenTracker(tokenLogPath);
console.log(`💰 Token tracker: ${tokenLogPath}`);

// Track token usage from LLM
llmClient.on('token-usage', (data: any) => {
  const cost = tokenTracker.record('llm-call', data.promptTokens, data.completionTokens, data.promptLength, data.responseLength, data.model);
  // Also track in analytics
  analyticsManager.recordResponse(undefined, cost, data.promptTokens + data.completionTokens);
});

// Episode advancement narration will be set up after D&D manager initialization

// Print stats periodically (every 100 requests)
let requestCount = 0;
llmClient.on('token-usage', () => {
  requestCount++;
  if (requestCount % 100 === 0) {
    tokenTracker.printStats();
  }
});

// Initialize safety filter
const safetyFilter = new SafetyFilter({
  enableModeration: config.safety.enableModeration,
  preFilter: config.safety.preFilter,
  postFilter: config.safety.postFilter,
  moderationApi: config.safety.moderationApi || 'openai',
  openaiApiKey: config.llm.apiKey, // Use same API key for moderation
  blockedWords: SafetyFilter.getDefaultBlockedWords(),
  blockedPhrases: SafetyFilter.getDefaultBlockedPhrases(),
  strictMode: process.env.SAFETY_STRICT_MODE === 'true',
});
console.log('🛡️ Safety filter initialized');

// Initialize TTS, avatar, and execution engine
const ttsManager = new TTSManager(config.tts, config.virtualdeck);
// Count billed ElevenLabs characters into the cost estimate (cache hits are not billed).
ttsManager.on('tts-usage', (data: { provider: string; chars: number }) => {
  if (data?.provider !== 'elevenlabs') return;
  const cost = tokenTracker.recordTts(data.chars);
  analyticsManager.recordResponse(undefined, cost, 0);
});

function applyRuntimeConfigFromEnv(): void {
  try {
    reloadRavenEnv(projectRoot, config.virtualdeck.userDataPath);
    resetStreamDevCache();
    config = loadConfig();
    ttsManager.updateTtsConfig(config.tts);
    llmClient.updatePersona(config.persona);
    console.log(
      `[env] Reloaded raven.env (persona: ${config.persona.name}, voice: ${config.tts.voiceId ? 'set' : 'default'}, wake: ${getHostWakeNames().join(', ')})`,
    );
  } catch (err) {
    console.error('[env] Failed to apply runtime config from raven.env:', err);
  }
}

watchRavenEnv(projectRoot, applyRuntimeConfigFromEnv, config.virtualdeck.userDataPath);

// Initialize Book Reading Manager
const booksDir = path.join(__dirname, '../../../books');
const bookReadingManager = new BookReadingManager(booksDir, ttsManager);
console.log(`📚 Book Reading Manager: ${booksDir}`);

// Initialize Knowledge API for real-time information
const knowledgeAPI = new KnowledgeAPI({
  newsApiKey: process.env.NEWS_API_KEY,
  weatherApiKey: process.env.WEATHER_API_KEY,
  omdbApiKey: process.env.OMDB_API_KEY || process.env.TMDB_API_KEY, // Support both for backward compatibility
});
console.log('🧠 Knowledge API initialized with available keys:', {
  news: !!process.env.NEWS_API_KEY,
  weather: !!process.env.WEATHER_API_KEY,
  movies: !!process.env.OMDB_API_KEY || !!process.env.TMDB_API_KEY,
});


// Initialize character voice detector for D&D mode
const characterVoiceDetector = new CharacterVoiceDetector(config.tts.characterVoices || {});
// Initialize Avatar Manager (supports both PNGtuber and VTube Studio)
const avatarManager = new AvatarManager({
  stateFilePath:
    process.env.AVATAR_STATE_FILE ||
    path.join(config.virtualdeck.userDataPath || process.env.APPDATA || '.', 'avatar-state.json'),
  vtubeStudioEnabled: !isVoiceOnlyMode(),
  vtubeStudioWsUrl: process.env.VTUBE_STUDIO_WS_URL || 'ws://localhost:8002', // Default to 8002
  vtubeStudioApiKey: process.env.VTUBE_STUDIO_API_KEY,
});
const executionEngine = new ExecutionEngine(config, ttsManager, macroExecutor, avatarManager, jarvisBridge);
executionEngine.on('host-speak', (payload: { text: string }) => {
  hostSelfMemoryWriter.consider(payload.text);
  storyFlow.onHostSpeak(payload.text, lastSelectedChatUserName);
});

const copilotHud = new CopilotHudServer(parseInt(process.env.COPILOT_HUD_PORT || '3020', 10));
const gameContextTracker = new GameContextTracker();
const copilotMicStorePath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || '.',
  'copilot-mic.json',
);
function loadSavedCopilotMic(): string {
  try {
    if (fs.existsSync(copilotMicStorePath)) {
      const parsed = JSON.parse(fs.readFileSync(copilotMicStorePath, 'utf8')) as { device?: string };
      return String(parsed.device || '').trim();
    }
  } catch {
    // ignore
  }
  return (process.env.COPILOT_MIC_DEVICE || '').trim();
}
function saveCopilotMic(device: string): void {
  try {
    fs.writeFileSync(copilotMicStorePath, JSON.stringify({ device, updatedAt: Date.now() }, null, 2), 'utf8');
  } catch (err: any) {
    console.warn('🎤 Could not persist copilot mic:', err?.message || err);
  }
}
const hostVoiceListener = new HostVoiceListener(config.llm.apiKey, loadSavedCopilotMic());
copilotHud.start();
executionEngine.on('hud', (hud: { title: string; steps: string[]; footnote?: string }) => {
  copilotHud.setHud({ ...hud, status: 'ready' });
});

const COPILOT_LOOKUP_ACKS = [
  'Mhm, let me look into that.',
  'Hang on, I will check.',
  'Give me a second to look that up.',
];

function shouldAckCopilotLookup(text: string): boolean {
  const t = (text || '').trim().toLowerCase();
  if (!t) return false;
  if (isHostClipCommand(t)) return false;
  if (/^(thanks|thank you|ok|okay|cool|got it|nevermind|never mind|stop|cancel)\b/.test(t)) return false;
  // Only say "let me look that up" when we actually do a lookup (screenshot + search).
  return needsLookup(t);
}

/**
 * Mic checks ("can you hear this/me"), greetings and thanks are answered without the
 * lookup path. Raven only receives the host's speech as a transcript, so hearing the
 * question is the answer. Returns true when the utterance was consumed.
 */
function handleHostQuickReply(text: string): boolean {
  const t = (text || '').trim();
  if (!t) return false;
  if (isDismissal(t)) {
    console.log(`🎤 Quick: dismissal "${t}" — staying quiet`);
    copilotHud.setStatus('idle');
    return true;
  }
  const line = quickReplyFor(t, hostProfile.getPreferredName() || '');
  if (!line) return false;
  console.log(`🎤 Quick reply to "${t}": ${line}`);
  copilotHud.setStatus('idle');
  void ttsManager.speak(line, 'calm', 0);
  return true;
}

let lastModeHintAt = 0;
/** Explain silence when an ask arrives outside COPILOT mode (throttled). */
function speakNotCopilotHint(): void {
  const now = Date.now();
  if (now - lastModeHintAt < 60_000) return;
  lastModeHintAt = now;
  const mode = String(director.getState().mode || '').toLowerCase();
  void ttsManager.speak(
    `I'm in ${mode || 'another'} mode right now, so I'm not taking voice asks. Switch me to Copilot mode in VirtualDeck.`,
    'calm',
    0,
  );
}

let lastLlmErrorSpokenAt = 0;
let lastLlmErrorKind = '';
/** Say and show an OpenAI failure instead of going silent after the ack line. */
function reportLlmFailure(reason: unknown, speakIt: boolean): void {
  const info = describeLlmError(reason);
  console.warn(`⚠️ Raven LLM failure (${info.kind}): ${info.detail}`);
  aiStatusManager.setError(`llm_${info.kind}`, info.detail);
  copilotHud.setHud({ title: 'Raven could not answer', steps: [info.detail], status: 'ready' });
  if (!speakIt) return;
  const now = Date.now();
  if (info.kind === lastLlmErrorKind && now - lastLlmErrorSpokenAt < 30_000) return;
  lastLlmErrorKind = info.kind;
  lastLlmErrorSpokenAt = now;
  void ttsManager.speak(info.spoken, 'calm', 0);
}

function speakCopilotLookupAck(text: string): void {
  if (!shouldAckCopilotLookup(text)) return;
  const line = COPILOT_LOOKUP_ACKS[Date.now() % COPILOT_LOOKUP_ACKS.length];
  void ttsManager.speak(line, 'calm', 0);
}

function requestVirtualDeckClip(): void {
  const userData = config.virtualdeck.userDataPath;
  if (!userData) {
    throw new Error('VirtualDeck userDataPath not configured');
  }
  const aiCommandsPath = path.join(userData, 'ai-commands.json');
  const dir = path.dirname(aiCommandsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const command = { action: 'record-clip', timestamp: Date.now() };
  fs.appendFileSync(aiCommandsPath, JSON.stringify(command) + '\n', 'utf8');
  console.log('🎬 Clip command written to', aiCommandsPath);
}

function handleHostClipCommand(text: string): boolean {
  if (!isHostClipCommand(text)) return false;
  try {
    requestVirtualDeckClip();
    void ttsManager.speak('Clipping that. Link going in chat.', 'excited', 0);
  } catch (err: any) {
    console.warn('🎬 Clip command failed:', err?.message || err);
    void ttsManager.speak('I could not send the clip to VirtualDeck.', 'calm', 0);
  }
  return true;
}

function recordVoiceMacroProbe(text: string, outcome: { matched?: boolean; handled?: boolean; macro?: string; reason?: string }): void {
  if (outcome.handled && outcome.matched) {
    aiStatusManager.setIgnoredHeard(text, `voice_macro:matched:${outcome.macro || 'macro'}`);
    return;
  }
  if (outcome.handled && !outcome.matched) {
    aiStatusManager.setIgnoredHeard(text, `voice_macro:ambiguous`);
    return;
  }
  const reason = outcome.reason || 'no_match';
  aiStatusManager.setIgnoredHeard(text, `voice_macro:unmatched:${reason}`);
}

function refreshMacroCatalogForVoice(): Promise<void> {
  return refreshMacroCatalogFromVirtualDeck({
    jarvisBridge,
    macroExecutor,
    llmClient,
    getJarvisToolDescriptions: () => jarvisBridge.getToolDescriptionsForLLM(),
  });
}

function finishCopilotHostTurn(route: string): void {
  if (!isCopilotMode(director.getState().mode)) return;
  if (route === 'llm') return;
  aiStatusManager.returnToListening(`host_${route}`);
  copilotHud.setStatus('listening');
}

function hostVoiceRouteOptions(text: string, onThinking?: () => void) {
  return {
    text,
    isCopilotMode: isCopilotMode(director.getState().mode),
    isClipCommand: isHostClipCommand,
    onClip: (t: string) => {
      handleHostClipCommand(t);
    },
    tryQuickReply: handleHostQuickReply,
    onNotCopilot: () => {
      console.log('🧭 Ignoring host ask — switch mode to COPILOT first');
      speakNotCopilotHint();
    },
    onThinking,
    jarvisBridge,
    speak: (line: string, ok: boolean) => {
      void ttsManager.speak(line, ok ? 'happy' : 'calm', 0);
    },
    onVoiceMacroProbe: recordVoiceMacroProbe,
    refreshMacroCatalog: refreshMacroCatalogForVoice,
  };
}

function stampHostIdentity(event: StreamEvent): void {
  const preferred = hostProfile.getPreferredName();
  if (!event.user) {
    event.user = { name: HOST_LOGIN, displayName: preferred || 'Host' };
    return;
  }
  if (!event.user.name) event.user.name = HOST_LOGIN;
  if (preferred) event.user.displayName = preferred;
}

function learnFromHostUtterance(text: string, event?: StreamEvent): void {
  const learned = hostProfile.ingestUtterance(text);
  if (learned.preferredName) {
    viewerRelationships.setPreferredName(HOST_LOGIN, learned.preferredName);
    memoryManager.store({
      type: 'custom',
      user: { name: HOST_LOGIN, displayName: learned.preferredName },
      content: `Call the streamer ${learned.preferredName}. Never call them host.`,
      keywords: ['host', 'name', 'call', learned.preferredName.toLowerCase()],
      importance: 10,
      context: { source: 'host_profile', kind: 'name' },
    });
  }
  if (learned.fact) {
    memoryManager.store({
      type: 'custom',
      user: { name: HOST_LOGIN, displayName: hostProfile.getPreferredName() || 'Host' },
      content: `Host fact: ${learned.fact}`,
      keywords: ['host', 'fact', ...learned.fact.toLowerCase().split(/\s+/).filter((w) => w.length > 3).slice(0, 8)],
      importance: 8,
      context: { source: 'host_profile', kind: 'note' },
    });
  }
  if (event) stampHostIdentity(event);
}

async function ingestHostVoiceText(text: string, rawTranscript?: string): Promise<void> {
  let routed;
  try {
    routed = await routeHostUtterance(hostVoiceRouteOptions(text));
    if (routed.route === 'llm') {
      const event = hostVoiceListener.toEvent(text, rawTranscript || text);
      learnFromHostUtterance(text, event);
      eventConsumer.emit('event', event);
    }
  } catch (err: any) {
    console.warn('🎤 Host voice pipeline error:', err?.message || err);
    finishCopilotHostTurn('error');
  } finally {
    if (routed && routed.route !== 'llm') finishCopilotHostTurn(routed.route);
  }
}

hostVoiceListener.on('utterance', async (event: StreamEvent) => {
  if (!ravenPower.isEnabled()) {
    return;
  }
  if (event.meta?.wakeOnly) {
    if (!isCopilotMode(director.getState().mode) && isVoiceOnlyMode()) {
      director.setMode('COPILOT' as any);
    }
    copilotHud.setStatus('listening');
    void ttsManager.speak("Yeah?", 'calm', 0);
    return;
  }
  const msg = event.message || '';
  let routed;
  try {
    routed = await routeHostUtterance(
      hostVoiceRouteOptions(msg, () => {
        copilotHud.setStatus('thinking');
        aiStatusManager.onThinkingStarted();
      }),
    );
    if (routed.route === 'llm') {
      learnFromHostUtterance(msg, event);
      eventConsumer.emit('event', event);
    }
  } catch (err: any) {
    console.warn('🎤 Host utterance handler error:', err?.message || err);
    finishCopilotHostTurn('error');
  } finally {
    if (routed && routed.route !== 'llm') finishCopilotHostTurn(routed.route);
  }
});
hostVoiceListener.on('ignored', (info: { text: string; reason: string }) => {
  aiStatusManager.setIgnoredHeard(info?.text || '', info?.reason || 'no_wake_word');
});
hostVoiceListener.on('vad', (phase: string) => {
  if (phase === 'start' && isCopilotMode(director.getState().mode)) {
    copilotHud.setStatus('listening');
  }
});
ttsManager.on('speech-start', (item: { text?: string }) => {
  if (isCopilotMode(director.getState().mode)) {
    hostVoiceListener.setSuppressCapture(true);
    aiStatusManager.onSpeakingStarted();
    return;
  }
  const text = String(item?.text || '');
  if (text.length > 12) {
    hostVoiceListener.setSuppressCapture(true);
  }
});
const releaseMicAfterTts = () => {
  hostVoiceListener.extendWakeArm();
  setTimeout(() => hostVoiceListener.setSuppressCapture(false), 400);
  if (isCopilotMode(director.getState().mode)) {
    aiStatusManager.onSpeakingComplete();
  }
};
ttsManager.on('speech-complete', releaseMicAfterTts);
ttsManager.on('speech-error', releaseMicAfterTts);
copilotHud.onAsk = (text: string) => {
  console.log(`🖥️ Copilot ask (typed): "${text}"`);
  copilotHud.setStatus('thinking');
  void ingestHostVoiceText(text);
};

let copilotServicesRunning = false;
function startCopilotServices(): void {
  if (copilotServicesRunning) return;
  copilotServicesRunning = true;
  gameContextTracker.start();
  void hostVoiceListener.start();
  copilotHud.spawnDesktopWindow();
  copilotHud.setStatus('idle');
  console.log('🧭 COPILOT services on (chat ignored, avatar off unless COPILOT_AVATAR=1)');
}
function stopCopilotServices(): void {
  if (!copilotServicesRunning) return;
  copilotServicesRunning = false;
  hostVoiceListener.stop();
  gameContextTracker.stop();
  copilotHud.closeDesktopWindow();
  copilotHud.clear();
  console.log('🧭 COPILOT services off');
}

// Start avatar API server (for overlay to read state)
const avatarAPIPort = parseInt(process.env.AVATAR_API_PORT || '3001', 10);
createAvatarAPI(avatarManager, avatarAPIPort);

// Start dev API server (for testing without VirtualDeck bridge)
const devAPIPort = parseInt(process.env.DEV_API_PORT || '3003', 10);
createDevAPI(executionEngine, devAPIPort, eventBus, director, viewerRelationships, staleGuardMetrics);

// Initialize Trivia Manager and API
const triviaPaths = resolveTriviaPaths(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  path.join(__dirname, '../../..') // legacy location: repo root
);
if (triviaPaths.migrated.length) console.log(`Trivia: migrated ${triviaPaths.migrated.join(', ')} to user data`);
const triviaManager = new TriviaManager({
  questionsFilePath: triviaPaths.questionsFilePath,
  sessionFilePath: triviaPaths.sessionFilePath,
});

// Initialize Question Generator for GPT-based question generation
const questionGenerator = new QuestionGenerator({
  llmClient,
  defaultTimeLimit: parseInt(process.env.TRIVIA_QUESTION_TIME_LIMIT || '30', 10),
  defaultPoints: {
    easy: parseInt(process.env.TRIVIA_POINTS_PER_CORRECT || '10', 10),
    medium: parseInt(process.env.TRIVIA_POINTS_PER_CORRECT || '10', 10) + 5,
    hard: parseInt(process.env.TRIVIA_POINTS_PER_CORRECT || '10', 10) + 10,
  },
});

// Simple bulk awarder implementation
// TODO: Integrate with VirtualDeck commands or Twitch API for actual channel points
const userDataPath = config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.';
const viewerIgnore = new ViewerIgnoreList({ userDataPath });

console.log(`🙈 Viewer ignore list: ${path.join(userDataPath, 'viewer-ignore.json')} (or viewer-ignore.txt)`);
const bulkAwarder = {
  async compileWinnersList(session: any, leaderboard: any[]) {
    const awardsFilePath = path.join(userDataPath, 'trivia-pending-awards.json');
    const awardsDir = path.dirname(awardsFilePath);

    if (!fs.existsSync(awardsDir)) {
      fs.mkdirSync(awardsDir, { recursive: true });
    }

    // Ranking-based reward system (position determines channel points)
    const rankingRewards: Record<number, number> = {
      1: 500,   // 1st place: 500 channel points
      2: 300,   // 2nd place: 300 channel points
      3: 200,   // 3rd place: 200 channel points
      4: 100,   // 4th place: 100 channel points
      5: 50,    // 5th place: 50 channel points
      // 6th+ place: no channel points (but still get recognition)
    };

    const minTriviaPoints = parseInt(process.env.TRIVIA_MIN_POINTS_FOR_AWARD || '10', 10);

    // Only award top performers (must have minimum trivia points AND be in top positions)
    const winners = leaderboard
      .filter((user: any) => user.totalPoints >= minTriviaPoints)
      .slice(0, 5) // Only top 5 get channel points
      .map((winner: any, idx: number) => {
        const position = idx + 1;
        const channelPoints = rankingRewards[position] || 0;

        return {
          username: winner.username,
          userId: winner.userId || '',
          displayName: winner.displayName || winner.username,
          triviaPoints: winner.totalPoints,
          channelPoints: channelPoints,
          correctAnswers: winner.correctAnswers,
          position: position,
          rewardTier: channelPoints > 0 ? `${position}${position === 1 ? 'st' : position === 2 ? 'nd' : position === 3 ? 'rd' : 'th'}` : 'participant',
        };
      });

    // Also include honorable mentions (6th-10th place, no channel points but recognition)
    const honorableMentions = leaderboard
      .slice(5, 10)
      .filter((user: any) => user.totalPoints >= minTriviaPoints)
      .map((winner: any, idx: number) => ({
        username: winner.username,
        userId: winner.userId || '',
        displayName: winner.displayName || winner.username,
        triviaPoints: winner.totalPoints,
        channelPoints: 0,
        correctAnswers: winner.correctAnswers,
        position: idx + 6,
        rewardTier: 'honorable-mention',
      }));

    const allAwards = [...winners, ...honorableMentions];

    const pendingAwards = {
      sessionId: session.id,
      sessionEndTime: Date.now(),
      totalAwards: allAwards.length,
      totalChannelPoints: allAwards.reduce((sum: number, a: any) => sum + a.channelPoints, 0),
      winners: winners.length,
      honorableMentions: honorableMentions.length,
      awards: allAwards,
      awarded: false,
      rewardStructure: rankingRewards,
    };

    fs.writeFileSync(awardsFilePath, JSON.stringify(pendingAwards, null, 2), 'utf-8');
    return pendingAwards;
  },

  getPendingAwards() {
    const awardsFilePath = path.join(userDataPath, 'trivia-pending-awards.json');
    
    if (!fs.existsSync(awardsFilePath)) {
      return null;
    }

    try {
      const data = fs.readFileSync(awardsFilePath, 'utf-8');
      return JSON.parse(data);
    } catch (err) {
      console.error('❌ Error loading pending awards:', err);
      return null;
    }
  },

  async awardAllWinners(awardsList: any) {
    // TODO: Implement actual channel points awarding via VirtualDeck commands or Twitch API
    console.log(`🎁 Awarding ${awardsList.totalChannelPoints} channel points to ${awardsList.totalAwards} winners`);
    console.log('💡 Note: Channel points awarding will use VirtualDeck commands or Twitch API');
    
    // Mark as awarded
    awardsList.awarded = true;
    awardsList.awardedAt = Date.now();
    
    const awardsFilePath = path.join(userDataPath, 'trivia-pending-awards.json');
    fs.writeFileSync(awardsFilePath, JSON.stringify(awardsList, null, 2), 'utf-8');

    return {
      successful: awardsList.totalAwards,
      failed: 0,
      skipped: 0,
      errors: [],
    };
  },
};

// Initialize Analytics Manager
const analyticsDataPath = path.join(
  config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  'analytics-data.json'
);
const analyticsManager = new AnalyticsManager(analyticsDataPath);
console.log(`📊 Analytics Manager: ${analyticsDataPath}`);

// Initialize AI Status Manager (must be after executionEngine is created)
const aiStatusManager = new AIStatusManager();
aiStatusManager.on('watchdog', (info: { kind?: string }) => {
  hostVoiceListener.forceReleaseSuppressCapture(String(info?.kind || 'ai_status_watchdog'));
});

// Track response times for analytics
let responseStartTime: number | null = null;

// D&D auto-advance loop (decision -> resolve narration -> next scene)
let pendingDndNextScene: SceneTemplate | null = null;
let pendingDndDecisionResolveSpeechText: string | null = null;
let pendingDndDecisionResolveSpoken: boolean = false;

function tryPresentPendingDndNextScene() {
  if (!dndNarrationManager.isActive()) return;
  if (!pendingDndNextScene) return;
  if (!pendingDndDecisionResolveSpoken) return;
  if (decisionManager.getState().active) return;

  console.log(`🎲 Auto-advancing: presenting next D&D scene "${pendingDndNextScene.title}"`);
  dndGameManager.presentScene(pendingDndNextScene, 45000);

  pendingDndNextScene = null;
  pendingDndDecisionResolveSpeechText = null;
  pendingDndDecisionResolveSpoken = false;
}

// Hook into execution engine events for status tracking
executionEngine.on('speaking-started', () => {
  aiStatusManager.onSpeakingStarted();
  responseStartTime = Date.now();

  // Trigger automatic avatar animation when speaking starts
  avatarManager.animateConversation('responding').catch((err: any) => {
    console.warn('⚠️  Failed to animate conversation response:', err);
  });
});

// Create global references for the dev API
(global as any).director = director;
(global as any).avatarManager = avatarManager;

executionEngine.on('speech-complete', (item: any) => {
  aiStatusManager.onSpeakingComplete();
  if (responseStartTime !== null) {
    const responseTime = Date.now() - responseStartTime;
    analyticsManager.recordResponse(responseTime);
    responseStartTime = null;
  }

  // D&D auto-advance: once the decision-resolve or combat-action narration finishes, present the next scene (if ready).
  const isDecisionResolve = item?.meta?.narrationType === 'decision-resolve';
  const isCombatAction = item?.meta?.narrationType === 'combat-action';
  
  if (pendingDndDecisionResolveSpeechText && item?.text === pendingDndDecisionResolveSpeechText) {
    pendingDndDecisionResolveSpoken = true;
    
    // For combat, check if combat is still active before presenting next round
    if (isCombatAction && pendingDndNextScene) {
      const state = dndGameManager.getState();
      if (state?.combat?.active && pendingDndNextScene.type === 'combat') {
        console.log(`⚔️ Combat-action speech complete. Auto-advancing to next combat round "${pendingDndNextScene.title}"...`);
        const nextScene = pendingDndNextScene;
        pendingDndNextScene = null;
        pendingDndDecisionResolveSpeechText = null;
        pendingDndDecisionResolveSpoken = false;
        dndGameManager.presentScene(nextScene, 45000);
        return;
      } else if (!state?.combat?.active) {
        console.log(`⚠️ Combat ended, clearing pending combat scene`);
        pendingDndNextScene = null;
        pendingDndDecisionResolveSpeechText = null;
        pendingDndDecisionResolveSpoken = false;
        return;
      }
    }
    
    // Regular story auto-advance
    tryPresentPendingDndNextScene();
  }
});

executionEngine.on('speech-error', () => {
  aiStatusManager.onSpeakingComplete(); // Reset on error
  responseStartTime = null;
});

// Update status manager with director state changes
let previousMode: string = director.getState().mode;
director.on('mode-changed', (mode: string) => {
  aiStatusManager.updateMode(mode);
  // Update execution engine mode for TTS filtering
  executionEngine.setMode(mode as any);
  // Enable/disable UwU TTS transformation
  ttsManager.setUwUMode(false);
  // Track mode change in analytics
  analyticsManager.recordModeChange(previousMode, mode);
  previousMode = mode;
  if (isCopilotMode(mode)) {
    startCopilotServices();
  } else {
    stopCopilotServices();
  }
});

director.on('event-selected', () => {
  // Update queue depth when event is selected
  const queueDepth = director.getQueueDepth();
  aiStatusManager.updateQueueDepth(queueDepth);
});

// Start Trivia API server (default 3010 — avoid 3002 overlay, 3003 dev API, 3004+ other controller APIs)
const triviaAPIPort = parseInt(process.env.TRIVIA_API_PORT || '3010', 10);
createTriviaAPI(triviaManager, bulkAwarder, triviaAPIPort, questionGenerator);

// Start AI Status API server
const aiStatusAPIPort = parseInt(process.env.AI_STATUS_API_PORT || '3004', 10);
void sanitizeOutputDeviceOnStartup();

function applyRavenPoweredOff(): void {
  ravenPower.rememberModeBeforeDisable(director.getState().mode);
  stopCopilotServices();
  hostVoiceListener.stop();
  ttsManager.clearQueue();
  director.clearQueue();
  director.setMode('MUTED' as any);
}

ravenPower.on('disabled', () => {
  applyRavenPoweredOff();
});

ravenPower.on('enabled', (payload?: { restoreMode?: string | null }) => {
  const restore = payload?.restoreMode;
  if (restore && restore !== 'MUTED') {
    director.setMode(restore as any);
  } else if (isVoiceOnlyMode()) {
    director.setMode('COPILOT' as any);
  } else {
    director.setMode('JUST_CHATTING' as any);
  }
});

if (!ravenPower.isEnabled()) {
  applyRavenPoweredOff();
}

createAIStatusAPI(aiStatusManager, director, aiStatusAPIPort, {
  listDevices: () => hostVoiceListener.listDevices(),
  getDevice: () => hostVoiceListener.getPreferredDevice() || hostVoiceListener.getActiveDevice() || '',
  isListening: () => hostVoiceListener.isRunning(),
  setDevice: async (name: string) => {
    const result = await hostVoiceListener.setPreferredDevice(name);
    saveCopilotMic(result.device || name);
    return result;
  },
}, {
  listDevices: () => listPlaybackDevices(),
  getDevice: () => loadSavedOutputDevice(),
  setDevice: async (name: string) => {
    saveOutputDevice(name);
    return { device: loadSavedOutputDevice() };
  },
}, ravenPower);

// Start ElevenLabs Voices API (for listing available voices)
const elevenLabsVoicesAPIPort = parseInt(process.env.ELEVENLABS_VOICES_API_PORT || '3008', 10);
createElevenLabsVoicesAPI(config.tts, elevenLabsVoicesAPIPort);


// Start Book Reading API server
const bookReadingAPIPort = parseInt(process.env.BOOK_READING_API_PORT || '3009', 10);
createBookReadingAPI({
  port: bookReadingAPIPort,
  bookReadingManager,
});

// Start Analytics API server
const analyticsAPIPort = parseInt(process.env.ANALYTICS_API_PORT || '3005', 10);
createAnalyticsAPI(analyticsManager, director, tokenTracker, analyticsAPIPort);

// Decision overlay (for persistent on-screen choices / voting windows)
const decisionManager = new DecisionManager();
// Voting manager (for D&D decisions)
const votingManager = new VotingManager({
  voteCooldownMs: parseInt(process.env.VOTE_COOLDOWN_MS || '3000', 10),
  bitsToInfluence: parseInt(process.env.BITS_TO_INFLUENCE || '100', 10),
  maxInfluencePerUser: parseInt(process.env.MAX_INFLUENCE_PER_USER || '5', 10),
  maxTotalBitsInfluence: parseInt(process.env.MAX_TOTAL_BITS_INFLUENCE || '50', 10),
});

// Decision API (needs votingManager for tallies)
const decisionAPIPort = parseInt(process.env.DECISION_API_PORT || '3006', 10);
createDecisionAPI(decisionManager, decisionAPIPort, votingManager, triviaManager);

// D&D Game Manager
const dndGameManager = new DndGameManager({
  userDataPath: config.virtualdeck.userDataPath || process.env.APPDATA || process.env.HOME || '.',
  decisionManager,
});

// D&D Narration Manager
const dndNarrationManager = new DndNarrationManager();
const musicManager = new MusicManager('./dnd-music');

// D&D API
const dndAPIPort = parseInt(process.env.DND_API_PORT || '3007', 10);
createDndAPI(dndGameManager, dndAPIPort, dndNarrationManager, director, decisionManager, ttsManager, musicManager);

// Handle episode advancement narrations
dndGameManager.on('episode-advanced', async (data: any) => {
  console.log(`🎬 Episode ${data.episode} started - triggering narrations`);

  try {
    // Clear TTS queue to ensure clean narration
    if (ttsManager && typeof ttsManager.clearQueue === 'function') {
      ttsManager.clearQueue();
      console.log('🗑️ Cleared TTS queue for episode narration');
    }

    // Brief pause to ensure TTS is clear
    await new Promise(resolve => setTimeout(resolve, 500));

    // First, narrate the "Previously On" recap if available
    if (data.recapNarration && dndNarrationManager?.isActive()) {
      console.log('📜 Narrating "Previously On" recap...');

      // Use TTS manager directly to bypass director event selection
      await ttsManager.speak(data.recapNarration, 'narrative', 0); // Priority 0 = highest

      // Wait for recap to complete (estimated time based on text length)
      const estimatedRecapTime = Math.max(8000, data.recapNarration.length * 60); // ~60ms per character, minimum 8 seconds
      console.log(`⏳ Waiting ~${Math.round(estimatedRecapTime/1000)}s for recap narration...`);
      await new Promise(resolve => setTimeout(resolve, estimatedRecapTime));
    }

    // Brief pause between narrations
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Then narrate the episode opening
    if (data.openingNarration && dndNarrationManager?.isActive()) {
      console.log('🎭 Narrating episode opening...');

      // Use TTS manager directly for opening narration too
      await ttsManager.speak(data.openingNarration, 'narrative', 0); // Priority 0 = highest
      console.log('🎭 Episode opening narration completed');
    }
  } catch (err) {
    console.error('❌ Error during episode narration:', err);
  }
});

// Track current D&D scene (if active)
let currentDndScene: any = null;

// Sync voting manager with decision state
decisionManager.on('decision-opened', (state) => {
  votingManager.setDecisionState(state);
  console.log(`🎲 Decision opened: ${state.title || 'Make a choice'}`);
  console.log(`   Options: ${state.options.map((o: { id: string; label: string }) => `${o.id}: ${o.label}`).join(', ')}`);
  console.log(`   ✅ Choices are now visible in overlay`);
  
  // Update narration context with decision state so the host knows the options
  if (dndNarrationManager.isActive()) {
    dndNarrationManager.updateContext({
      decisionState: state,
      campaignState: dndGameManager.getState(),
    });
    console.log(`📋 Updated narration context with decision state`);
  }
  
  // Don't trigger narration here - wait for scene-presented event
  // This ensures choices appear FIRST, then narration happens
});

decisionManager.on('decision-closed', (state) => {
  // Resolve votes
  const winner = votingManager.getWinner();
  const tallies = votingManager.getTallies();
  
  console.log(`⏰ Decision window closed`);
  if (winner) {
    console.log(`✅ Winner: Option ${winner}`);
    for (const [optionId, tally] of tallies.entries()) {
      console.log(`   ${optionId}: ${tally.votes} votes, ${tally.influence} influence`);
    }
    
    // Resolve D&D scene if active
    if (currentDndScene) {
      const campaignState = dndGameManager.getState();
      // Capture scene before it's cleared
      const resolvedScene = currentDndScene;
      
      // Handle combat scenes differently
      if (resolvedScene.type === 'combat' && campaignState?.combat.active) {
        // Process combat action
        const option = resolvedScene.options.find((opt: any) => opt.id === winner);
        const actionKeyword = option?.keyword?.toLowerCase() || option?.label?.toLowerCase() || '';
        
        console.log(`⚔️ Processing combat action: ${option?.label} (keyword: ${actionKeyword})`);
        const combatResult = dndGameManager.processCombatAction(actionKeyword);
        
        if (combatResult.success) {
          // Process enemy turn
          const enemyTurn = dndGameManager.processEnemyTurn();
          
          // Check win/loss conditions
          const combatWon = dndGameManager.isCombatWon();
          const combatLost = dndGameManager.isCombatLost();
          
          if (combatWon) {
            console.log(`🎉 Combat won! All enemies defeated.`);
            // Award XP before ending combat (capture enemy count)
            const enemyCount = campaignState.combat.enemies.length;
            const xpGained = enemyCount * 50;
            for (const char of campaignState.party.characters) {
              char.xp = (char.xp || 0) + xpGained;
            }
            dndGameManager.endCombat();
            campaignState.lastPlayedAt = Date.now();
            dndGameManager.saveCampaign();
          } else if (combatLost) {
            console.log(`💀 Combat lost! All party members unconscious.`);
            dndGameManager.endCombat();
          }
          
          // Create combat narration combining party action + enemy turn + status
          const combatNarration = `${combatResult.narration} ${enemyTurn.narration}${combatWon ? ' Victory! The party has defeated all enemies!' : combatLost ? ' Defeat! The party has fallen!' : ` Round ${campaignState.combat.round} continues.`}`;
          
          // Trigger narration
          if (dndNarrationManager.isActive()) {
            const combatNarrationEvent: StreamEvent = {
              id: `dnd-combat-${Date.now()}`,
              source: 'system',
              type: 'timer_tick',
              timestamp: Date.now(),
              priority: 1,
              message: combatNarration,
              meta: {
                isDndNarration: true,
                narrationType: 'combat-action',
                bypassSpeakCooldown: true,
              },
            };
            
            pendingDndDecisionResolveSpeechText = combatNarration;
            pendingDndDecisionResolveSpoken = false;
            
            eventBus.emitEvent(combatNarrationEvent);
            director.processEvent(combatNarrationEvent).catch(err => {
              console.error('❌ Error processing combat narration:', err);
            });
            
            // If combat continues, generate next combat round scene
            // Use speech-complete event to trigger next round (like regular story flow)
            if (!combatWon && !combatLost) {
              // Generate next combat round in parallel while narration plays
              (async () => {
                try {
                  const stateNow = dndGameManager.getState();
                  // Only generate if combat is still active
                  if (!stateNow?.combat?.active) {
                    console.log(`⚠️ Combat ended while generating next round`);
                    return;
                  }
                  
                  // Check healing resources
                  const healingResources = dndGameManager.hasHealingResources();
                  const hasSpells = healingResources.hasSpells;
                  const hasItems = healingResources.hasItems;

                  // Create varied combat round descriptions based on round number and enemy status
                  const roundDescriptions = [
                    'The battle rages on as both sides press their advantage.',
                    'Weapons clash and spells crackle through the air.',
                    'The fight intensifies as wounds begin to tell.',
                    'Combatants maneuver for better position as the struggle continues.',
                    'Blood and magic fill the air as the battle reaches a fever pitch.',
                    'The tide of battle shifts with each swing and spell.',
                    'Adrenaline surges as the fight demands everything from the warriors.',
                    'Strategy and desperation drive the combatants forward.',
                    'The battleground becomes a chaotic dance of death.',
                    'Raw power and cunning determine the next moments of the fight.'
                  ];

                  const roundTitle = `Round ${stateNow.combat.round + 1} - Combat Intensifies`;
                  const roundDesc = roundDescriptions[stateNow.combat.round % roundDescriptions.length];

                  const combatPrompt = [
                    'You are the Dungeon Master narrating a D&D combat round.',
                    'Return ONLY valid JSON:',
                    '{',
                    '  "type": "combat",',
                    '  "title": "' + roundTitle + '",',
                    '  "description": "' + roundDesc + ' ' + (stateNow.combat.enemies.length > 1 ?
                      `The remaining ${stateNow.combat.enemies.length} enemies fight with renewed determination.` :
                      'The last enemy fights desperately for survival.') + '",',
                    '  "options": [',
                    '    {"id":"A","label":"Press the attack","keyword":"attack","outcome":"The party continues their assault."},',
                    '    {"id":"B","label":"Take defensive positions","keyword":"defend","outcome":"The party focuses on defense."},',
                    hasSpells ? '{"id":"C","label":"Unleash magical power","keyword":"cast","outcome":"The party casts a powerful spell."},' : '',
                    hasSpells ? '{"id":"D","label":"Heal the wounded","keyword":"heal","outcome":"The party casts healing magic."},' : '',
                    hasItems ? '{"id":"E","label":"Use healing resources","keyword":"item","outcome":"The party uses available healing items."},' : '',
                    '    {"id":"F","label":"Attempt to flee","keyword":"flee","outcome":"The party tries to escape the battle."}',
                    '  ]',
                    '}',
                    '',
                    'COMBAT ROUND RULES:',
                    '- Vary the action descriptions based on the current situation',
                    '- Include flee option when enemies are weakened or party is hurt',
                    '- Make descriptions reflect the current battle state and round number',
                    hasSpells && hasItems ? '- Include all options: Attack, Defend, Cast Spell, Heal, Use Item, Flee' :
                    hasSpells && !hasItems ? '- Include: Attack, Defend, Cast Spell, Heal, Flee' :
                    !hasSpells && hasItems ? '- Include: Attack, Defend, Use Item, Flee' :
                    '- Include: Attack, Defend, Flee',
                    '- Maximum 6 options total',
                    '- Make flee more tempting if party HP is low or many enemies remain'
                  ].join('\n');
                  
                  const partyLine = stateNow?.party?.characters
                    ?.map((c: any) => `${c.name}(${c.class} L${c.level}, HP ${c.hp}/${c.maxHp})`)
                    .join(', ');
                  
                  const enemyLine = stateNow?.combat?.enemies
                    ?.map((e: any) => `${e.name}(HP ${e.hp}/${e.maxHp}, AC ${e.ac})`)
                    .join(', ');
                  
                  const userPrompt = [
                    'COMBAT STATE:',
                    `- Round: ${stateNow?.combat?.round || 1}`,
                    `- Party: ${partyLine || 'Unknown'}`,
                    `- Enemies: ${enemyLine || 'None'}`,
                    '',
                    'TASK:',
                    'Write a brief combat scene description and 3 combat action options.',
                  ].join('\n');
                  
                  const nextCombatScene = await llmClient.generateJsonObject<SceneTemplate>(combatPrompt, userPrompt);
                  if (nextCombatScene?.title && nextCombatScene?.description) {
                    // Store the next combat scene to present after speech completes
                    pendingDndNextScene = nextCombatScene;
                    console.log(`⚔️ Next combat round generated: "${nextCombatScene.title}" - will present after narration completes`);
                  }
                } catch (err: any) {
                  console.error('❌ Failed to generate next combat round:', err);
                }
              })();
            }
          }
        }
      } else {
        // Handle tension scenes specially
        if (resolvedScene.type === 'tension') {
          console.log(`🎭 Resolving tension scene: "${resolvedScene.title}"`);
          const tensionResult = dndGameManager.processTensionResolution(resolvedScene, winner);

          if (tensionResult.triggersCombat && tensionResult.enemies) {
            // Tension escalated to combat
            console.log(`⚔️ Tension escalated to combat! Starting combat with ${tensionResult.enemies.length} enemies`);
            dndGameManager.startCombat(tensionResult.enemies);

            // Create a new combat scene to present
            const combatScene: SceneTemplate = {
              type: 'combat',
              title: `${resolvedScene.title} - Combat!`,
              description: tensionResult.narration + ' The confrontation turns violent!',
              options: [
                { id: 'A', label: 'Attack the enemies', keyword: 'attack', outcome: 'The party attacks.' },
                { id: 'B', label: 'Take defensive positions', keyword: 'defend', outcome: 'The party defends.' },
                { id: 'C', label: 'Attempt to flee', keyword: 'flee', outcome: 'The party tries to escape.' }
              ]
            };

            // Present the combat scene immediately
            dndGameManager.presentScene(combatScene, 20000); // 20 seconds for combat
            console.log(`✅ Combat scene presented after tension resolution`);
          } else {
            // Tension resolved peacefully
            dndGameManager.resolveDecision(winner, {
              ...resolvedScene,
              options: resolvedScene.options?.map((opt: any) =>
                opt.id === winner ? { ...opt, outcome: tensionResult.narration } : opt
              )
            });
          }
        } else {
        // Regular scene resolution
        dndGameManager.resolveDecision(winner, resolvedScene);

        // Check if this completes an episode goal (could trigger automatic advancement)
        // For now, this is manual via API
        }
        
        // Trigger host to narrate decision resolution if in D&D mode
        if (dndNarrationManager.isActive()) {
          console.log(`🎤 Generating decision resolution narration...`);
          console.log(`   Winner: ${winner}`);
          console.log(`   Tallies:`, Array.from(tallies.entries()).map(([id, t]) => `${id}: ${t.votes} votes, ${t.influence} influence`).join(', '));
          
          const narrationEvent = dndNarrationManager.generateDecisionResolveNarration(
            winner,
            resolvedScene,
            tallies,
            campaignState
          );
          if (narrationEvent) {
            console.log(`✅ Narration event created: ${narrationEvent.message?.substring(0, 150)}...`);
            // Mark that we should auto-advance after THIS line finishes
            pendingDndDecisionResolveSpeechText = narrationEvent.message || null;
            pendingDndDecisionResolveSpoken = false;

            // Add to event queue for processing
            eventBus.emitEvent(narrationEvent);
            director.processEvent(narrationEvent).catch(err => {
              console.error('❌ Error processing D&D narration event:', err);
            });

          // In parallel, generate the NEXT scene (choices) via LLM so the story always moves forward.
          // We only present it after the decision-resolve audio completes.
          (async () => {
            try {
              const winnerOpt = resolvedScene.options?.find((o: any) => o.id === winner);
              const currentState = dndGameManager.getState();

              const systemPrompt = [
                'You are the Dungeon Master for a live D&D 5e campaign.',
                'Return ONLY valid JSON (no markdown) with this schema:',
                '{',
                '  "type": "travel"|"social"|"trap"|"puzzle"|"combat",',
                '  "title": string,',
                '  "description": string,',
                '  "options": [',
                '    {"id":"A","label":string,"keyword":string,"outcome":string},',
                '    {"id":"B","label":string,"keyword":string,"outcome":string},',
                '    {"id":"C","label":string,"keyword":string,"outcome":string}',
                '  ],',
                '  "enemies"?: [{"name":string,"hp":number,"maxHp":number,"ac":number}]',
                '}',
                'Rules:',
                '- description: vivid, in-world narration (2-5 sentences), NO meta, NO instructions, NO voting mention.',
                '- type="tension": Social encounters where combat is OPTIONAL - provide talk/lie/fight options.',
                '- type="encounter": Mysterious discoveries or supernatural meetings.',
                '- type="social": NPC interactions and information gathering.',
                '- type="travel": Exploration and journey choices.',
                '- type="trap": Environmental hazards and puzzles.',
                '- type="puzzle": Logic challenges and riddles.',
                '- type="combat": Direct confrontation - include "enemies" array with 1-3 enemies.',
                '- options: exactly 3, actionable, distinct choices.',
                '- outcome: 1 sentence each, in-world.',
                '- Balance: 30% combat, 70% social/tension/encounter scenes.',
              ].join('\n');

              const partyLine = currentState?.party?.characters
                ?.map((c: any) => `${c.name}(${c.class} L${c.level}, HP ${c.hp}/${c.maxHp})`)
                .join(', ');

              const historyLines = Array.isArray(currentState?.story?.history)
                ? currentState.story.history.slice(-6)
                : [];

              const campaignSeed = Number(currentState?.story?.flags?.campaignSeed) || 0;
              const sceneNo = Number(currentState?.story?.sceneNumber) || 0;
              const stylePalette = [
                'mysterious folk-horror (ominous, subtle, uncanny)',
                'high-adventure pulp (bold, fast, swashbuckling)',
                'political intrigue (secrets, leverage, factions)',
                'weird magic (surreal, arcane consequences)',
                'dark fairy-tale (whimsical but dangerous)',
                'heist energy (plans, complications, cleverness)',
                'ancient ruins exploration (puzzles, traps, lore)',
                'frontier survival (weather, scarcity, hard choices)',
              ];
              const styleTag = stylePalette.length ? stylePalette[(campaignSeed + sceneNo) % stylePalette.length] : 'varied';

              // Sometimes use predefined scene templates for variety (30% chance)
              let nextScene: SceneTemplate & { enemies?: Array<{ name: string; hp: number; maxHp: number; ac: number }> };

              if (Math.random() < 0.3 && SCENE_TEMPLATES.length > 0) {
                // Use a random scene template
                const template = getRandomSceneTemplate(
                  [], // No excluded types
                  undefined, // Any difficulty
                  currentState?.story?.location || undefined // Location context
                );

                if (template) {
                  nextScene = { ...template };
                  console.log(`🎭 Using predefined scene template: "${template.title}" (${template.type})`);
                } else {
                  // Fallback to LLM generation
                  // Get campaign structure info
                  const episodeInfo = dndGameManager.getEpisodeInfo();
                  const campaignContext = episodeInfo ? [
                    `CAMPAIGN OVERVIEW:`,
                    `- Episode ${episodeInfo.currentEpisode}/${episodeInfo.totalEpisodes}`,
                    `- Episode Goal: ${episodeInfo.goal}`,
                    `- Campaign Goal: ${episodeInfo.campaignGoal}`,
                    ''
                  ].join('\n') : '';

                  const userPrompt = [
                    'STATE:',
                    `- Location: ${currentState?.story?.location || 'Unknown'}`,
                    `- Party: ${partyLine || 'Unknown party'}`,
                    `- Scene number: ${currentState?.story?.sceneNumber || 0}`,
                    `- Campaign seed: ${campaignSeed}`,
                    `- Style tag: ${styleTag}`,
                    campaignContext,
                    'RECENT STORY (do not repeat these beats/titles):',
                    historyLines.length ? historyLines.map(l => `- ${l}`).join('\n') : '- (none)',
                    '',
                    'LAST DECISION:',
                    `- Chosen option: ${winner} - ${winnerOpt?.label || 'Unknown'}`,
                    `- Outcome so far: ${winnerOpt?.outcome || ''}`,
                    '',
                    'TASK:',
                    'Write the next scene and 3 choices (A, B, C).',
                    'SCENE TYPE OPTIONS:',
                    '- "tension": Social encounters where combat is OPTIONAL (talk/lie/fight choices)',
                    '- "encounter": Mysterious meetings or discoveries',
                    '- "social": NPC conversations and information gathering',
                    '- "travel": Exploration and journey choices',
                    '- "trap": Environmental hazards and puzzles',
                    '- "puzzle": Logic challenges and riddles',
                    '- "combat": Direct confrontation with enemies',
                    '',
                    'IMPORTANT RULES:',
                    '- Use "tension" scenes frequently for social combat options',
                    '- Progress toward the episode goal: ' + (episodeInfo?.goal || 'Continue the adventure'),
                    '- Balance combat (30%) with social/tension scenes (70%)',
                    '- Advance the situation, stakes, or location',
                    '- Introduce new NPCs, complications, or story elements',
                    '- Do NOT restate the previous scene',
                  ].join('\n');

                  nextScene = await llmClient.generateJsonObject<SceneTemplate & { enemies?: Array<{ name: string; hp: number; maxHp: number; ac: number }> }>(systemPrompt, userPrompt);
                }
              } else {
                // Use LLM generation
                const userPrompt = [
                  'STATE:',
                  `- Location: ${currentState?.story?.location || 'Unknown'}`,
                  `- Party: ${partyLine || 'Unknown party'}`,
                  `- Scene number: ${currentState?.story?.sceneNumber || 0}`,
                  `- Campaign seed: ${campaignSeed}`,
                  `- Style tag: ${styleTag}`,
                  '',
                  'RECENT STORY (do not repeat these beats/titles):',
                  historyLines.length ? historyLines.map(l => `- ${l}`).join('\n') : '- (none)',
                  '',
                  'LAST DECISION:',
                  `- Chosen option: ${winner} - ${winnerOpt?.label || 'Unknown'}`,
                  `- Outcome so far: ${winnerOpt?.outcome || ''}`,
                  '',
                  'TASK:',
                  'Write the next scene and 3 choices (A, B, C).',
                  'If the story naturally leads to combat (enemies appear, ambush, etc.), use type="combat" and include enemies.',
                  'Otherwise, use type="travel", "social", "trap", or "puzzle" as appropriate.',
                  'IMPORTANT: Progress the story. Advance the situation, stakes, or location. Do NOT restate the previous scene.',
                  'VARIETY: Introduce at least ONE new named NPC, landmark, or faction OR a surprising complication that fits the style tag.',
                ].join('\n');

                nextScene = await llmClient.generateJsonObject<SceneTemplate & { enemies?: Array<{ name: string; hp: number; maxHp: number; ac: number }> }>(systemPrompt, userPrompt);
              }
              if (!nextScene?.title || !nextScene?.description || !Array.isArray((nextScene as any).options)) {
                throw new Error('LLM returned invalid scene shape');
              }

              // If combat scene, start combat before presenting (only if not already in combat)
              const nextState = dndGameManager.getState();
              if (nextScene.type === 'combat' && (nextScene as any).enemies && Array.isArray((nextScene as any).enemies) && !nextState?.combat.active) {
                const enemies = (nextScene as any).enemies;
                console.log(`⚔️ Combat scene detected! Starting combat with ${enemies.length} enemies: ${enemies.map((e: any) => e.name).join(', ')}`);
                dndGameManager.startCombat(enemies);
              }

              pendingDndNextScene = nextScene;
              console.log(`🧭 Next scene generated: "${nextScene.title}" (${nextScene.type}), options=${nextScene.options.length}`);

              // If the resolve line already finished, present immediately.
              tryPresentPendingDndNextScene();
            } catch (err: any) {
              console.error('❌ Failed to generate next D&D scene:', err?.message || err);
            }
          })();
          } else {
            console.log(`⚠️ No narration event generated`);
          }
        }
      }
      
      currentDndScene = null;
    }
  } else {
    console.log(`⚠️ No votes received`);
  }
  
  votingManager.setDecisionState(null);
});

// Store current scene when presented
dndGameManager.on('scene-presented', (scene) => {
  console.log(`🎬 Scene presented: ${scene.title || 'Untitled'}`);
  currentDndScene = scene;
  
  const campaignState = dndGameManager.getState();
  const decisionState = decisionManager.getState();
  
  // Update narration context with scene AND decision state
  dndNarrationManager.updateContext({
    currentScene: scene,
    campaignState: campaignState,
    decisionState: decisionState.active ? decisionState : null,
  });
  
  // Trigger narration AFTER choices are already visible
  // Flow: Decision opens → Choices appear → Narration starts
  console.log(`🎬 Scene-presented handler: decisionState.active=${decisionState.active}, dndNarrationManager.isActive()=${dndNarrationManager.isActive()}`);
  console.log(`   Scene type: ${scene.type}, Scene title: ${scene.title}`);
  
  if (decisionState.active && dndNarrationManager.isActive()) {
    console.log(`🎤 Choices are visible, now triggering narration...`);
    console.log(`   Scene options: ${scene.options?.map((o: any) => `${o.id}: ${o.label}`).join(', ') || 'none'}`);
    
    // Small delay to ensure overlay has rendered choices
    setTimeout(() => {
      const narrationEvent = dndNarrationManager.generateSceneOpenNarration(scene, campaignState);
      if (narrationEvent) {
        console.log(`✅ Narration event created: ${narrationEvent.message?.substring(0, 150)}...`);
        console.log(`   Event meta: isDndNarration=${narrationEvent.meta?.isDndNarration}, narrationType=${narrationEvent.meta?.narrationType}`);
        eventBus.emitEvent(narrationEvent);
        director.processEvent(narrationEvent).catch(err => {
          console.error('❌ Error processing D&D narration event:', err);
        });

        // Start appropriate background music for the scene
        setTimeout(() => {
          musicManager.playForScene(scene, campaignState).catch(err => {
            console.debug('🎵 No suitable music track found for scene:', err?.message || 'Unknown error');
          });
        }, 1000); // Start music 1 second after narration begins
      } else {
        console.warn(`⚠️ No narration event generated! isDndMode=${dndNarrationManager.isActive()}`);
      }
    }, 200); // 200ms delay to ensure overlay has updated
  } else {
    console.warn(`⚠️ Narration not triggered: decisionState.active=${decisionState.active}, dndNarrationManager.isActive()=${dndNarrationManager.isActive()}`);
  }
});

decisionManager.on('decision-cleared', () => {
  votingManager.setDecisionState(null);
  currentDndScene = null;
});

// Track analytics snapshots periodically (every 10 seconds)
setInterval(() => {
  const state = director.getState();
  analyticsManager.takeSnapshot(
    state.queueDepth,
    state.mode,
    state.activeUsers.size
  );
}, 10000); // Every 10 seconds

// Check decision state periodically (to detect when windows close)
setInterval(() => {
  decisionManager.getState(); // This will trigger 'decision-closed' event if needed
  votingManager.cleanup(); // Clean up expired bits credit
}, 1000); // Every second

// Periodic stale-guard telemetry summary for live tuning.
setInterval(() => {
  if (!staleGuardMetrics.hasNewDataSinceLastLog()) return;
  const snapshot = staleGuardMetrics.snapshot();
  console.log(
    `📊 Stale guard metrics: total=${snapshot.total} kept=${snapshot.kept} skipped=${snapshot.skipped} ` +
    `reasons=${JSON.stringify(snapshot.reasons)}`
  );
  staleGuardMetrics.markLogged();
}, STALE_GUARD_METRICS_LOG_MS);

// Listen for chat messages to process trivia answers, voting, and track analytics
eventBus.on('stream-event', async (event: StreamEvent) => {
  // Check if event should be ignored (bots, etc.) BEFORE processing
  if (viewerIgnore.isIgnored(event)) {
    const who = event.user?.displayName || event.user?.name || 'unknown';
    if (process.env.IGNORE_DEBUG === '1' || process.env.DEBUG_IGNORE === '1') {
      console.log(`🙈 [Event Bus] Ignored event from ${who}: ${event.type}`);
    }
    return; // Don't process ignored events
  }

  // Viewer preferred name / pronunciation (!callme, !pronounce, etc.) — before analytics so commands are not stored as chat snippets
  if (event.type === 'chat_message' && event.message && event.user?.name) {
    if (viewerRelationships.tryHandleNamePreferenceChatCommand(event.user.name, event.message)) {
      (event as any)._processed = true;
      return;
    }
  }
  
  // Track chat messages for top chatters
  if (event.type === 'chat_message' && event.user?.name) {
    analyticsManager.recordChatMessage(event.user.name);
    conversationHooks.onChatEvent(event);
    clipBait.onEvent(event);

    // Track viewer relationships for personalization
    if (event.message) {
      viewerRelationships.onChatMessage(event.user.name, event.user.displayName || event.user.name || 'Unknown', event.message);
    }

    // Update emotional state based on events
    emotionalState.processEvent(event);


    // Update stream energy tracking
    streamEnergy.recordEvent(event);

    // Track potential running jokes from chat
    if (event.message) {
      // Simple heuristic: if message contains laughter indicators or references previous content
      const hasLaughter = /\b(haha|lol|lolz|kek|rofl|lmfao|lmao)\b/i.test(event.message);
      const hasCallback = /\b(remember|earlier|before|last time|that time)\b/i.test(event.message);

      if (hasLaughter || hasCallback) {
        runningJokes.recordJoke(
          event.message,
          hasLaughter ? 'joke' : 'callback',
          [event.user?.name || 'unknown'],
          `From chat: ${event.user?.displayName || event.user?.name || 'Viewer'}`,
          ['chat']
        );
      }

      // Learn cultural references from chat
      culturalRelevance.learnFromChat(event.message, event.user?.name || 'unknown');

      // Learn community mythology from chat
      communityMythology.learnFromChat(event.message, event.user?.name || 'unknown', event.type);
    }
  }

  // If chat is popping off, drop a rare “clip it” line (Just Chatting only).
  // Keep it short and non-spammy via cooldown.
  const isDndModeActive = director.getState().mode === 'DND' || dndNarrationManager.isActive();
  const currentModeForClip = director.getState().mode;
  if (!isDndModeActive && currentModeForClip !== 'MUTED' && currentModeForClip !== 'SAFE') {
    if (clipBait.shouldTrigger()) {
      clipBait.markTriggered();
      const lines = [
        "Chat is POPPING off—somebody clip that.",
        "Nahhh that's a clip. 100%.",
        "Hold up—clip that, I’m begging.",
        "This is exactly why I love you guys. Clip it.",
      ];
      const text = lines[Math.floor(Math.random() * lines.length)];
      executionEngine.execute({
        type: 'SPEAK',
        speak: { text, mood: 'excited', urgency: 'low' },
        debug: { reason: 'clip-bait (chat spike)' },
      }).catch(() => {});
    }
  }
  
  // Segment gating:
  // Keep "Just Chatting" clean. Only apply D&D-specific suppression/command handling
  // when D&D mode is explicitly active.
  // (computed above as isDndModeActive)

  // Suppress non-D&D chat messages during combat to avoid interrupting narration
  if (event.type === 'chat_message' && event.message && event.user) {
    const campaignState = dndGameManager.getState();
    const isCombatActive = campaignState?.combat?.active === true;
    
    // If combat is active and this is not a vote command, suppress the chat message
    if (isDndModeActive && isCombatActive && !event.message.trim().match(/^!vote\s+/i)) {
      console.log(`⚔️ [Combat] Suppressing chat message during combat: "${event.message.substring(0, 50)}..."`);
      (event as any)._processed = true;
      return; // Skip processing this chat message
    }
  }
  
  // Process voting commands (!vote, !boost) - MUST happen before Director processes
  if (event.type === 'chat_message' && event.message && event.user) {
    const message = event.message.trim();
    console.log(`💬 [Event Bus] Chat message received: "${message}" from ${event.user.displayName || event.user.name}`);

    // Check if a decision window is active (D&D or Trivia)
    const decisionActive = decisionManager.getState().active === true;
    const triviaStatus = triviaManager.getSessionStatus();
    const isTriviaActive = triviaStatus.active && triviaStatus.currentQuestion?.options && triviaStatus.currentQuestion.options.length >= 2;
    
    // Check for !vote command (works for both D&D and Trivia multiple-choice)
    if (message.match(/^!vote\s+/i)) {
      if ((!isDndModeActive && !isTriviaActive) || !decisionActive) {
        return; // Not in voting mode right now; don't swallow the message
      }
      console.log(`🗳️ [Vote] Detected vote command from ${event.user.displayName || event.user.name}: ${message}`);
      const vote = votingManager.processChatMessage(event);
      if (vote) {
        const tallies = votingManager.getTallies();
        const tally = tallies.get(vote.optionId);
        console.log(`🗳️ ✅ Vote registered: ${vote.displayName} voted ${vote.optionId} (${tally?.influence || 0} total influence)`);
        
        // If trivia is active, also submit as trivia answer
        if (isTriviaActive && triviaStatus.currentQuestion) {
          const triviaResult = triviaManager.submitAnswer(
            event.user.name || 'unknown',
            event.user.displayName || event.user.name || 'unknown',
            vote.optionId, // Use the voted option (A/B/C/D)
            event.user.id
          );
          if (triviaResult.accepted) {
            console.log(`📝 Trivia: ${event.user.displayName || event.user.name} answered via vote: ${vote.optionId}`);
          }
        }
        
        // Mark event as processed so Director doesn't handle it
        (event as any)._processed = true;
        return; // Skip further processing - vote command handled
      } else {
        console.log(`🗳️ ❌ Vote attempt failed: ${event.user.displayName || event.user.name} - ${message}`);
        // Still mark as processed to prevent LLM from responding to failed vote
        (event as any)._processed = true;
        return;
      }
    }
    
    // Check for !boost command
    if (message.match(/^!boost\s+/i)) {
      if ((!isDndModeActive && !isTriviaActive) || !decisionActive) {
        return; // Not in voting mode right now; don't swallow the message
      }
      if (votingManager.processBoostCommand(event)) {
        console.log(`💎 Boost applied: ${event.user.displayName || event.user.name}`);
        (event as any)._processed = true;
        return; // Skip further processing
      }
    }
  }
  
  // Process channel point redeems for voting (alternative to !vote commands)
  if (event.type === 'channel_point_redeem' && event.redeemTitle && event.user) {
    // Only treat redeems as D&D voting when a D&D decision window is active.
    const decisionActive = decisionManager.getState().active === true;
    if (!isDndModeActive || !decisionActive) {
      return;
    }
    const redeemTitle = event.redeemTitle.trim().toLowerCase();
    console.log(`🎫 [Redeem] Processing redeem: "${redeemTitle}" from ${event.user.displayName || event.user.name}`);
    
    // Check if redeem matches a vote option (e.g., "Vote A", "Vote Forest", "Option A")
    const voteMatch = redeemTitle.match(/(?:vote|option)\s*([a-d])|(forest|town|mountain|cross|investigate|detour)/i);
    if (voteMatch) {
      const choice = voteMatch[1] || voteMatch[2];
      console.log(`🎫 [Redeem] Matched vote choice: ${choice}`);
      
      // Create a synthetic chat message event for voting
      const syntheticEvent: StreamEvent = {
        ...event,
        type: 'chat_message',
        message: `!vote ${choice}`,
      };
      
      const vote = votingManager.processChatMessage(syntheticEvent);
      if (vote) {
        const tallies = votingManager.getTallies();
        const tally = tallies.get(vote.optionId);
        console.log(`🎫 ✅ Redeem vote registered: ${vote.displayName} voted ${vote.optionId} via redeem (${tally?.influence || 0} total influence)`);
        (event as any)._processed = true;
        return;
      } else {
        console.log(`🎫 ❌ Redeem vote failed: ${event.user.displayName || event.user.name} - ${redeemTitle}`);
      }
    }
  }
  
  // Process trivia answers (free-form or direct A/B/C/D)
  if (event.type === 'chat_message' && event.message && event.user) {
    const status = triviaManager.getSessionStatus();
    if (status.active && status.currentQuestion && !(event as any)._processed) {
      // Check if message looks like an answer (optional - can be configured)
      const message = event.message.trim();
      
      // Skip if this was already processed as a vote command
      if (message.match(/^!vote\s+/i)) {
        return;
      }
      
      // Check for direct A/B/C/D answer (for multiple-choice questions)
      if (status.currentQuestion.options && status.currentQuestion.options.length >= 2) {
        const directChoice = message.match(/^([ABCD])$/i);
        if (directChoice) {
          const choice = directChoice[1].toUpperCase();
          const result = triviaManager.submitAnswer(
            event.user.name || 'unknown',
            event.user.displayName || event.user.name || 'unknown',
            choice,
            event.user.id
          );
          
          if (result.accepted) {
            console.log(`📝 Trivia: ${event.user.displayName || event.user.name} ${result.isUpdate ? 'updated' : 'submitted'} answer: "${choice}"`);
            console.log(`   Total answers: ${triviaManager.getAnswerCount()}`);
            // Mark as processed to avoid duplicate handling
            (event as any)._processed = true;
            return;
          }
        }
      }
      
      // Handle free-form answers (for questions without options or typed answers)
      if (message.length > 0 && message.length < 100) { // Reasonable answer length
        const result = triviaManager.submitAnswer(
          event.user.name || 'unknown',
          event.user.displayName || event.user.name || 'unknown',
          message,
          event.user.id
        );
        
        if (result.accepted) {
          console.log(`📝 Trivia: ${event.user.displayName || event.user.name} ${result.isUpdate ? 'updated' : 'submitted'} answer: "${message}"`);
          console.log(`   Total answers: ${triviaManager.getAnswerCount()}`);
        }
      }
    }
  }
  
  // Process bits for voting influence
  if (event.type === 'bits') {
    votingManager.processBits(event);
  }
});

// Event flow: Consumer → Bus → Director → LLM → Intent → Execution
eventConsumer.on('event', async (event) => {
  if (!ravenPower.isEnabled()) {
    return;
  }
  if (viewerIgnore.isIgnored(event)) {
    const who = event.user?.displayName || event.user?.name || 'unknown';
    if (process.env.IGNORE_DEBUG === '1' || process.env.DEBUG_IGNORE === '1') {
      console.log(`🙈 Ignored event from ${who}: ${event.type}`);
    }
    return;
  }

  console.log(`📥 Event: ${event.type} from ${event.source}`);
  if (event.type === 'chat_message' && event.message) {
    console.log(`   Message: "${event.message}"`);
    console.log(`   User: ${event.user?.displayName || event.user?.name || 'unknown'}`);
    latestChatEventTimestamp = Math.max(latestChatEventTimestamp, event.timestamp || Date.now());
    latestChatEventId = event.id || latestChatEventId;
    latestChatUserName = (event.user?.name || '').toLowerCase();
    turnMemory.recordUserEvent(event);
  }
  if (event.type === 'host_voice' && event.message) {
    stampHostIdentity(event);
    turnMemory.recordUserEvent(event);
  }
  sessionMemory.onEvent(event);
  
  // Update status: event received (listening)
  aiStatusManager.onEventReceived();

  // Trigger listening animation for chat messages
  if (event.type === 'chat_message' && !isCopilotMode(director.getState().mode)) {
    avatarManager.animateConversation('listening').catch((err: any) => {
      console.warn('⚠️  Failed to animate listening:', err);
    });
  }

  // Trigger avatar animations for special events
  if (!isCopilotMode(director.getState().mode) && (event.type === 'sub' || event.type === 'gift_sub' || event.type === 'raid' ||
      event.type === 'follow' || event.type === 'bits' || event.type === 'channel_point_redeem')) {
    avatarManager.onEvent(event.type, {
      user: event.user,
      amount: event.amount,
      raiderCount: event.raiderCount,
      redeemTitle: event.redeemTitle,
    }).catch((err: any) => {
      console.warn(`⚠️  Failed to trigger animation for ${event.type}:`, err);
    });

    // Add excitement animation for special events
    avatarManager.animateConversation('excited').catch((err: any) => {
      console.warn('⚠️  Failed to animate excitement:', err);
    });
  }
  
  // Pre-filter: Check if event is safe before processing
  const preFilterResult = await safetyFilter.preFilter(event);
  if (!preFilterResult.safe) {
    console.warn(`🚫 Event blocked by safety filter: ${preFilterResult.reason}`);
    return; // Don't process unsafe events
  }
  
  // Always emit to bus first (vote handler is on the bus)
  eventBus.emitEvent(event);
  
  // Check for vote commands - if processed, skip Director
  if (event.type === 'chat_message' && event.message && event.user) {
    const message = event.message.trim();
    if (message.match(/^!vote\s+/i) || message.match(/^!boost\s+/i)) {
      // Vote commands are handled by eventBus listener, skip Director processing
      if ((event as any)._processed) {
        return; // Don't send to Director if vote was processed
      }
    }
  }
  
  // Track recent events for context
  recentEvents.push(event);
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.shift();
  }
  
  // Store important events as memories
  storeEventAsMemory(event);
  
  // Feed to Director (handles queue and selection)
  const directorResult = await director.processEvent(event);
  if (directorResult && directorResult.type === 'NOOP') {
    const reason = directorResult.debug?.reason || 'unknown';
    console.log(`⏭️ Director predictor NOOP (LLM not invoked): ${reason}`);
  }
});

/**
 * Store important events as long-term memories
 */
function storeEventAsMemory(event: StreamEvent): void {
  try {
    // Only store significant events
    if (event.type === 'sub' || event.type === 'gift_sub') {
      memoryManager.store({
        type: event.type,
        user: event.user,
        content: `${event.user?.displayName || event.user?.name || 'Someone'} subscribed!`,
        keywords: [
          event.user?.name?.toLowerCase() || '',
          event.user?.displayName?.toLowerCase() || '',
          'sub',
          'subscription',
        ].filter(Boolean),
        importance: 8,
        context: { amount: event.amount },
      });
    } else if (event.type === 'raid') {
      memoryManager.store({
        type: 'raid',
        user: event.user ? {
          name: event.user.name,
          displayName: event.user.displayName,
        } : undefined,
        content: `${event.user?.displayName || event.user?.name || 'Someone'} raided with ${event.raiderCount || 0} viewers!`,
        keywords: [
          event.user?.name?.toLowerCase() || '',
          event.user?.displayName?.toLowerCase() || '',
          'raid',
          'raided',
        ].filter(Boolean),
        importance: 9,
        context: { raiderCount: event.raiderCount },
      });
    } else if (event.type === 'channel_point_redeem') {
      memoryManager.store({
        type: 'redeem',
        user: event.user ? {
          name: event.user.name,
          displayName: event.user.displayName,
        } : undefined,
        content: `${event.user?.displayName || event.user?.name || 'Someone'} redeemed "${event.redeemTitle}"`,
        keywords: [
          event.user?.name?.toLowerCase() || '',
          event.user?.displayName?.toLowerCase() || '',
          event.redeemTitle?.toLowerCase() || '',
          'redeem',
        ].filter(Boolean),
        importance: 7,
        context: { redeemTitle: event.redeemTitle },
      });
    } else if (event.type === 'follow') {
      memoryManager.store({
        type: 'follow',
        user: event.user ? {
          name: event.user.name,
          displayName: event.user.displayName,
        } : undefined,
        content: `${event.user?.displayName || event.user?.name || 'Someone'} followed the channel`,
        keywords: [
          event.user?.name?.toLowerCase() || '',
          event.user?.displayName?.toLowerCase() || '',
          'follow',
          'follower',
        ].filter(Boolean),
        importance: 6,
      });
    } else if (event.type === 'host_voice' && event.message) {
      const who = event.user?.displayName || hostProfile.getPreferredName() || 'Host';
      memoryManager.store({
        type: 'custom',
        user: { name: HOST_LOGIN, displayName: who },
        content: `${who} said: ${event.message}`,
        keywords: [
          HOST_LOGIN,
          who.toLowerCase(),
          ...(event.message.toLowerCase().split(/\s+/) || []).filter((w) => w.length > 3),
        ]
          .filter(Boolean)
          .slice(0, 12),
        importance: 7,
        context: { source: 'host_voice' },
      });
    } else if (
      event.type === 'chat_message' &&
      (event.priority <= 2 ||
        event.meta?.streamDev === true ||
        event.user?.isStreamDev === true ||
        isStreamDev(event.user?.name))
    ) {
      const staffChat =
        event.meta?.streamDev === true ||
        event.user?.isStreamDev === true ||
        isStreamDev(event.user?.name);
      const keywords = [
        event.user?.name?.toLowerCase() || '',
        event.user?.displayName?.toLowerCase() || '',
        ...(event.message?.toLowerCase().split(/\s+/) || []).filter(w => w.length > 3),
      ].filter(Boolean);
      
      memoryManager.store({
        type: 'chat',
        user: event.user ? {
          name: event.user.name,
          displayName: event.user.displayName,
        } : undefined,
        content: event.message || '',
        keywords: keywords.slice(0, 10), // Limit keywords
        importance: staffChat ? 7 : 5,
      });
    }
  } catch (err) {
    console.error('❌ Error storing memory:', err);
  }
}

// Update knowledge context periodically
setInterval(async () => {
  try {
    const knowledgeContext = await knowledgeAPI.getKnowledgeContext();
    llmClient.updateKnowledgeContext(knowledgeContext);
  } catch (error) {
    console.warn('⚠️ Failed to update knowledge context:', error);
  }
}, 10 * 60 * 1000); // Update every 10 minutes

// Director emits when event is selected (for LLM processing)
director.on('event-selected', async (event: StreamEvent) => {
  console.log(`🎯 Director selected event: ${event.type} (priority ${event.priority})`);
  if (event.type === 'chat_message') {
    lastSelectedChatUserName = (event.user?.name || '').toLowerCase();
    logRuntimeChatDiagnostics({
      phase: 'selected',
      eventPriority: event.priority,
      userName: event.user?.name,
      messagePreview: event.message,
      ttsQueueLength: ttsManager.getQueueLength(),
      ttsPlaying: ttsManager.isCurrentlyPlaying(),
      directorQueueDepth: director.getQueueDepth(),
    });
  } else {
    lastSelectedChatUserName = '';
  }
  const selectedEventTimestamp = event.timestamp || Date.now();
  const selectedMode = director.getState().mode;
  
  // Update status: thinking started
  aiStatusManager.onThinkingStarted();

  // Trigger thinking animation
  if (!isCopilotMode(selectedMode) && !isCopilotHostVoice(event)) {
    avatarManager.animateConversation('thinking').catch((err: any) => {
      console.warn('⚠️  Failed to animate thinking:', err);
    });
  }
  
  try {
    // In D&D mode, if a decision is active, suppress generic/non-D&D timer ticks.
    // This prevents CHILL/idle banter from cutting into active D&D voting/narration.
    const currentMode = director.getState().mode;
    const decisionActive = decisionManager.getState().active === true;
    const isDndDecisionGateActive = currentMode === 'DND' && decisionActive;
    const isGenericTimerTick = event.type === 'timer_tick' && event.meta?.isDndNarration !== true;

    if (isDndDecisionGateActive && isGenericTimerTick) {
      console.log(`🛑 [DND] Suppressing non-D&D timer_tick while decision is active`);
      aiStatusManager.onThinkingComplete();
      return;
    }

    // Generate intent via LLM
    const state = director.getState();
    let workingEvent = event;
    if (isCopilotHostVoice(event)) {
      copilotHud.setStatus('thinking');
      speakCopilotLookupAck(event.message || '');
      if (needsLookup(event.message || '')) {
        try {
          workingEvent = await enrichCopilotEvent(event, gameContextTracker, streamContextManager.getContext());
        } catch (err: any) {
          console.warn('🧭 Copilot enrich failed:', err?.message || err);
        }
      } else {
        console.log('🧭 Copilot: short/chat ask — skipping screenshot + web search');
      }
    }

    const isDndFollowUp = event.type === 'timer_tick' && event.meta?.narrationType === 'follow-up';
    const continuationCue = isNarrativeContinuationCue(event.message);
    const storyAcceptance =
      event.type === 'chat_message' &&
      storyFlow.shouldForceImmediateStoryStart(event.message, event.user?.name);
    const controlPolicy = resolveControlPolicy({
      event,
      state,
      storyAcceptance,
      continuationCue,
    });
    if (event.type === 'chat_message' && ENABLE_POLICY_TRACE_LOGS) {
      console.log(
        `🧭 Policy: mode=${controlPolicy.mode} continuityCritical=${controlPolicy.continuityCritical} ` +
        `bypassCache=${controlPolicy.bypassCache} staleGraceMs=${controlPolicy.staleGraceMs}`
      );
    }
    
    // Check cache first (cost optimization)
    // IMPORTANT: message-less timer_tick events MUST NOT share a cache key,
    // otherwise one cached "idle banter" line will be replayed forever.
    const isMessageLessTimerTick = event.type === 'timer_tick' && !event.message;

    const cacheKey = buildCacheKey({
      eventType: event.type,
      mode: controlPolicy.mode,
      message: event.message,
      source: event.source,
      userName: event.user?.name,
      eventId: event.id,
    });

    const chatCacheDisabled =
      event.type === 'chat_message' && (process.env.RESPONSE_CACHE_CHAT_MESSAGES || '1').trim() === '0';
    const shouldUseCache =
      !isDndFollowUp && !isMessageLessTimerTick && !controlPolicy.bypassCache && !chatCacheDisabled && !isCopilotHostVoice(event);
    if (event.type === 'chat_message' && !shouldUseCache) {
      console.log(
        `💾 Cache bypass: dndFollowUp=${isDndFollowUp} messageLessTimerTick=${isMessageLessTimerTick} policyBypass=${controlPolicy.bypassCache} chatCacheOff=${chatCacheDisabled}`
      );
    }
    const cachedIntent = shouldUseCache ? responseCache.get(cacheKey) : undefined;
    
    if (cachedIntent) {
      // Continuity-safe replay guard:
      // Avoid reusing old "offer" style lines when current turn isn't explicitly a story request.
      if (ENABLE_CACHE_CONTINUITY_GUARD && shouldSkipCachedIntentReplay({
        cachedIntentType: cachedIntent.type,
        cachedText: cachedIntent.speak?.text,
        currentMessage: event.message,
      })) {
        console.log(`💾 Cache guard: skipping offer-like cached intent for non-story turn.`);
      } else {
      console.log(`💾 Using cached response (saved API call)`);
      if (event.type === 'chat_message') {
        logRuntimeChatDiagnostics({
          phase: 'cache_hit',
          eventPriority: event.priority,
          userName: event.user?.name,
          messagePreview: event.message,
          intent: cachedIntent,
          ttsQueueLength: ttsManager.getQueueLength(),
          ttsPlaying: ttsManager.isCurrentlyPlaying(),
          directorQueueDepth: director.getQueueDepth(),
        });
      }
      // Still need to update director state
      director.updateAfterIntent(cachedIntent);
      await executionEngine.execute(cachedIntent);
      // Keep continuity stores in sync even on cache hits.
      turnMemory.recordHostIntent(event, cachedIntent);
      sessionMemory.onHostIntent(cachedIntent);
      return;
      }
    }
    
    const streamContext = streamContextManager.getContext();
    const turnContext = turnMemory.getPromptContext(event.user?.name);
    const sessionContext = sessionMemory.getPromptContext();
    const query = buildMemoryRetrievalQuery(event, recentEvents, streamContext);
    const relevantMemories = memoryManager.retrieve(query, 4);
    
    // Just Chatting upgrade: also pull a couple of user-specific memories (if we have a user),
    // so the host can recognize regulars and keep continuity.
    if (event.user?.name) {
      const userMemories = memoryManager.retrieveForUser(event.user.name, 2);
      for (const m of userMemories) {
        if (!relevantMemories.some(r => r.id === m.id)) {
          relevantMemories.push(m);
        }
      }
    }
    if (isCopilotHostVoice(event) || event.user?.name?.toLowerCase() === HOST_LOGIN) {
      const hostMemories = memoryManager.retrieveForUser(HOST_LOGIN, 4);
      for (const m of hostMemories) {
        if (!relevantMemories.some(r => r.id === m.id)) {
          relevantMemories.push(m);
        }
      }
    }

    // Get conversation hook for prompt context (better continuity)
    let conversationHook: { keywords: string[]; lastMessage: string; updatedAt: number } | undefined;
    if (event.user?.name) {
      const hook = conversationHooks.getHookMemoryForUser(event.user.name);
      if (hook && !relevantMemories.some(r => r.id === hook.id)) {
        relevantMemories.push(hook);
      }
      // Also get raw hook data for prompt context
      const rawHook = conversationHooks.getRawHookForUser(event.user.name);
      if (rawHook) {
        conversationHook = {
          keywords: rawHook.keywords,
          lastMessage: rawHook.lastMessage,
          updatedAt: rawHook.updatedAt
        };
      }
    }

    // Get relationship context for personalization
    let relationshipContext:
      | {
          summary: string;
          personalizedGreeting?: string;
          preferredName?: string;
          namePronunciationHint?: string;
          hostProfile?: string;
        }
      | undefined;
    if (event.user?.name) {
      const summary = viewerRelationships.getRelationshipSummary(event.user.name);
      const greeting = viewerRelationships.getPersonalizedGreeting(event.user.name);
      const np = viewerRelationships.getNamePreferencesForPrompt(event.user.name);
      const hasPrefs = Boolean(np.preferredName || np.namePronunciationHint);
      if (summary || greeting !== 'Hey there!' || hasPrefs) {
        relationshipContext = {
          summary: summary || '',
          personalizedGreeting: greeting !== 'Hey there!' ? greeting : undefined,
          ...np,
        };
      }
    }
    if (isCopilotHostVoice(event) || isCopilotMode(director.getState().mode)) {
      const hostName = hostProfile.getPreferredName();
      relationshipContext = {
        summary: relationshipContext?.summary || (hostName ? `Call them ${hostName}` : ''),
        personalizedGreeting: relationshipContext?.personalizedGreeting,
        preferredName: hostName || relationshipContext?.preferredName,
        namePronunciationHint: relationshipContext?.namePronunciationHint,
        hostProfile: hostProfile.getPromptBlock(),
      };
    }

    // Get emotional context for dynamic personality
    const emotionalContext = emotionalState.getEmotionalContext();
    const responseStyle = emotionalState.getResponseStyle();
    const emotionalData = emotionalContext ? {
      currentMood: emotionalState.getState().mood,
      energyLevel: emotionalState.getState().energy > 70 ? 'high' : emotionalState.getState().energy > 30 ? 'medium' : 'low',
      personalityStyle: responseStyle.personality,
      ttsMood: responseStyle.ttsMood,
      vulnerabilityLevel: emotionalState.getState().vulnerability > 70 ? 'high' : emotionalState.getState().vulnerability > 30 ? 'medium' : 'low',
      vulnerabilityTriggers: emotionalState.getState().vulnerabilityTriggers,
      recentChanges: emotionalContext.split(' | ').slice(-1)[0] || 'stable'
    } : undefined;

    // Get stream energy context for dynamic behavior
    const rawEnergyContext = streamEnergy.getPromptContext();

    // Get relevant running jokes for context
    const relevantJokes = runningJokes.getRelevantJokes(event.message || '', 2, 0.5);
    const rawJokesContext = relevantJokes.length > 0 ?
      relevantJokes.map(j => `Running joke: "${j.content}" (${j.references} refs)`).join(' | ') :
      undefined;

    // Get relevant cultural references for context
    const relevantCulture = culturalRelevance.getRelevantReferences(event.message || '', [], 2, 0.4);
    const rawCultureContext = relevantCulture.length > 0 ?
      relevantCulture.map(c => `Cultural ref: "${c.content}" (${c.category})`).join(' | ') :
      undefined;

    // Get relevant community mythology for context
    const relevantMythology = communityMythology.getRelevantMythology(event.message || '', [], 2, 0.4);
    const rawMythologyContext = relevantMythology.length > 0 ?
      relevantMythology.map(m => `Community story: "${m.title}" - ${m.content.slice(0, 100)}...`).join(' | ') :
      undefined;

    const assembledContext = assemblePromptContext({
      memories: relevantMemories,
      jokesContext: rawJokesContext,
      cultureContext: rawCultureContext,
      mythologyContext: rawMythologyContext,
      energyContext: rawEnergyContext,
    });
    if (
      event.type === 'chat_message' &&
      (process.env.CONTEXT_TRACE_LOGS === '1' || process.env.MEMORY_DEBUG === '1')
    ) {
      const ids = assembledContext.memories.map((m) => m.id).join(',');
      console.log(
        `🧠 context_trace memories=${assembledContext.memories.length} use_cache=${shouldUseCache} ids=[${ids}]`
      );
    }
    if (event.type === 'chat_message' && ENABLE_POLICY_TRACE_LOGS) {
      console.log(
        `🧠 Context: memories=${assembledContext.memories.length} jokes=${assembledContext.jokesContext ? 'y' : 'n'} ` +
        `culture=${assembledContext.cultureContext ? 'y' : 'n'} mythology=${assembledContext.mythologyContext ? 'y' : 'n'} ` +
        `turn=${turnContext ? 'y' : 'n'} session=${sessionContext ? 'y' : 'n'}`
      );
    }

    // Get D&D context if in D&D mode
    const dndContext = dndNarrationManager.isActive() ? dndNarrationManager.getContextForLLM() : undefined;
    
    // Force SPEAK for D&D narration events (they should ALWAYS narrate)
    // BUT: follow-up narration should go through LLM to generate creative text
    let intent: Intent;
    if (event.meta?.isDndNarration && event.meta?.narrationType !== 'follow-up') {
      console.log(`🎤 D&D narration event detected - forcing SPEAK intent`);
      console.log(`   Narration type: ${event.meta?.narrationType}`);
      console.log(`   Message length: ${event.message?.length || 0} chars`);
      const narrationText = event.message || 'The story continues...';
      
      // Detect character speech and assign voice IDs
      const characterMatches = characterVoiceDetector.detectCharacterSpeech(narrationText);
      let voiceId: string | undefined;
      
      // If character speech detected, use the first character's voice
      // For mixed narration, we'll handle it by splitting the text later
      if (characterMatches.length > 0) {
        voiceId = characterMatches[0].voiceId;
        console.log(`🎭 Character voice detected: ${characterMatches[0].characterName} -> ${voiceId}`);
      }
      
      // Use the narration message directly as SPEAK intent
      // Store event metadata in intent for safety filter to check D&D context
      intent = {
        type: 'SPEAK',
        speak: {
          text: narrationText,
          mood: 'excited',
          urgency: 'high',
          voiceId: voiceId, // Pass voice ID if character speech detected
        },
        debug: {
          reason: 'D&D narration - forced SPEAK',
        },
      } as Intent & { meta?: any };
      
      // Attach event metadata to intent for safety filter
      (intent as any).meta = event.meta;
    } else {
      if (isDndFollowUp) {
        console.log(`[DND FollowUp] llm_input.eventMessage:\n${event.message || '(empty)'}`);
      }

      let llmEvent = workingEvent;
      if (workingEvent.type === 'chat_message' && storyAcceptance) {
        storyFlow.consumeAcceptance(event.user?.name);
        llmEvent = {
          ...event,
          id: `${event.id}-story-accept-${Date.now()}`,
          meta: {
            ...(event.meta || {}),
            controlMode: controlPolicy.mode,
            continuityCritical: controlPolicy.continuityCritical,
            turnContext,
            sessionContext,
          },
          message: `${event.message || ''}\n\nSYSTEM OVERRIDE: User accepted your story offer. Start telling the story immediately in this same response. Do NOT re-offer, do NOT ask another question first, and do NOT delay.`,
        };
        console.log(`📖 Story acceptance detected - forcing immediate story start behavior`);
      } else if (workingEvent.type === 'chat_message') {
        llmEvent = {
          ...workingEvent,
          meta: {
            ...(event.meta || {}),
            controlMode: controlPolicy.mode,
            continuityCritical: controlPolicy.continuityCritical,
            turnContext,
            sessionContext,
          },
        };
      }

      intent = await llmClient.generateIntent(
        llmEvent,
        state,
        recentEvents,
        assembledContext.memories,
        streamContext,
        dndContext,
        conversationHook,
        relationshipContext,
        emotionalData,
        assembledContext.energyContext,
        assembledContext.jokesContext,
        assembledContext.cultureContext,
        assembledContext.mythologyContext
      );

      // Continuity obligation validator:
      // For continuity-critical turns, reject "re-offer" responses and do one targeted repair retry.
      if (
        ENABLE_CONTINUITY_VALIDATOR &&
        controlPolicy.continuityCritical &&
        intent.type === 'SPEAK' &&
        intent.speak?.text &&
        (looksLikeStoryReOffer(intent.speak.text) || looksLikeContinuityDeferral(intent.speak.text))
      ) {
        console.warn(`🧭 Continuity validator: detected re-offer during ${controlPolicy.mode}; retrying with stricter instruction.`);
        const repairEvent: StreamEvent = {
          ...llmEvent,
          id: `${llmEvent.id}-repair-${Date.now()}`,
          meta: {
            ...(llmEvent.meta || {}),
            turnContext,
            sessionContext,
          },
          message:
            `${llmEvent.message || ''}\n\n` +
            `REPAIR RULES: This is a continuity-critical turn (${controlPolicy.mode}). ` +
            `Do NOT re-offer or defer. Do NOT ask whether to continue. Start or continue the actual narrative immediately with concrete events.`,
        };
        const repairedIntent = await llmClient.generateIntent(
          repairEvent,
          state,
          recentEvents,
          assembledContext.memories,
          streamContext,
          dndContext,
          conversationHook,
          relationshipContext,
          emotionalData,
          assembledContext.energyContext,
          assembledContext.jokesContext,
          assembledContext.cultureContext,
          assembledContext.mythologyContext
        );
        if (
          repairedIntent.type === 'SPEAK' &&
          repairedIntent.speak?.text &&
          !looksLikeStoryReOffer(repairedIntent.speak.text) &&
          !looksLikeContinuityDeferral(repairedIntent.speak.text)
        ) {
          intent = repairedIntent;
          console.log(`✅ Continuity validator: repair retry produced narrative continuation.`);
        } else {
          console.warn(`⚠️ Continuity validator: repair did not improve output; keeping original intent.`);
        }
      }

      if (isDndFollowUp && intent.type === 'SPEAK' && intent.speak?.text) {
        const t = intent.speak.text;
        console.log(`[DND FollowUp] llm_output.text:\n${t}`);

        const looksLikeEcho = [
          'D&D CONTINUATION REQUEST',
          'RULES:',
          'INPUT:',
          'OUTPUT:',
          'Do NOT repeat',
          'Do NOT mention votes',
        ].some(p => t.includes(p));

        if (looksLikeEcho) {
          console.warn(`[DND FollowUp] Detected instruction-echo; retrying with stricter rewrite request...`);
          const retryEvent: StreamEvent = {
            ...event,
            id: `${event.id}-rewrite-${Date.now()}`,
            meta: {
              ...(event.meta || {}),
              turnContext,
              sessionContext,
            },
            message: `${event.message || ''}\n\nREWRITE RULES: Output ONLY narrated scene prose. No headings. No bullets. No meta. Do not repeat any input. Start immediately with the narration.`,
          };

          intent = await llmClient.generateIntent(
            retryEvent,
            state,
            recentEvents,
            assembledContext.memories,
            streamContext,
            dndContext,
            conversationHook,
            relationshipContext,
            emotionalData,
            assembledContext.energyContext,
            assembledContext.jokesContext,
            assembledContext.cultureContext,
            assembledContext.mythologyContext
          );

          if (intent.type === 'SPEAK' && intent.speak?.text) {
            console.log(`[DND FollowUp] llm_output.text (rewrite):\n${intent.speak.text}`);
          }
        }
      }
      
      // Also detect character speech in LLM-generated intents
      if (intent.type === 'SPEAK' && intent.speak?.text) {
        const characterMatches = characterVoiceDetector.detectCharacterSpeech(intent.speak.text);
        if (characterMatches.length > 0 && !intent.speak.voiceId) {
          intent.speak.voiceId = characterMatches[0].voiceId;
          console.log(`🎭 Character voice detected in LLM response: ${characterMatches[0].characterName} -> ${characterMatches[0].voiceId}`);
        }
      }
    }
    
    // Cache the response for future use (avoid caching message-less timer ticks)
    if (shouldUseCache && intent.type === 'SPEAK') {
      responseCache.set(cacheKey, intent);
    }
    
    console.log(`🤖 LLM generated intent: ${intent.type}`);
    if (event.type === 'chat_message') {
      logRuntimeChatDiagnostics({
        phase: 'llm_result',
        eventPriority: event.priority,
        userName: event.user?.name,
        messagePreview: event.message,
        intent,
        memoriesCount: relevantMemories.length,
        ttsQueueLength: ttsManager.getQueueLength(),
        ttsPlaying: ttsManager.isCurrentlyPlaying(),
        directorQueueDepth: director.getQueueDepth(),
      });
    }
    if (intent.debug?.reason) {
      console.log(`   Reason: ${intent.debug.reason}`);
    }

    // Stale chat guard:
    // If a newer chat message arrived while we were thinking, skip executing this older reply.
    // This avoids "answering the previous question" after the viewer already asked a new one.
    if (event.type === 'chat_message') {
      const newerChatArrived = latestChatEventTimestamp > selectedEventTimestamp;
      const staleByMs = latestChatEventTimestamp - selectedEventTimestamp;
      const selectedUser = (event.user?.name || '').toLowerCase();
      const sameUserAsLatest = Boolean(selectedUser) && selectedUser === latestChatUserName;
      const staleDecision = getStaleChatDecisionTrace({
        newerChatArrived,
        staleByMs,
        sameUserAsLatest,
        continuationCue,
        continuityCritical: controlPolicy.continuityCritical,
        policyStaleGraceMs: controlPolicy.staleGraceMs || 0,
        staleChatSkipMs: STALE_CHAT_SKIP_MS,
        staleChatSameUserGraceMs: STALE_CHAT_SAME_USER_GRACE_MS,
      });
      if (ENABLE_POLICY_TRACE_LOGS) {
        console.log(
          `🧭 Stale guard: skip=${staleDecision.skip} reason=${staleDecision.reason} ` +
          `staleByMs=${staleByMs} baseThresholdMs=${staleDecision.baseThresholdMs} ` +
          `effectiveThresholdMs=${staleDecision.effectiveThresholdMs} sameUserAsLatest=${sameUserAsLatest}`
        );
      }
      staleGuardMetrics.record({ skip: staleDecision.skip, reason: staleDecision.reason });
      if (staleDecision.skip) {
        console.log(`⏭️ Skipping stale chat intent (${staleByMs}ms old vs latest chat).`);
        aiStatusManager.onThinkingComplete();
        return;
      }
    }
    
    // Update status: thinking complete
    aiStatusManager.onThinkingComplete();
    
    // Post-filter: Check if LLM output is safe before execution
    // Pass event to postFilter so it can check for D&D narration context
    const postFilterResult = await safetyFilter.postFilter(intent, event);
    if (!postFilterResult.safe) {
      console.warn(`🚫 Intent blocked by safety filter: ${postFilterResult.reason}`);
      // Replace with safe NOOP intent
      const safeIntent: Intent = {
        type: 'NOOP',
        debug: {
          reason: `Blocked by safety filter: ${postFilterResult.reason}`,
        },
      };
      await executionEngine.execute(safeIntent);
      return;
    }
    
    if (intent.type === 'NOOP' && String(intent.debug?.reason || '').startsWith('LLM error:')) {
      reportLlmFailure(intent.debug?.reason || '', isCopilotHostVoice(event));
      copilotHud.setStatus('idle');
      return;
    }
    if (intent.type !== 'NOOP') {
      aiStatusManager.clearError();
    }

    if (intent.type === 'NOOP' && intent.debug?.reason?.includes('API key')) {
      console.warn('⚠️ LLM unavailable (API key). Skipping on-stream TTS self-test — set LLM_API_KEY in .env or raven.env.');
      return;
    }
    
    // Update director state
    director.updateAfterIntent(intent);
    
    // Emit intent for execution
    eventBus.emitIntent(intent);
    
    // Execute intent (TTS, captions, macros)
    await executionEngine.execute(intent);
    turnMemory.recordHostIntent(event, intent);
    sessionMemory.onHostIntent(intent);
  } catch (err) {
    console.error('❌ Error generating intent:', err);
    aiStatusManager.onThinkingComplete();

    const errorMessage = err instanceof Error ? err.message : String(err);
    if (errorMessage.includes('API key')) {
      console.warn('⚠️ LLM unavailable (API key). Event ignored — add your OpenAI key in VirtualDeck Preferences.');
    }
    reportLlmFailure(err, isCopilotHostVoice(event));
  }
});

eventConsumer.on('connected', () => {
  console.log('🎉 Event consumer connected');
});

eventConsumer.on('disconnected', () => {
  console.log('⚠️ Event consumer disconnected');
});

eventConsumer.on('error', (error) => {
  console.error('❌ Event consumer error:', error);
});

// System event handlers
eventBus.onSystemEvent((event) => {
  console.log(`🔔 System event: ${event.type}`, event.data);
});

// Random idle animation variations (every 20-45 seconds for more frequent variety)
let idleAnimationInterval: NodeJS.Timeout | null = null;

function startIdleAnimationLoop(): void {
  // Clear any existing interval
  if (idleAnimationInterval) {
    clearInterval(idleAnimationInterval);
  }

  // Trigger random idle animation every 20-45 seconds (more frequent for better variety)
  const scheduleNext = () => {
    const delay = 20000 + Math.random() * 25000; // 20-45 seconds (more frequent)
    idleAnimationInterval = setTimeout(() => {
      avatarManager.triggerRandomIdleAnimation().catch(() => {
        // Ignore errors
      });
      scheduleNext();
    }, delay);
  };

  scheduleNext();
  console.log('🎭 Idle animation loop started (20-45s intervals)');
}

// Start idle animation loop after a short delay (let system initialize)
setTimeout(() => {
  startIdleAnimationLoop();
}, 10000); // Start after 10 seconds

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down controller...');
  
  // Clear idle animation interval
  if (idleAnimationInterval) {
    clearInterval(idleAnimationInterval);
  }
  
  // Stop TTS cleanup timer
  ttsManager.stopCleanup();
  
  eventConsumer.disconnect();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Shutting down controller...');
  
  // Clear idle animation interval
  if (idleAnimationInterval) {
    clearInterval(idleAnimationInterval);
  }
  
  // Stop TTS cleanup timer
  ttsManager.stopCleanup();
  
  eventConsumer.disconnect();
  process.exit(0);
});

// Start the controller
console.log('🤖 AI Controller Starting...');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`👤 Persona: ${config.persona.name} (${config.persona.personality})`);
console.log(`📡 Bridge WebSocket: ${config.virtualdeck.wsUrl}`);
console.log(`🌐 Bridge HTTP: ${config.virtualdeck.httpUrl}`);
console.log(`🤖 LLM: ${config.llm.provider} (${config.llm.model})`);
console.log(`🔊 TTS: ${config.tts.provider}`);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

// Connect to bridge
eventConsumer.connect();

// Fetch initial macro whitelist and update LLM
macroExecutor.getMacroWhitelist().then((macros) => {
  console.log(`📋 Loaded ${macros.length} macros`);
  llmClient.updateMacroWhitelist(macros);
}).catch((err) => {
  console.error('❌ Failed to load macros:', err);
});

console.log('✅ Controller initialized');
console.log('💡 Waiting for events from VirtualDeck bridge...');

// Setup Trivia Host Commentary
let lastAnswerCommentaryAt = 0;
let answerCountForCommentary = 0;

// Handle trivia session started - show first question in overlay if it has options
triviaManager.on('session-started', async (session) => {
  if (session.currentQuestion && session.currentQuestion.options && session.currentQuestion.options.length >= 2) {
    const timeLimitMs = session.questionTimeLimit * 1000;
    
    // Convert trivia options to decision options
    const decisionOptions = session.currentQuestion.options.map((opt: any) => ({
      id: opt.id,
      label: opt.label,
      keyword: opt.label.toLowerCase().replace(/[^a-z0-9]+/g, ''), // Create keyword from label
    }));
    
    // Open decision overlay for trivia question
    decisionManager.openDecision({
      title: `Question 1 of ${session.questions.length}`,
      prompt: session.currentQuestion.question,
      options: decisionOptions,
      durationMs: timeLimitMs,
    });
    
    console.log(`📋 Trivia session started - first question displayed in decision overlay with ${decisionOptions.length} options`);
    
    // Announce the question
    const choicesText = decisionOptions
      .map((o: { id: string; label: string }) => `${o.id}: ${o.label}`)
      .join(', ');
    const questionText =
      `Question 1 of ${session.questions.length}: ${session.currentQuestion.question}. ` +
      `Your choices are: ${choicesText}. ` +
      `You have ${session.questionTimeLimit} seconds — type A, B, C, or D in chat (or !vote A/B/C/D).`;
    await executionEngine.execute({
      type: 'SPEAK',
      speak: {
        text: questionText,
        mood: 'excited',
        urgency: 'med',
      },
    });
  }
});

triviaManager.on('answer-submitted', async ({ totalAnswers, isUpdate }) => {
  // Track answer volume for commentary
  answerCountForCommentary = totalAnswers;
  const now = Date.now();
  
  // Only comment every 5-10 answers to avoid spam
  if (!isUpdate && totalAnswers > 0 && (now - lastAnswerCommentaryAt) > 8000) {
    const status = triviaManager.getSessionStatus();
    if (status.active && status.currentQuestion) {
      let commentary = '';
      
      if (totalAnswers === 1) {
        commentary = "Alright, we've got our first answer coming in!";
      } else if (totalAnswers === 3) {
        commentary = "Nice! A few answers rolling in now!";
      } else if (totalAnswers === 5) {
        commentary = "Great participation! Keep those answers coming!";
      } else if (totalAnswers === 10) {
        commentary = "Wow, lots of answers coming in! This is exciting!";
      } else if (totalAnswers >= 15 && totalAnswers % 5 === 0) {
        commentary = `We're up to ${totalAnswers} answers! Keep it up!`;
      }
      
      if (commentary) {
        lastAnswerCommentaryAt = now;
        console.log(`🎙️ Trivia Commentary: ${commentary}`);
        await executionEngine.execute({
          type: 'SPEAK',
          speak: {
            text: commentary,
            mood: 'excited',
            urgency: 'low',
          },
        });
      }
    }
  }
});

triviaManager.on('timer-warning', async ({ secondsRemaining, question }) => {
  let warning = '';
  
  if (secondsRemaining === 10) {
    warning = "Alright, 10 seconds left! Get those final answers in!";
  } else if (secondsRemaining === 5) {
    warning = "5 seconds remaining! Time's almost up!";
  } else if (secondsRemaining === 3) {
    warning = "3... 2... 1... Time's up!";
  }
  
  if (warning) {
    console.log(`⏰ Timer Warning: ${warning}`);
    await executionEngine.execute({
      type: 'SPEAK',
      speak: {
        text: warning,
        mood: 'excited',
        urgency: 'high',
      },
    });
  }
});

triviaManager.on('time-up', async ({ question, correctAnswer, results }) => {
  const { correctAnswers, incorrectAnswers, stats } = results;
  
  // Clear decision overlay after time is up
  if (question.options && question.options.length >= 2) {
    decisionManager.clear('trivia-time-up');
  }
  
  // Announce answer reveal
  let revealText = `Time's up! The correct answer was: ${correctAnswer}.`;
  
  if (stats.correct > 0) {
    if (stats.correct === 1) {
      const winner = correctAnswers[0];
      revealText += ` ${winner.displayName} got it right!`;
    } else if (stats.correct <= 3) {
      const names = correctAnswers.map((a: { displayName: string }) => a.displayName).join(', ');
      revealText += ` ${names} got it correct!`;
    } else {
      revealText += ` ${stats.correct} people got it right! Great job!`;
    }
  } else {
    revealText += ` Nobody got it this time, but good try everyone!`;
  }
  
  console.log(`🎯 Answer Revealed: ${revealText}`);
  console.log(`   Stats: ${stats.correct} correct, ${stats.incorrect} incorrect out of ${stats.total} total`);
  
  await executionEngine.execute({
    type: 'SPEAK',
    speak: {
      text: revealText,
      mood: stats.correct > 0 ? 'happy' : 'calm',
      urgency: 'med',
    },
  });
});

triviaManager.on('question-changed', async ({ question, questionNumber, totalQuestions }) => {
  // Announce new question
  let questionText = `Question ${questionNumber} of ${totalQuestions}: ${question.question}`;
  console.log(`❓ New Question: ${questionText}`);
  
  // If question has multiple-choice options, show them in the decision overlay
  if (question.options && question.options.length >= 2) {
    const status = triviaManager.getSessionStatus();
    // Use time remaining if available, otherwise default to 30 seconds
    const timeLimitSeconds = status.timeRemaining || 30;
    const timeLimitMs = timeLimitSeconds * 1000;
    
    // Convert trivia options to decision options
    const decisionOptions = question.options.map((opt: any) => ({
      id: opt.id,
      label: opt.label,
      keyword: opt.label.toLowerCase().replace(/[^a-z0-9]+/g, ''), // Create keyword from label
    }));
    
    // Open decision overlay for trivia question
    decisionManager.openDecision({
      title: `Question ${questionNumber} of ${totalQuestions}`,
      prompt: question.question,
      options: decisionOptions,
      durationMs: timeLimitMs,
    });
    
    console.log(`📋 Trivia question displayed in decision overlay with ${decisionOptions.length} options`);

    const choicesText = decisionOptions
      .map((o: { id: string; label: string }) => `${o.id}: ${o.label}`)
      .join(', ');
    questionText =
      `${questionText}. ` +
      `Your choices are: ${choicesText}. ` +
      `You have ${timeLimitSeconds} seconds — type A, B, C, or D in chat (or !vote A/B/C/D).`;
  } else {
    // Free-form question - clear any existing decision overlay
    decisionManager.clear('trivia-freeform');
  }
  
  await executionEngine.execute({
    type: 'SPEAK',
    speak: {
      text: questionText,
      mood: 'excited',
      urgency: 'med',
    },
  });
  
  // Reset commentary tracking
  lastAnswerCommentaryAt = 0;
  answerCountForCommentary = 0;
});

// Handle trivia session ended - clear overlay
triviaManager.on('session-ended', async (session) => {
  // Clear decision overlay when trivia ends
  decisionManager.clear('trivia-ended');
  console.log(`📋 Trivia session ended - decision overlay cleared`);
});

// Start auto-save for viewer relationships
viewerRelationships.startAutoSave();

// Start auto-save for emotional state
emotionalState.startAutoSave();


// Start auto-save for running jokes
runningJokes.startAutoSave();

// Start stream energy tracking
streamEnergy.startTracking();

// Start cultural relevance maintenance
culturalRelevance.startAutoMaintenance();

// Start community mythology maintenance
communityMythology.startAutoMaintenance();



// Start auto-save for trivia analytics
triviaManager.startAnalyticsAutoSave();

// Append the streamer's saved VirtualDeck macros to the JARVIS tool list so the LLM runs them via
// run_macro instead of improvising their steps (e.g. guessing a change_scene name).
async function refreshJarvisMacroCatalog(toolDescriptions: string): Promise<void> {
  await refreshMacroCatalogFromVirtualDeck({
    jarvisBridge,
    macroExecutor,
    llmClient,
    getJarvisToolDescriptions: () => toolDescriptions,
  });
}

// Initialize system status
(async () => {
  try {
    await jarvisBridge.initialize();
    const jarvisTools = jarvisBridge.getTools();

    if (jarvisBridge.isAvailable()) {
      const toolDescriptions = jarvisBridge.getToolDescriptionsForLLM();
      llmClient.setJarvisToolDescriptions(toolDescriptions);
      llmClient.updateJarvisToolAllowlist(jarvisTools.map((t) => t.name));
      console.log('✅ JARVIS tools injected into LLM context');
      await refreshJarvisMacroCatalog(toolDescriptions);
      setInterval(() => {
        void refreshJarvisMacroCatalog(jarvisBridge.getToolDescriptionsForLLM());
      }, 120000).unref();
    }

    const macros = await macroExecutor.getMacroWhitelist();
    console.log('');
    console.log('📊 System Status:');
    console.log(`   - Director: ${director.getState().mode} mode`);
    console.log(`   - TTS: ${config.tts.provider} (${ttsManager.getQueueLength()} queued)`);
    console.log(`   - Avatar: PNGtuber (state: ${avatarManager.getState()})`);
    console.log(`   - Avatar state file: ${avatarManager.getStateFilePath()}`);
    console.log(`   - Macros: ${macros.length} available`);
    console.log(`   - JARVIS: ${jarvisBridge.isAvailable() ? `${jarvisTools.length} tools` : 'not available'}`);
    console.log(`   - Copilot HUD: http://localhost:${copilotHud.getPort()}/overlay/hud`);
    console.log('');
    if (isCopilotMode(director.getState().mode)) {
      startCopilotServices();
    }
  } catch (err) {
    console.error('❌ Error initializing system status:', err);
  }
})();

