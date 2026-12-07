import type { Difficulty } from './engine';
import type { ScoreEntry } from './scores';

const endpoint = (import.meta.env.VITE_SCORE_GATE_URL || 'https://cwkxsuhlcsnlsfrydmun.supabase.co/functions/v1/score-gate').replace(/\/$/, '');
const publicKey = import.meta.env.VITE_SCORE_GATE_KEY || 'sb_publishable_WJVY03MfLDLqBFybBoUGFw_HS76Wi-f';
const PLAYER_KEY = 'arena-survivor-global-player-v1';
const SESSION_KEY = 'arena-survivor-global-run-v1';

export interface CheckpointPayload {
  score: number;
  kills: number;
  level: number;
  time: number;
  wave: number;
  difficulty: Difficulty;
}

interface RemoteSession { runId: string; token: string; playerId: string; difficulty: Difficulty; }
interface GateResponse { error?: string; runId?: string; token?: string; saved?: boolean; rank?: number; scores?: Array<Record<string, unknown>>; }

export const globalScoresEnabled = Boolean(endpoint && publicKey);

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function getPlayerId(): string {
  try {
    const saved = localStorage.getItem(PLAYER_KEY);
    if (saved) return saved;
    const id = uuid();
    localStorage.setItem(PLAYER_KEY, id);
    return id;
  } catch {
    return uuid();
  }
}

function getSession(): RemoteSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as RemoteSession | null;
    return value && value.runId && value.token && value.playerId ? value : null;
  } catch { return null; }
}

async function request(body: Record<string, unknown>): Promise<GateResponse | null> {
  if (!globalScoresEnabled) return null;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: publicKey,
        Authorization: `Bearer ${publicKey}`,
      },
      body: JSON.stringify(body),
    });
    const result = await response.json() as GateResponse;
    return response.ok ? result : null;
  } catch { return null; }
}

export async function startGlobalRun(difficulty: Difficulty, name: string): Promise<boolean> {
  if (!globalScoresEnabled) return false;
  const playerId = getPlayerId();
  const response = await request({ action: 'start', playerId, difficulty, name: name.trim().slice(0, 14) || 'Pilot' });
  if (!response?.runId || !response.token) return false;
  const session: RemoteSession = { runId: response.runId, token: response.token, playerId, difficulty };
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch { /* Global write can still proceed in memory only if storage works. */ }
  return true;
}

export async function submitGlobalCheckpoint(checkpoint: CheckpointPayload, name: string): Promise<{ rank: number; score: number; wave: number } | null> {
  if (!globalScoresEnabled) return null;
  const session = getSession();
  if (!session || session.difficulty !== checkpoint.difficulty) return null;
  const response = await request({
    action: 'checkpoint',
    ...checkpoint,
    playerId: session.playerId,
    runId: session.runId,
    token: session.token,
    name: name.trim().slice(0, 14) || 'Pilot',
  });
  if (!response?.saved || typeof response.rank !== 'number') return null;
  return { rank: response.rank, score: checkpoint.score, wave: checkpoint.wave };
}

export async function fetchGlobalScores(difficulty: Difficulty): Promise<ScoreEntry[] | null> {
  if (!globalScoresEnabled) return null;
  const response = await request({ action: 'leaderboard', difficulty });
  if (!response?.scores) return null;
  return response.scores.map((row, index) => ({
    id: String(row.id ?? `global-${index}`),
    name: String(row.pilot_name ?? 'Pilot').slice(0, 14),
    score: Number(row.score) || 0,
    kills: Number(row.kills) || 0,
    level: Number(row.level) || 1,
    time: Number(row.time_seconds) || 0,
    wave: Number(row.wave) || 0,
    difficulty: (row.difficulty as Difficulty) || difficulty,
    date: row.updated_at ? Date.parse(String(row.updated_at)) || 0 : 0,
  }));
}
