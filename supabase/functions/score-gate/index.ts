import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const difficulties = new Set(['cadet', 'standard', 'nightmare']);
const serviceUrl = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!serviceUrl || !serviceKey) throw new Error('Missing server-side Supabase configuration');
const db = createClient(serviceUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function cleanName(value: unknown): string {
  if (typeof value !== 'string') return 'Pilot';
  const name = value.normalize('NFKC').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14);
  return name || 'Pilot';
}
function numberField(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function rateLimit(request: Request, action: 'start' | 'checkpoint' | 'leaderboard') {
  const forwarded = request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  const ipHash = await sha256(forwarded);
  const now = Date.now();
  const windowMs = action === 'leaderboard' ? 60_000 : 3_600_000;
  const limit = action === 'leaderboard' ? 90 : action === 'start' ? 20 : 180;
  const { count, error: countError } = await db.from('score_api_requests')
    .select('id', { count: 'exact', head: true })
    .eq('ip_hash', ipHash)
    .eq('action', action)
    .gt('created_at', new Date(now - windowMs).toISOString());
  if (countError) throw countError;
  if ((count ?? 0) >= limit) return false;
  const { error } = await db.from('score_api_requests').insert({ ip_hash: ipHash, action });
  if (error) throw error;
  return true;
}

async function topScores(difficulty: string) {
  if (!difficulties.has(difficulty)) return json({ error: 'Invalid difficulty' }, 400);
  const { data, error } = await db.from('score_runs')
    .select('id, pilot_name, difficulty, score, kills, level, time_seconds, wave, updated_at')
    .eq('difficulty', difficulty)
    .gt('wave', 0)
    .order('score', { ascending: false })
    .order('wave', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(10);
  if (error) throw error;
  return json({ scores: data ?? [] });
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'POST required' }, 405);
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid request' }, 400);
    const action = body.action;
    if (action !== 'start' && action !== 'checkpoint' && action !== 'leaderboard') return json({ error: 'Unknown action' }, 400);
    if (!(await rateLimit(request, action))) return json({ error: 'Rate limit reached; try again shortly' }, 429);

    if (action === 'leaderboard') return await topScores(String(body.difficulty ?? ''));

    const playerId = typeof body.playerId === 'string' ? body.playerId : '';
    if (!uuidPattern.test(playerId)) return json({ error: 'Invalid player id' }, 400);
    const difficulty = typeof body.difficulty === 'string' ? body.difficulty : '';
    if (!difficulties.has(difficulty)) return json({ error: 'Invalid difficulty' }, 400);

    if (action === 'start') {
      const token = newToken();
      const runId = crypto.randomUUID();
      const { error } = await db.from('score_runs').insert({
        id: runId,
        token_hash: await sha256(token),
        player_id: playerId,
        pilot_name: cleanName(body.name),
        difficulty,
      });
      if (error) throw error;
      return json({ runId, token, wave: 0, score: 0 });
    }

    const runId = typeof body.runId === 'string' ? body.runId : '';
    const token = typeof body.token === 'string' ? body.token : '';
    if (!uuidPattern.test(runId) || token.length < 32 || token.length > 128) return json({ error: 'Invalid run credentials' }, 400);
    const { data: run, error: readError } = await db.from('score_runs')
      .select('id, token_hash, player_id, difficulty, score, kills, level, time_seconds, wave, started_at')
      .eq('id', runId)
      .eq('player_id', playerId)
      .maybeSingle();
    if (readError) throw readError;
    if (!run || run.token_hash !== await sha256(token) || run.difficulty !== difficulty) return json({ error: 'Run token is invalid' }, 403);

    const score = numberField(body.score, 0, 9_000_000_000_000_000);
    const kills = numberField(body.kills, 0, 2_000_000);
    const level = numberField(body.level, 1, 10_000);
    const time = numberField(body.time, 0, 10_000_000);
    const wave = numberField(body.wave, 1, 100_000);
    if (score === null || kills === null || level === null || time === null || wave === null) return json({ error: 'Score values are out of range' }, 400);
    if (wave !== run.wave + 1 || score < run.score || kills < run.kills || level < run.level || time < run.time_seconds) {
      return json({ error: 'Checkpoint is stale or not monotonic' }, 409);
    }

    // Cheap server-side plausibility checks. These stop malformed/impossible
    // payloads, but are not a substitute for deterministic replay verification.
    const elapsed = Math.max(0, (Date.now() - new Date(run.started_at).getTime()) / 1000);
    if (time > elapsed + 45 || kills > time * 180 + 100 || level > wave * 4 + 12 || score > kills * 12_000 + wave * 500_000) {
      return json({ error: 'Checkpoint failed plausibility checks' }, 422);
    }

    const name = cleanName(body.name);
    const { data: updated, error: updateError } = await db.from('score_runs').update({
      pilot_name: name,
      score: Math.floor(score),
      kills: Math.floor(kills),
      level: Math.floor(level),
      time_seconds: time,
      wave: Math.floor(wave),
      updated_at: new Date().toISOString(),
    }).eq('id', runId).eq('wave', run.wave).select('id').maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return json({ error: 'Checkpoint was already recorded' }, 409);

    const { count, error: rankError } = await db.from('score_runs')
      .select('id', { count: 'exact', head: true })
      .eq('difficulty', difficulty)
      .gt('wave', 0)
      .gt('score', score);
    if (rankError) throw rankError;
    return json({ saved: true, runId, wave, score: Math.floor(score), rank: (count ?? 0) + 1, verification: 'checkpoint-plausible' });
  } catch (error) {
    console.error('score-gate error', error);
    return json({ error: 'Could not process score request' }, 500);
  }
});
