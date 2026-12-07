import type { Difficulty } from './engine';

export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  kills: number;
  level: number;
  time: number;
  wave: number;
  difficulty: Difficulty;
  date: number;
}

export interface LastCheckpoint extends ScoreEntry { globalRank?: number; }

const KEY = 'arena-survivor-highscores-v1';
const LAST_CHECKPOINT_KEY = 'arena-survivor-last-checkpoint-v1';
const MAX = 10;
const DIFFICULTIES: Difficulty[] = ['cadet', 'standard', 'nightmare'];

function normalizeList(value: unknown): ScoreEntry[] {
  if (!Array.isArray(value)) return [];
  return (value as Partial<ScoreEntry>[])
    .filter(s => typeof s.id === 'string' && typeof s.name === 'string' && Number.isFinite(s.score))
    .map(s => ({
      id: s.id!,
      name: s.name!.slice(0, 14),
      score: Math.max(0, Number(s.score)),
      kills: Math.max(0, Number(s.kills) || 0),
      level: Math.max(1, Number(s.level) || 1),
      time: Math.max(0, Number(s.time) || 0),
      wave: Math.max(0, Number(s.wave) || 0),
      difficulty: DIFFICULTIES.includes(s.difficulty as Difficulty) ? s.difficulty as Difficulty : 'standard',
      date: Number(s.date) || 0,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX * DIFFICULTIES.length);
}

function limitPerMode(list: ScoreEntry[]): ScoreEntry[] {
  return list
    .sort((a, b) => a.difficulty.localeCompare(b.difficulty) || b.score - a.score)
    .reduce<ScoreEntry[]>((acc, score) => {
      const sameMode = acc.filter(s => s.difficulty === score.difficulty);
      if (sameMode.length < MAX) acc.push(score);
      return acc;
    }, []);
}

export function loadScores(): ScoreEntry[] {
  try { return normalizeList(JSON.parse(localStorage.getItem(KEY) ?? '[]')); }
  catch { return []; }
}

export function loadLastCheckpoint(): LastCheckpoint | null {
  try {
    const value = JSON.parse(localStorage.getItem(LAST_CHECKPOINT_KEY) ?? 'null') as Partial<LastCheckpoint> | null;
    if (!value || typeof value.id !== 'string' || !Number.isFinite(value.score)) return null;
    const checkpoint = normalizeList([value])[0];
    return checkpoint ? { ...checkpoint, globalRank: Number.isFinite(value.globalRank) ? Number(value.globalRank) : undefined } : null;
  } catch { return null; }
}

export function saveCheckpoint(entry: Omit<ScoreEntry, 'id' | 'date'>, runId: string): ScoreEntry[] {
  const saved: ScoreEntry = { ...entry, id: runId, date: Date.now() };
  const list = limitPerMode([...loadScores().filter(item => item.id !== runId), saved]);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    localStorage.setItem(LAST_CHECKPOINT_KEY, JSON.stringify(saved));
  } catch { /* storage unavailable */ }
  return list;
}

export function saveCheckpointRank(runId: string, globalRank: number): void {
  try {
    const last = loadLastCheckpoint();
    if (last?.id === runId) localStorage.setItem(LAST_CHECKPOINT_KEY, JSON.stringify({ ...last, globalRank }));
  } catch { /* storage unavailable */ }
}

export function qualifies(score: number, list: ScoreEntry[] = loadScores()): boolean {
  if (score <= 0) return false;
  return list.length < MAX || score > list[list.length - 1].score;
}

export function addScore(entry: Omit<ScoreEntry, 'id' | 'date'>): { list: ScoreEntry[]; id: string } {
  const list = loadScores();
  const e: ScoreEntry = { ...entry, id: Math.random().toString(36).slice(2, 9), date: Date.now() };
  const sorted = limitPerMode([...list, e]);
  try { localStorage.setItem(KEY, JSON.stringify(sorted)); }
  catch { /* storage unavailable */ }
  return { list: sorted, id: e.id };
}

export function scoresForDifficulty(scores: ScoreEntry[], difficulty: Difficulty): ScoreEntry[] {
  return scores.filter(s => s.difficulty === difficulty).sort((a, b) => b.score - a.score).slice(0, MAX);
}
