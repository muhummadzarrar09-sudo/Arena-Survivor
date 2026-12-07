import { useEffect, useRef, useState } from 'react';
import { Engine, setMuted, comboMult, type HUD, type OverStats, type Phase, type UpgradeDef } from './game/engine';
import { addScore, loadScores, qualifies, type ScoreEntry } from './game/scores';

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
};

function HighScoreTable({ scores, highlightId }: { scores: ScoreEntry[]; highlightId?: string | null }) {
  if (scores.length === 0) {
    return <p className="py-4 text-center text-sm text-cyan-100/50">No runs yet. Become the first legend.</p>;
  }
  return (
    <div className="max-h-56 overflow-y-auto pr-1">
      <table className="w-full text-left text-sm">
        <thead className="font-display text-[10px] uppercase tracking-widest text-cyan-200/60">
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
                <td className="py-1.5 pl-2 font-display text-xs text-cyan-200/70">{i + 1}</td>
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
      <div className="font-display text-[10px] uppercase tracking-[0.2em] text-cyan-100/50">{label}</div>
      <div className="font-display text-lg font-bold tabular-nums" style={{ color }}>{value}</div>
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [phase, setPhase] = useState<Phase>('menu');
  const [hud, setHud] = useState<HUD | null>(null);
  const [choices, setChoices] = useState<UpgradeDef[]>([]);
  const [stats, setStats] = useState<OverStats | null>(null);
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadScores());
  const [muted, setMutedState] = useState(false);
  const [name, setName] = useState('');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveList, setSaveList] = useState<ScoreEntry[] | null>(null);
  const [hurtKey, setHurtKey] = useState(0);
  const [lastHp, setLastHp] = useState<number | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new Engine(canvasRef.current, {
      onPhase: (ph, extra) => {
        setPhase(ph);
        if (extra?.choices) setChoices(extra.choices);
        if (extra?.stats) {
          setStats(extra.stats);
          setName('');
          setSavedId(null);
          setSaveList(null);
        }
      },
      onHUD: h => setHud(h),
    });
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

  const eng = () => engineRef.current;
  const qual = stats ? !savedId && qualifies(stats.score, scores) : false;

  const saveRun = () => {
    if (!stats || savedId) return;
    const trimmed = name.trim().slice(0, 14) || 'Pilot';
    const { list, id } = addScore({ name: trimmed, score: stats.score, kills: stats.kills, level: stats.level, time: stats.time, wave: stats.wave });
    setScores(list);
    setSavedId(id);
    setSaveList(list);
  };

  const hpPct = hud ? (hud.hp / hud.maxHp) * 100 : 100;
  const xpPct = hud ? (hud.xp / hud.xpNeed) * 100 : 0;
  const inGame = phase !== 'menu' && hud !== null;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#070616] text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* ---------- HUD ---------- */}
      {inGame && (
        <>
          <div
            key={hurtKey}
            className={`pointer-events-none absolute inset-0 ${hurtKey ? 'animate-[hurt_0.35s_ease-out]' : ''}`}
            style={{ boxShadow: 'inset 0 0 120px rgba(255,61,110,0.0)' }}
          />
          <div className="pointer-events-none absolute left-3 top-3 w-[min(46vw,260px)] space-y-2 sm:left-5 sm:top-5">
            <div className="panel flex items-center gap-3 rounded-2xl px-3 py-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-300 to-violet-500 font-display text-sm font-black text-[#07061a] shadow-[0_0_18px_rgba(94,242,255,0.5)]">
                {hud.level}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-[10px] uppercase tracking-[0.2em] text-cyan-200/70">Level</div>
                <div className="hud-bar mt-1 h-2">
                  <div className="bg-gradient-to-r from-amber-300 to-yellow-200" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>
            <div className="panel rounded-2xl px-3 py-2">
              <div className="mb-1 flex items-center justify-between font-display text-[10px] uppercase tracking-[0.2em] text-rose-200/80">
                <span>Hull</span>
                <span className="tabular-nums">{hud.hp}/{hud.maxHp}</span>
              </div>
              <div className="hud-bar h-3">
                <div
                  className="bg-gradient-to-r from-rose-500 via-pink-400 to-rose-300 shadow-[0_0_12px_rgba(255,77,141,0.7)]"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              {hud.shieldMax > 0 && (
                <div className="mt-1.5 flex items-center gap-1">
                  {Array.from({ length: hud.shieldMax }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block h-2.5 w-6 rounded-full ${i < hud.shields ? 'bg-emerald-300 shadow-[0_0_8px_rgba(125,255,212,0.9)]' : 'bg-white/10'}`}
                    />
                  ))}
                  <span className="ml-1 font-display text-[10px] uppercase tracking-[0.2em] text-emerald-200/70">Aegis</span>
                </div>
              )}
            </div>
          </div>

          {/* boss bar + wave tracker */}
          <div className="pointer-events-none absolute left-1/2 top-3 w-[min(72vw,420px)] -translate-x-1/2 sm:top-5">
            {hud.boss ? (
              <div className="panel rounded-2xl px-4 py-2">
                <div className="flex items-center justify-between font-display text-[11px] font-bold uppercase tracking-[0.2em]">
                  <span className="text-rose-300">☠ {hud.boss.name}</span>
                  <span className="text-amber-200 tabular-nums">{Math.ceil(hud.boss.hp).toLocaleString()}</span>
                </div>
                <div className="hud-bar mt-1.5 h-2.5">
                  <div
                    className="bg-gradient-to-r from-rose-600 via-rose-400 to-amber-300 shadow-[0_0_12px_rgba(255,46,99,0.8)]"
                    style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.max) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="mx-auto w-fit rounded-full border border-white/10 bg-black/45 px-4 py-1.5 text-center backdrop-blur-sm">
                {hud.wavePhase === 'break' ? (
                  <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">
                    Wave {hud.wave + (hud.total > 0 || hud.kills > 0 ? 1 : 0)} in {Math.ceil(hud.breakT)}…
                  </span>
                ) : (
                  <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-cyan-100">
                    Wave {hud.wave} · <span className="text-amber-200 tabular-nums">{hud.remaining}</span> left
                  </span>
                )}
                {hud.wavePhase === 'combat' && hud.total > 0 && (
                  <div className="hud-bar mx-auto mt-1.5 h-1.5 w-40">
                    <div
                      className="bg-gradient-to-r from-cyan-300 to-violet-400"
                      style={{ width: `${Math.max(0, Math.min(100, ((hud.total - hud.remaining) / hud.total) * 100))}%` }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="absolute right-3 top-3 flex items-start gap-2 sm:right-5 sm:top-5">
            <div className="panel pointer-events-none rounded-2xl px-4 py-2 text-right">
              <div className="font-display text-[10px] uppercase tracking-[0.2em] text-cyan-200/60">Score</div>
              <div className="font-display text-2xl font-black tabular-nums text-amber-200 drop-shadow-[0_0_10px_rgba(255,200,87,0.5)]">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-0.5 flex justify-end gap-3 text-xs text-cyan-100/70 tabular-nums">
                <span>⏱ {fmtTime(hud.time)}</span>
                <span>☠ {hud.kills}</span>
                <span>W{hud.wave}</span>
              </div>
              {hud.combo > 1 && (
                <div className="mt-1 font-display text-xs font-bold text-pink-300">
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

          {phase === 'playing' && hud.time < 9 && (
            <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-cyan-300/20 bg-black/40 px-4 py-2 text-xs text-cyan-100/80 sm:text-sm">
              <span className="hidden sm:inline">WASD / Arrows to move · Auto-fire is on · P to pause</span>
              <span className="sm:hidden">Drag anywhere to move · Auto-fire is on</span>
            </div>
          )}
        </>
      )}

      {/* ---------- MENU ---------- */}
      {phase === 'menu' && (
        <div className="overlay-in absolute inset-0 flex items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(7,6,22,0.2),rgba(7,6,22,0.85))] p-4">
          <div className="rise-in w-full max-w-md space-y-6 py-6 text-center">
            <div className="float-slow">
              <p className="font-display text-xs font-bold uppercase tracking-[0.5em] text-cyan-300/80">Neon Frontier Presents</p>
              <h1 className="title-glow mt-2 font-display text-5xl font-black leading-none tracking-tight sm:text-6xl">
                <span className="text-cyan-200">ARENA</span>
                <br />
                <span className="bg-gradient-to-r from-pink-400 via-violet-300 to-cyan-300 bg-clip-text text-transparent">SURVIVOR</span>
              </h1>
              <p className="mt-3 text-base text-cyan-50/70">Clear each wave to advance. A boss awaits every 5th wave. Grow stronger with every level.</p>
            </div>

            <button onClick={() => eng()?.start()} className="btn btn-primary w-full rounded-2xl py-4 font-display text-lg">
              ▶ Start Run
            </button>

            <div className="grid grid-cols-3 gap-2 text-left text-xs">
              {[
                ['🕹️', 'Move', 'Keys or drag the screen'],
                ['✨', 'Stack', 'Tap again to stack upgrades (capped)'],
                ['👹', 'Bosses', 'Warden · Hive · Titan'],
              ].map(([i, t, d]) => (
                <div key={t} className="panel rounded-xl p-3">
                  <div className="text-xl">{i}</div>
                  <div className="font-display mt-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200">{t}</div>
                  <div className="mt-0.5 text-cyan-100/60">{d}</div>
                </div>
              ))}
            </div>

            <div className="panel rounded-2xl p-4 text-left">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-amber-200">High Scores</h2>
                <button onClick={() => setMutedState(m => !m)} className="text-xs text-cyan-100/60 hover:text-cyan-100">
                  {muted ? '🔇 Sound off' : '🔊 Sound on'}
                </button>
              </div>
              <HighScoreTable scores={scores} />
            </div>
            <p className="text-xs text-cyan-100/40">Enter / Space to start · P / Esc to pause</p>
          </div>
        </div>
      )}

      {/* ---------- PAUSED ---------- */}
      {phase === 'paused' && (
        <div className="overlay-in absolute inset-0 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
          <div className="panel rise-in w-full max-w-xs rounded-3xl p-6 text-center">
            <h2 className="title-glow font-display text-3xl font-black text-cyan-200">PAUSED</h2>
            <p className="mt-1 text-sm text-cyan-100/60">Catch your breath, pilot.</p>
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
        <div className="overlay-in absolute inset-0 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-3xl text-center">
            <p className="font-display text-xs font-bold uppercase tracking-[0.4em] text-amber-200/80">Level Up</p>
            <h2 className="title-glow font-display text-4xl font-black text-amber-200 sm:text-5xl">LEVEL {hud?.level}</h2>
            <p className="mb-6 mt-1 text-sm text-cyan-100/70">Tap an upgrade to <span className="font-bold text-amber-200">stack</span> it · max caps shown · or press 1 / 2 / 3</p>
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
                    <span className="absolute right-3 top-3 hidden h-6 w-6 items-center justify-center rounded-md border border-white/20 font-display text-xs text-cyan-100/70 sm:flex">
                      {i + 1}
                    </span>
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-3xl shadow-inner sm:h-16 sm:w-16 sm:text-4xl">
                      {c.icon}
                    </span>
                    <span>
                      <span className="font-display block text-sm font-bold uppercase tracking-wider text-amber-100 sm:text-base">{c.name}</span>
                      <span className="mt-1 block text-sm text-cyan-100/70">{c.desc}</span>
                      <span className="mt-2 flex items-center gap-2 sm:justify-center">
                        {!unlimited && (
                          <span className="flex gap-1">
                            {Array.from({ length: c.max }).map((_, pi) => (
                              <span
                                key={pi}
                                className={`h-1.5 w-3 rounded-full transition-colors ${
                                  pi < current ? 'bg-amber-300 shadow-[0_0_6px_rgba(255,209,102,0.8)]'
                                    : pi === current ? 'bg-cyan-300 shadow-[0_0_8px_rgba(94,242,255,0.9)]'
                                      : 'bg-white/10'
                                }`}
                              />
                            ))}
                          </span>
                        )}
                        <span className="font-display text-[10px] font-bold uppercase tracking-widest text-cyan-200/80 tabular-nums">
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
        <div className="overlay-in absolute inset-0 flex items-center justify-center overflow-y-auto bg-[radial-gradient(ellipse_at_center,rgba(40,0,20,0.5),rgba(5,2,10,0.92))] p-4">
          <div className="shake-in w-full max-w-md space-y-5 py-6">
            <div className="rise-in text-center">
              <p className="font-display text-xs font-bold uppercase tracking-[0.4em] text-rose-300/80">Signal lost</p>
              <h2 className="font-display mt-1 text-5xl font-black text-rose-400 drop-shadow-[0_0_18px_rgba(255,61,110,0.7)] sm:text-6xl">
                GAME OVER
              </h2>
              <p className="font-display mt-2 text-sm font-bold uppercase tracking-[0.3em] text-amber-200">
                Reached Wave {stats.wave}
              </p>
            </div>

            <div className="panel rise-in rounded-2xl p-4" style={{ animationDelay: '120ms' }}>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="Score" value={stats.score.toLocaleString()} color="#ffd166" />
                <Stat label="Kills" value={String(stats.kills)} color="#ff8fb1" />
                <Stat label="Level" value={String(stats.level)} color="#5ef2ff" />
                <Stat label="Time" value={fmtTime(stats.time)} color="#c4b5fd" />
              </div>
            </div>

            {qual && (
              <div className="panel rise-in rounded-2xl border-amber-300/40 p-4" style={{ animationDelay: '200ms' }}>
                <p className="font-display text-center text-sm font-bold uppercase tracking-[0.2em] text-amber-200">★ New high score! ★</p>
                <form
                  className="mt-3 flex gap-2"
                  onSubmit={e => { e.preventDefault(); saveRun(); }}
                >
                  <input
                    autoFocus
                    value={name}
                    maxLength={14}
                    onChange={e => setName(e.target.value)}
                    placeholder="Enter your callsign"
                    className="min-w-0 flex-1 rounded-xl border border-cyan-300/30 bg-black/40 px-4 py-2.5 text-white outline-none placeholder:text-white/30 focus:border-cyan-300 focus:shadow-[0_0_16px_rgba(94,242,255,0.35)]"
                  />
                  <button type="submit" className="btn btn-primary rounded-xl px-5 text-xs">Save</button>
                </form>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => eng()?.start()} className="btn btn-primary flex-1 rounded-2xl py-3.5 text-sm">
                ↻ Play Again <span className="opacity-60">(R)</span>
              </button>
              <button onClick={() => eng()?.toMenu()} className="btn btn-ghost flex-1 rounded-2xl py-3.5 text-sm">
                Menu
              </button>
            </div>

            <div className="panel rounded-2xl p-4">
              <h3 className="font-display mb-2 text-xs font-bold uppercase tracking-[0.2em] text-amber-200">High Scores</h3>
              <HighScoreTable scores={saveList ?? scores} highlightId={savedId} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
