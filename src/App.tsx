import { useEffect, useRef, useState } from 'react';
import { Engine, setMuted, comboMult, DIFFICULTIES, type Difficulty, type HUD, type OverStats, type Phase, type UpgradeDef, type WaveCheckpoint } from './game/engine';
import { addScore, loadLastCheckpoint, loadScores, qualifies, saveCheckpoint, saveCheckpointRank, scoresForDifficulty, type LastCheckpoint, type ScoreEntry } from './game/scores';
import { fetchGlobalScores, globalScoresEnabled, startGlobalRun, submitGlobalCheckpoint } from './game/onlineScores';

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

function HighScoreTable({ scores, highlightId }: { scores: ScoreEntry[]; highlightId?: string | null }) {
  if (scores.length === 0) {
    return <p className="py-4 text-center text-sm text-stone-200/50">No runs yet. Become the first legend.</p>;
  }
  return (
    <div className="max-h-56 overflow-y-auto pr-1">
      <table className="w-full text-left text-sm">
        <thead className="font-display text-[10px] uppercase tracking-widest text-amber-200/60">
          <tr>
            <th className="pb-2 pl-2 font-semibold">#</th>
            <th className="pb-2 font-semibold">Pilot</th>
            <th className="pb-2 text-right font-semibold">Score</th>
            <th className="hidden pb-2 text-right font-semibold sm:table-cell">Wave</th>
            <th className="hidden pb-2 text-right font-semibold sm:table-cell">Lv</th>
            <th className="hidden pb-2 pr-2 text-right font-semibold sm:table-cell">Time</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s, i) => {
            const hl = s.id === highlightId;
            return (
              <tr
                key={s.id}
                className={`transition-colors ${hl ? 'bg-amber-300/15 text-amber-200' : i % 2 ? 'bg-white/[0.02]' : ''}`}
              >
                <td className="py-1.5 pl-2 font-display text-xs text-amber-200/70">{i + 1}</td>
                <td className="max-w-[9rem] truncate py-1.5 font-semibold">{s.name}</td>
                <td className="py-1.5 text-right font-display text-xs font-bold tabular-nums">{s.score.toLocaleString()}</td>
                <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{s.wave || '—'}</td>
                <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{s.level}</td>
                <td className="hidden py-1.5 pr-2 text-right tabular-nums sm:table-cell">{fmtTime(s.time)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-center">
      <div className="font-display text-[10px] uppercase tracking-[0.2em] text-stone-200/50">{label}</div>
      <div className="font-display text-lg font-bold tabular-nums" style={{ color }}>{value}</div>
    </div>
  );
}

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [phase, setPhase] = useState<Phase>('menu');
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    try {
      const saved = localStorage.getItem('arena-survivor-difficulty');
      return saved === 'cadet' || saved === 'nightmare' ? saved : 'standard';
    } catch { return 'standard'; }
  });
  const [hud, setHud] = useState<HUD | null>(null);
  const [choices, setChoices] = useState<UpgradeDef[]>([]);
  const [stats, setStats] = useState<OverStats | null>(null);
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadScores());
  const [globalScores, setGlobalScores] = useState<ScoreEntry[]>([]);
  const [globalBoardOnline, setGlobalBoardOnline] = useState<boolean | null>(null);
  const [lastCheckpoint, setLastCheckpoint] = useState<LastCheckpoint | null>(() => loadLastCheckpoint());
  const [checkpointNotice, setCheckpointNotice] = useState('');
  const [muted, setMutedState] = useState(false);
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('arena-survivor-pilot-name-v1') ?? ''; } catch { return ''; }
  });
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveList, setSaveList] = useState<ScoreEntry[] | null>(null);
  const [hurtKey, setHurtKey] = useState(0);
  const [lastHp, setLastHp] = useState<number | null>(null);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const localRunIdRef = useRef('');
  const lastCheckpointWaveRef = useRef(0);
  const globalStartRef = useRef<Promise<boolean> | null>(null);
  const pilotNameRef = useRef(name);
  pilotNameRef.current = name;

  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onInstallPrompt);
  }, []);

  const installGame = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const persistWaveCheckpoint = async (checkpoint: WaveCheckpoint) => {
    const runId = localRunIdRef.current || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localRunIdRef.current = runId;
    lastCheckpointWaveRef.current = checkpoint.wave;
    const pilot = pilotNameRef.current.trim().slice(0, 14) || 'Pilot';
    const localList = saveCheckpoint({ ...checkpoint, name: pilot }, runId);
    setScores(localList);
    setSaveList(scoresForDifficulty(localList, checkpoint.difficulty));
    setSavedId(runId);
    setLastCheckpoint({ ...checkpoint, name: pilot, id: runId, date: Date.now() });
    setCheckpointNotice(`Wave ${checkpoint.wave} saved on this device · syncing global board…`);

    const started = await (globalStartRef.current ?? Promise.resolve(false));
    if (started) {
      const result = await submitGlobalCheckpoint(checkpoint, pilot);
      if (result) {
        setGlobalBoardOnline(true);
        saveCheckpointRank(runId, result.rank);
        setLastCheckpoint(loadLastCheckpoint());
        setCheckpointNotice(`Saved Wave ${result.wave} · ${result.score.toLocaleString()} pts · Global ${DIFFICULTIES[checkpoint.difficulty].label} rank #${result.rank}`);
        setGlobalScores(await fetchGlobalScores(checkpoint.difficulty) ?? []);
        window.setTimeout(() => setCheckpointNotice(''), 6500);
        return;
      }
    }
    setGlobalBoardOnline(false);
    setCheckpointNotice(`Wave ${checkpoint.wave} saved on this device · global sync unavailable`);
    window.setTimeout(() => setCheckpointNotice(''), 6500);
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new Engine(canvasRef.current, {
      onPhase: (ph, extra) => {
        setPhase(ph);
        if (extra?.choices) setChoices(extra.choices);
        if (extra?.stats) {
          setStats(extra.stats);
          setSavedId(lastCheckpointWaveRef.current > 0 ? localRunIdRef.current : null);
          setSaveList(scoresForDifficulty(loadScores(), extra.stats.difficulty));
        }
      },
      onHUD: h => setHud(h),
      onRunStart: mode => {
        localRunIdRef.current = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        lastCheckpointWaveRef.current = 0;
        setSavedId(null);
        setCheckpointNotice('');
        globalStartRef.current = startGlobalRun(mode, pilotNameRef.current);
      },
      onWaveCheckpoint: checkpoint => { void persistWaveCheckpoint(checkpoint); },
    });
    eng.setDifficulty(difficulty);
    engineRef.current = eng;
    return () => {
      eng.destroy();
      engineRef.current = null;
    };
  }, []);

  // Damage pulse on HUD
  useEffect(() => {
    if (!hud) return;
    if (lastHp !== null && hud.hp < lastHp) setHurtKey(k => k + 1);
    setLastHp(hud.hp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud?.hp]);

  useEffect(() => {
    setMuted(muted);
  }, [muted]);

  useEffect(() => {
    let live = true;
    fetchGlobalScores(difficulty).then(result => {
      if (!live) return;
      setGlobalBoardOnline(result !== null);
      if (result) setGlobalScores(result);
    });
    return () => { live = false; };
  }, [difficulty]);

  const eng = () => engineRef.current;
  const updatePilotName = (value: string) => {
    const clean = value.replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, 14);
    setName(clean);
    try { localStorage.setItem('arena-survivor-pilot-name-v1', clean); } catch { /* storage unavailable */ }
  };
  const chooseDifficulty = (next: Difficulty) => {
    setDifficulty(next);
    eng()?.setDifficulty(next);
    try { localStorage.setItem('arena-survivor-difficulty', next); } catch { /* storage unavailable */ }
  };
  const qual = stats ? !savedId && qualifies(stats.score, scoresForDifficulty(scores, stats.difficulty)) : false;

  const saveRun = () => {
    if (!stats || savedId) return;
    const trimmed = name.trim().slice(0, 14) || 'Pilot';
    const { list, id } = addScore({ name: trimmed, score: stats.score, kills: stats.kills, level: stats.level, time: stats.time, wave: stats.wave, difficulty: stats.difficulty });
    setScores(list);
    setSavedId(id);
    setSaveList(scoresForDifficulty(list, stats.difficulty));
  };

  const hpPct = hud ? (hud.hp / hud.maxHp) * 100 : 100;
  const xpPct = hud ? (hud.xp / hud.xpNeed) * 100 : 0;
  const inGame = phase !== 'menu' && hud !== null;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#0b0e10] text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* ---------- HUD ---------- */}
      {inGame && (
        <>
          <div
            key={hurtKey}
            className={`pointer-events-none absolute inset-0 ${hurtKey ? 'animate-[hurt_0.35s_ease-out]' : ''}`}
            style={{ boxShadow: 'inset 0 0 120px rgba(196,82,62,0.0)' }}
          />
          <div className="hud-left pointer-events-none absolute left-3 top-3 w-[min(46vw,260px)] space-y-2 sm:left-5 sm:top-5">
            <div className="panel flex items-center gap-3 rounded-2xl px-3 py-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-stone-500 font-display text-sm font-black text-[#171614] shadow-[0_0_18px_rgba(227,168,75,0.5)]">
                {hud.level}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-200/70">Level</div>
                <div className="hud-bar mt-1 h-2">
                  <div className="bg-gradient-to-r from-amber-300 to-yellow-200" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>
            <div className="panel rounded-2xl px-3 py-2">
              <div className="mb-1 flex items-center justify-between font-display text-[10px] uppercase tracking-[0.2em] text-orange-200/80">
                <span>Hull</span>
                <span className="tabular-nums">{hud.hp}/{hud.maxHp}</span>
              </div>
              <div className="hud-bar h-3">
                <div
                  className="bg-gradient-to-r from-orange-700 via-orange-500 to-amber-300 shadow-[0_0_12px_rgba(194,84,63,0.7)]"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              {hud.shieldMax > 0 && (
                <div className="mt-1.5 flex items-center gap-1">
                  {Array.from({ length: hud.shieldMax }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block h-2.5 w-6 rounded-full ${i < hud.shields ? 'bg-lime-300 shadow-[0_0_8px_rgba(194,195,131,0.9)]' : 'bg-white/10'}`}
                    />
                  ))}
                  <span className="ml-1 font-display text-[10px] uppercase tracking-[0.2em] text-lime-200/70">Aegis</span>
                </div>
              )}
            </div>
          </div>

          {/* boss bar + wave tracker */}
          <div className="hud-wave pointer-events-none absolute left-1/2 top-3 w-[min(72vw,420px)] -translate-x-1/2 sm:top-5">
            {hud.boss ? (
              <div className="panel rounded-2xl px-4 py-2">
                <div className="flex items-center justify-between font-display text-[11px] font-bold uppercase tracking-[0.2em]">
                  <span style={{ color: hud.boss.color }}>☠ {hud.boss.name}</span>
                  <span className="text-amber-200 tabular-nums">{Math.ceil(hud.boss.hp).toLocaleString()}</span>
                </div>
                <div className="hud-bar mt-1.5 h-2.5">
                  <div
                    className="rounded-full shadow-[0_0_12px_rgba(194,84,63,0.55)]"
                    style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.max) * 100)}%`, background: `linear-gradient(90deg, ${hud.boss.color}, #e3a84b)` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between font-display text-[9px] font-bold uppercase tracking-[0.16em]">
                  <span className="text-amber-100 tabular-nums">{hud.remaining} on field</span>
                  {hud.incoming > 0 && <span className="text-stone-400 tabular-nums">+{hud.incoming} incoming</span>}
                </div>
              </div>
            ) : (
              <div className="mx-auto w-fit rounded-full border border-white/10 bg-black/45 px-4 py-1.5 text-center backdrop-blur-sm">
                {hud.wavePhase === 'break' ? (
                  <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-lime-200">
                    Wave {hud.wave + (hud.total > 0 || hud.kills > 0 ? 1 : 0)} in {Math.ceil(hud.breakT)}…
                  </span>
                ) : (
                  <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-stone-200">
                    Wave {hud.wave} · <span className="text-amber-200 tabular-nums">{hud.remaining}</span> on field
                  </span>
                )}
                {hud.wavePhase === 'combat' && hud.total > 0 && (
                  <>
                    {hud.incoming > 0 && (
                      <div className="mt-0.5 font-display text-[9px] font-bold uppercase tracking-[0.16em] text-stone-400 tabular-nums">
                        +{hud.incoming} incoming
                      </div>
                    )}
                    <div className="hud-bar mx-auto mt-1.5 h-1.5 w-40">
                      <div
                        className="bg-gradient-to-r from-amber-300 to-orange-400"
                        style={{ width: `${Math.max(0, Math.min(100, ((hud.total - hud.remaining - hud.incoming) / hud.total) * 100))}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="hud-right absolute right-3 top-3 flex items-start gap-2 sm:right-5 sm:top-5">
            <div className="hud-score panel pointer-events-none rounded-2xl px-4 py-2 text-right">
              <div className="font-display text-[10px] uppercase tracking-[0.2em] text-amber-200/60">Score · {DIFFICULTIES[difficulty].label}</div>
              <div className="font-display text-2xl font-black tabular-nums text-amber-200 drop-shadow-[0_0_10px_rgba(255,200,87,0.5)]">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-0.5 flex justify-end gap-3 text-xs text-stone-200/70 tabular-nums">
                <span>⏱ {fmtTime(hud.time)}</span>
                <span>☠ {hud.kills}</span>
                <span>W{hud.wave}</span>
              </div>
              {hud.combo > 1 && (
                <div className="mt-1 font-display text-xs font-bold text-orange-300">
                  COMBO {hud.combo} · x{comboMult(hud.combo)}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <button
                aria-label="Pause"
                onClick={() => eng()?.pause()}
                className="btn btn-ghost h-11 w-11 rounded-xl text-lg"
              >
                ❚❚
              </button>
              <button
                aria-label={muted ? 'Unmute' : 'Mute'}
                onClick={() => setMutedState(m => !m)}
                className="btn btn-ghost h-11 w-11 rounded-xl text-lg"
              >
                {muted ? '🔇' : '🔊'}
              </button>
            </div>
          </div>

          {checkpointNotice && (
            <div role="status" aria-live="polite" className="pointer-events-none absolute bottom-16 left-1/2 z-20 max-w-[90vw] -translate-x-1/2 rounded-full border border-lime-300/20 bg-black/75 px-4 py-2 text-center text-[11px] font-semibold text-lime-100 shadow-lg backdrop-blur sm:text-xs">
              {checkpointNotice}
            </div>
          )}
          {phase === 'playing' && hud.time < 9 && (
            <div className="game-hint pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/20 bg-black/40 px-4 py-2 text-xs text-stone-200/80 sm:text-sm">
              <span className="hidden sm:inline">WASD / Arrows to move · Auto-fire is on · P to pause</span>
              <span className="sm:hidden">Drag anywhere to move · Auto-fire is on</span>
            </div>
          )}
        </>
      )}

      {/* ---------- MENU ---------- */}
      {phase === 'menu' && (
        <div className="menu-overlay overlay-in absolute inset-0 flex items-start justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(29,28,23,0.18),rgba(6,8,8,0.92))] p-3 sm:p-4">
          <div className="menu-content rise-in my-auto w-full max-w-md space-y-3 py-2 text-center sm:space-y-4 sm:py-3">
            <div className="float-slow">
              <p className="font-display text-xs font-bold uppercase tracking-[0.5em] text-amber-300/80">ASTEROID SALVAGE DIVISION</p>
              <h1 className="title-glow mt-2 font-display text-4xl font-black leading-none tracking-tight sm:text-6xl">
                <span className="text-amber-200">ARENA</span>
                <br />
                <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-stone-200 bg-clip-text text-transparent">SURVIVOR</span>
              </h1>
              <p className="mt-3 text-base text-stone-100/70">Desktop waves hit all at once. Every round stacks enemies, HP, speed, and damage; bosses keep scaling every cycle. Leftover XP is absorbed at wave clear.</p>
            </div>

            <div className="panel rounded-2xl p-3 text-left">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-display text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/60">Choose your run</p>
                  <p className="mt-0.5 text-xs text-stone-100/60">Separate top-ten boards · mode affects score</p>
                </div>
                <span className="font-display text-xs font-bold text-amber-200">{DIFFICULTIES[difficulty].score}× points</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(DIFFICULTIES) as Difficulty[]).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={difficulty === mode}
                    onClick={() => chooseDifficulty(mode)}
                    className={`rounded-xl border px-2 py-2 text-left transition-colors ${difficulty === mode ? 'border-amber-300/70 bg-amber-300/10 shadow-[0_0_18px_rgba(227,168,75,0.12)]' : 'border-white/10 bg-white/[0.02] hover:border-white/25'}`}
                  >
                    <span className={`font-display block text-[10px] font-bold uppercase tracking-wider ${difficulty === mode ? 'text-stone-200' : 'text-white/70'}`}>{DIFFICULTIES[mode].label}</span>
                    <span className="mt-1 block text-[10px] leading-tight text-white/45">{DIFFICULTIES[mode].hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="panel block rounded-xl px-3 py-2 text-left">
              <span className="font-display text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200/70">Pilot callsign · shown publicly</span>
              <input
                value={name}
                onChange={event => updatePilotName(event.target.value)}
                maxLength={14}
                placeholder="Pilot"
                aria-label="Public pilot callsign"
                className="mt-1 w-full rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-amber-300/60"
              />
            </label>
            {installPrompt && (
              <button onClick={installGame} className="btn btn-ghost w-full rounded-xl py-2.5 font-display text-xs uppercase tracking-widest">
                ⤓ Install for offline play
              </button>
            )}
            <button onClick={() => eng()?.start(difficulty)} className="btn btn-primary w-full rounded-2xl py-4 font-display text-lg">
              ▶ Start Run
            </button>

            <div className="grid grid-cols-3 gap-2 text-left text-xs">
              {[
                ['🕹️', 'Move', 'Keys or drag the screen'],
                ['✨', 'Stack', 'Tap again to stack upgrades (capped)'],
                ['👹', 'Bosses + threats', 'Five boss fights. Dodge the railgun lane.'],
              ].map(([i, t, d]) => (
                <div key={t} className="panel rounded-xl p-3">
                  <div className="text-xl">{i}</div>
                  <div className="font-display mt-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">{t}</div>
                  <div className="mt-0.5 text-stone-200/60">{d}</div>
                </div>
              ))}
            </div>

            <div className="panel rounded-2xl p-4 text-left">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-amber-200">{DIFFICULTIES[difficulty].label} · Global Top 10</h2>
                  <p className="mt-0.5 text-[10px] text-stone-200/40">Server-checked wave checkpoints</p>
                </div>
                <span className={`font-display text-[9px] uppercase tracking-widest ${globalBoardOnline ? 'text-lime-200/70' : 'text-orange-200/70'}`}>
                  {!globalScoresEnabled ? '○ local only' : globalBoardOnline === null ? '◌ connecting' : globalBoardOnline ? '● connected' : '○ offline'}
                </span>
              </div>
              {lastCheckpoint && (
                <p className="mb-2 rounded-lg bg-amber-300/[0.07] px-2 py-1.5 text-[10px] text-amber-100/80">
                  Last saved: W{lastCheckpoint.wave} · {lastCheckpoint.score.toLocaleString()} pts
                  {lastCheckpoint.globalRank ? ` · Global ${DIFFICULTIES[lastCheckpoint.difficulty].label} #${lastCheckpoint.globalRank}` : ' · on this device'}
                </p>
              )}
              {checkpointNotice && <p className="mb-2 text-[10px] text-lime-200">{checkpointNotice}</p>}
              {!globalScoresEnabled ? (
                <p className="py-4 text-center text-sm text-stone-200/45">Global board is not configured.</p>
              ) : globalBoardOnline === false ? (
                <p className="py-4 text-center text-sm text-stone-200/45">Global service unavailable. Your device checkpoint is safe.</p>
              ) : (
                <HighScoreTable scores={scoresForDifficulty(globalScores, difficulty)} />
              )}
            </div>

            <div className="panel rounded-2xl p-4 text-left">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-amber-200">{DIFFICULTIES[difficulty].label} · Local High Scores</h2>
                <button onClick={() => setMutedState(m => !m)} className="text-xs text-stone-200/60 hover:text-stone-200">
                  {muted ? '🔇 Sound off' : '🔊 Sound on'}
                </button>
              </div>
              <HighScoreTable scores={scoresForDifficulty(scores, difficulty)} />
            </div>
            <p className="text-xs text-stone-200/40">Enter / Space to start · P / Esc to pause</p>
          </div>
        </div>
      )}

      {/* ---------- PAUSED ---------- */}
      {phase === 'paused' && (
        <div className="overlay-in absolute inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="panel rise-in w-full max-w-xs rounded-3xl p-6 text-center">
            <h2 className="title-glow font-display text-3xl font-black text-amber-200">PAUSED</h2>
            <p className="mt-1 text-sm text-stone-200/60">Catch your breath, pilot.</p>
            <div className="mt-6 space-y-3">
              <button onClick={() => eng()?.resume()} className="btn btn-primary w-full rounded-xl py-3">Resume</button>
              <button onClick={() => eng()?.start()} className="btn btn-ghost w-full rounded-xl py-3">Restart (R)</button>
              <button onClick={() => eng()?.toMenu()} className="btn btn-ghost w-full rounded-xl py-3">Quit to Menu</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- LEVEL UP ---------- */}
      {phase === 'levelup' && (
        <div className="levelup-overlay overlay-in absolute inset-0 flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-3xl text-center">
            <p className="font-display text-xs font-bold uppercase tracking-[0.4em] text-amber-200/80">Level Up</p>
            <h2 className="title-glow font-display text-4xl font-black text-amber-200 sm:text-5xl">LEVEL {hud?.level}</h2>
            <p className="mb-6 mt-1 text-sm text-stone-200/70">Tap an upgrade to <span className="font-bold text-amber-200">stack</span> it · max caps shown · or press 1 / 2 / 3</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
              {choices.map((c, i) => {
                const current = eng()?.getUpgradeLevel(c.id) ?? 0;
                const next = Math.min(current + 1, c.max);
                const isMaxedNext = next >= c.max;
                const unlimited = c.max > 20;
                return (
                  <button
                    key={c.id + i + '-' + current}
                    onClick={() => eng()?.choose(i)}
                    className="upgrade-card rise-in panel group relative flex flex-row items-center gap-4 rounded-2xl p-4 text-left sm:flex-col sm:items-center sm:gap-2 sm:p-6 sm:text-center"
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    <span className="absolute right-3 top-3 hidden h-6 w-6 items-center justify-center rounded-md border border-white/20 font-display text-xs text-stone-200/70 sm:flex">
                      {i + 1}
                    </span>
                    <span className="upgrade-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-3xl shadow-inner sm:h-16 sm:w-16 sm:text-4xl">
                      {c.icon}
                    </span>
                    <span>
                      <span className="font-display block text-sm font-bold uppercase tracking-wider text-amber-100 sm:text-base">{c.name}</span>
                      <span className="mt-1 block text-sm text-stone-200/70">{c.desc}</span>
                      <span className="mt-2 flex items-center gap-2 sm:justify-center">
                        {!unlimited && (
                          <span className="flex gap-1">
                            {Array.from({ length: c.max }).map((_, pi) => (
                              <span
                                key={pi}
                                className={`h-1.5 w-3 rounded-full transition-colors ${
                                  pi < current ? 'bg-amber-300 shadow-[0_0_6px_rgba(255,209,102,0.8)]'
                                    : pi === current ? 'bg-amber-300 shadow-[0_0_8px_rgba(227,168,75,0.9)]'
                                      : 'bg-white/10'
                                }`}
                              />
                            ))}
                          </span>
                        )}
                        <span className="font-display text-[10px] font-bold uppercase tracking-widest text-amber-200/80 tabular-nums">
                          {unlimited ? `Lv ${current}` : `Lv ${current} → ${next}${isMaxedNext ? ' MAX' : ''}`}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ---------- GAME OVER ---------- */}
      {phase === 'over' && stats && (
        <div className="gameover-overlay overlay-in absolute inset-0 flex items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(53,29,19,0.42),rgba(7,8,8,0.95))] p-4">
          <div className="gameover-content shake-in w-full max-w-md space-y-5 py-6">
            <div className="rise-in text-center">
              <p className="font-display text-xs font-bold uppercase tracking-[0.4em] text-orange-300/80">Signal lost</p>
              <h2 className="font-display mt-1 text-5xl font-black text-orange-400 drop-shadow-[0_0_18px_rgba(194,84,63,0.7)] sm:text-6xl">
                GAME OVER
              </h2>
              <p className="font-display mt-2 text-sm font-bold uppercase tracking-[0.3em] text-amber-200">
                Reached Wave {stats.wave}
              </p>
              <p className="mt-1 text-xs text-stone-200/55">
                {DIFFICULTIES[stats.difficulty].label} run · {DIFFICULTIES[stats.difficulty].score}× score multiplier
              </p>
              {lastCheckpoint?.id === localRunIdRef.current && (
                <p className="mt-2 font-display text-[10px] font-bold uppercase tracking-wider text-lime-200/80">
                  Saved through Wave {lastCheckpoint.wave}
                  {lastCheckpoint.globalRank ? ` · Global ${DIFFICULTIES[lastCheckpoint.difficulty].label} #${lastCheckpoint.globalRank}` : ' · device checkpoint'}
                </p>
              )}
            </div>

            <div className="panel rise-in rounded-2xl p-4" style={{ animationDelay: '120ms' }}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Score" value={stats.score.toLocaleString()} color="#ffd166" />
                <Stat label="Kills" value={String(stats.kills)} color="#ff8fb1" />
                <Stat label="Level" value={String(stats.level)} color="#d5c29d" />
                <Stat label="Time" value={fmtTime(stats.time)} color="#c4b5fd" />
              </div>
            </div>

            {qual && (
              <div className="panel rise-in rounded-2xl border-amber-300/40 p-4" style={{ animationDelay: '200ms' }}>
                <p className="font-display text-center text-sm font-bold uppercase tracking-[0.2em] text-amber-200">★ New local record! ★</p>
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={e => { e.preventDefault(); saveRun(); }}
                >
                  <input
                    autoFocus
                    value={name}
                    maxLength={14}
                    onChange={e => updatePilotName(e.target.value)}
                    placeholder="Enter your callsign"
                    className="min-w-0 flex-1 rounded-xl border border-amber-300/30 bg-black/40 px-4 py-2.5 text-white outline-none placeholder:text-white/30 focus:border-amber-300 focus:shadow-[0_0_16px_rgba(227,168,75,0.35)]"
                  />
                  <button type="submit" className="btn btn-primary rounded-xl px-5 text-xs">Save</button>
                </form>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => eng()?.start(stats.difficulty)} className="btn btn-primary flex-1 rounded-2xl py-3.5 text-sm">
                ↻ Play Again <span className="opacity-60">(R)</span>
              </button>
              <button onClick={() => eng()?.toMenu()} className="btn btn-ghost flex-1 rounded-2xl py-3.5 text-sm">
                Menu
              </button>
            </div>

            <div className="panel rounded-2xl p-4">
              <h3 className="font-display mb-2 text-xs font-bold uppercase tracking-[0.2em] text-amber-200">{DIFFICULTIES[stats.difficulty].label} · Local High Scores</h3>
              <HighScoreTable scores={saveList ?? scoresForDifficulty(scores, stats.difficulty)} highlightId={savedId} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
