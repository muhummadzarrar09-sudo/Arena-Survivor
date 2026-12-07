export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  kills: number;
  level: number;
  time: number;
  wave: number;
  date: number;
}

const KEY = 'arena-survivor-highscores-v1';
const MAX = 10;

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return (arr as ScoreEntry[]).map(s => ({ ...s, wave: s.wave ?? 0 })).slice(0, MAX);
  } catch {
    return [];
  }
}

export function qualifies(score: number, list: ScoreEntry[] = loadScores()): boolean {
  if (score <= 0) return false;
  return list.length < MAX || score > list[list.length - 1].score;
}

export function addScore(entry: Omit<ScoreEntry, 'id' | 'date'>): { list: ScoreEntry[]; id: string } {
  const list = loadScores();
  const e: ScoreEntry = { ...entry, id: Math.random().toString(36).slice(2, 9), date: Date.now() };
  list.push(e);
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    /* storage unavailable */
  }
  return { list: trimmed, id: e.id };
}
