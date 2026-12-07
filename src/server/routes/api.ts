import { Hono, type Context } from 'hono';
import { context, redis } from '@devvit/web/server';
import { RelayError, completeRelay, handoffRelay, readRelay, readDailyHistory } from '../core/relay';

export const api = new Hono();

function postId(): string {
  if (!context.postId) throw new RelayError(400, 'Open RELAYSHIFT from a Reddit game post');
  return context.postId;
}
function userId(): string {
  if (!context.userId) throw new RelayError(401, 'Reddit login required to play');
  return context.userId;
}
function fail(c: Context, error: unknown) {
  if (error instanceof RelayError) return c.json({ error: error.message }, error.status as 400 | 401 | 404 | 409 | 422 | 500);
  console.error('RELAYSHIFT API error', error);
  return c.json({ error: 'Temporary server problem' }, 500);
}
async function input(c: Context): Promise<unknown> {
  const length = Number(c.req.header('content-length') || '0');
  if (length > 4096) throw new RelayError(413, 'Request is too large');
  return c.req.json().catch(() => { throw new RelayError(400, 'Invalid JSON'); });
}

api.get('/state', async (c) => {
  const started=Date.now();
  try {
    return c.json(await readRelay(redis, postId(), context.userId, c.req.query('node'), c.req.query('day')));
  } catch (error) { return fail(c, error); } finally { console.info('[RS perf] state server ms', Date.now()-started); }
});

api.get('/history', async (c) => {
  const started=Date.now();
  try { return c.json(await readDailyHistory(redis, postId(), context.userId)); } catch (error) { return fail(c,error); } finally { console.info('[RS perf] history server ms', Date.now()-started); }
});

api.post('/complete', async (c) => {
  try {
    const result = await completeRelay(redis, postId(), userId(), await input(c));
    return c.json({ progress: result });
  } catch (error) { return fail(c, error); }
});

api.post('/handoff', async (c) => {
  try {
    const child = await handoffRelay(redis, postId(), userId(), await input(c));
    return c.json({ child });
  } catch (error) { return fail(c, error); }
});
