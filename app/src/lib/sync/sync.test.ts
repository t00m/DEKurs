import { describe, expect, it } from 'vitest';
import { DekursDB } from '#lib/content/db';
import { Rating, type Grade } from '#lib/review/scheduler';
import { loadCards, recordReview } from '#lib/review/store';
import { exportProgress, importProgress } from './backup';
import { GitHubError, GitHubRemote, parseRepo, _test, type Remote, type RemoteFile } from './github';
import { logPath, monthOf, parse, serialize, syncProgress } from './progress';

const OPTS = { retention: 0.9 };
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 20, 9, 0);

/** In-memory "GitHub": path → { sha, text }. Counts reads and writes. */
class FakeRemote implements Remote {
  files_ = new Map<string, { sha: string; text: string }>();
  reads = 0;
  writes = 0;
  private n = 0;
  async files(): Promise<RemoteFile[]> {
    return [...this.files_].map(([path, f]) => ({ path, sha: f.sha }));
  }
  async read(file: RemoteFile) {
    this.reads++;
    return this.files_.get(file.path)!.text;
  }
  async write(path: string, text: string, sha: string | undefined) {
    const cur = this.files_.get(path);
    if (cur && cur.sha !== sha) throw new Error('sha mismatch');
    if (!cur && sha) throw new Error('file does not exist');
    this.writes++;
    const next = `sha${++this.n}`;
    this.files_.set(path, { sha: next, text });
    return next;
  }
}

let dbn = 0;
async function device(id: string) {
  const db = new DekursDB(`sync-${id}-${dbn++}`);
  await db.setKV('deviceId', id);
  return db;
}

async function answer(db: DekursDB, cardId: string, rating: Grade, ts: number) {
  const cards = await loadCards(db);
  await recordReview(db, cards.get(cardId), cardId, rating, ts, OPTS);
}

describe('log files', () => {
  it('serialises sorted, one event per line, and parses back', () => {
    const events = [
      { cardId: 'noun.b::recognize', ts: 2, rating: Rating.Good, deviceId: 'dev-a' },
      { cardId: 'noun.a::recognize', ts: 1, rating: Rating.Again, deviceId: 'dev-a' }
    ] as const;
    const text = serialize([...events]);
    expect(text.trim().split('\n')).toHaveLength(2);
    expect(parse(text).map((e) => e.ts)).toEqual([1, 2]);
  });

  it('skips malformed or unexpected lines', () => {
    const text = [
      '{"cardId":"noun.a::recognize","ts":1,"rating":3,"deviceId":"dev-a"}',
      'not json',
      '{"cardId":"noun.a::recognize","ts":2,"rating":9,"deviceId":"dev-a"}',
      '{"cardId":"noun.a::recognize","ts":3,"rating":3,"deviceId":"../../etc"}',
      '{"cardId":"no-kind","ts":4,"rating":3,"deviceId":"dev-a"}'
    ].join('\n');
    expect(parse(text)).toHaveLength(1);
  });

  it('months are UTC, paths per device', () => {
    expect(monthOf(Date.UTC(2026, 11, 31, 23, 30))).toBe('2026-12');
    expect(logPath('dev-a', '2026-12')).toBe('logs/dev-a/2026-12.jsonl');
  });
});

describe('syncProgress between two devices', () => {
  it('both devices end with the same schedule', async () => {
    const remote = new FakeRemote();
    const phone = await device('phone-1');
    const laptop = await device('laptop-1');

    await answer(phone, 'noun.kaffee::recognize', Rating.Good, T0);
    await answer(phone, 'noun.tee::recognize', Rating.Again, T0 + 60_000);
    let r = await syncProgress(phone, remote, 'phone-1', OPTS, T0 + DAY);
    expect(r).toMatchObject({ imported: 0, uploaded: 1, devices: 1 });
    expect([...remote.files_.keys()]).toEqual([`logs/phone-1/${monthOf(T0)}.jsonl`]);

    await answer(laptop, 'noun.milch::recognize', Rating.Good, T0 + 2 * DAY);
    // the same card answered on both devices while offline
    await answer(laptop, 'noun.kaffee::recognize', Rating.Hard, T0 + 3 * DAY);
    r = await syncProgress(laptop, remote, 'laptop-1', OPTS);
    expect(r).toMatchObject({ imported: 2, uploaded: 1, devices: 2 });

    r = await syncProgress(phone, remote, 'phone-1', OPTS);
    expect(r).toMatchObject({ imported: 2, uploaded: 0, devices: 2 });

    const a = await loadCards(phone);
    const b = await loadCards(laptop);
    expect(a.size).toBe(3);
    expect(a).toEqual(b);
    // kaffee: both answers count, in time order
    expect(a.get('noun.kaffee::recognize')!.fsrs.reps).toBe(2);
  });

  it('an unchanged second sync reads and writes nothing', async () => {
    const remote = new FakeRemote();
    const phone = await device('phone-2');
    const laptop = await device('laptop-2');
    await answer(phone, 'noun.a::recognize', Rating.Good, T0);
    await answer(laptop, 'noun.b::recognize', Rating.Good, T0);
    await syncProgress(phone, remote, 'phone-2', OPTS);
    await syncProgress(laptop, remote, 'laptop-2', OPTS);
    await syncProgress(phone, remote, 'phone-2', OPTS);
    const before = { reads: remote.reads, writes: remote.writes };
    const r = await syncProgress(phone, remote, 'phone-2', OPTS);
    expect(r).toMatchObject({ imported: 0, uploaded: 0 });
    expect({ reads: remote.reads, writes: remote.writes }).toEqual(before);
  });

  it('uploads only the month that changed', async () => {
    const remote = new FakeRemote();
    const phone = await device('phone-3');
    await answer(phone, 'noun.a::recognize', Rating.Good, Date.UTC(2026, 9, 5));
    await answer(phone, 'noun.b::recognize', Rating.Good, Date.UTC(2026, 10, 5));
    expect((await syncProgress(phone, remote, 'phone-3', OPTS)).uploaded).toBe(2);
    await answer(phone, 'noun.c::recognize', Rating.Good, Date.UTC(2026, 10, 6));
    expect((await syncProgress(phone, remote, 'phone-3', OPTS)).uploaded).toBe(1);
    expect(remote.files_.get('logs/phone-3/2026-11.jsonl')!.text.trim().split('\n')).toHaveLength(2);
  });

  it('works with an empty repository and when nothing was answered', async () => {
    const remote = new FakeRemote();
    const phone = await device('phone-4');
    expect(await syncProgress(phone, remote, 'phone-4', OPTS)).toMatchObject({ imported: 0, uploaded: 0, devices: 0 });
  });

  it('ignores files that are not logs', async () => {
    const remote = new FakeRemote();
    remote.files_.set('README.md', { sha: 'x', text: '# my progress' });
    remote.files_.set('logs/x/notes.txt', { sha: 'y', text: 'hello' });
    const phone = await device('phone-5');
    expect((await syncProgress(phone, remote, 'phone-5', OPTS)).imported).toBe(0);
    expect(remote.reads).toBe(0);
  });
});

describe('backup file', () => {
  it('export → import into another device gives the same schedule', async () => {
    const a = await device('backup-a');
    await answer(a, 'noun.a::recognize', Rating.Good, T0);
    await answer(a, 'noun.a::recognize', Rating.Good, T0 + DAY);
    const { text, count, name } = await exportProgress(a, T0);
    expect(count).toBe(2);
    expect(name).toBe('dekurs-progress-2026-11-20.jsonl');
    const b = await device('backup-b');
    expect(await importProgress(b, text, OPTS)).toBe(2);
    expect(await importProgress(b, text, OPTS)).toBe(0); // idempotent
    expect(await loadCards(b)).toEqual(await loadCards(a));
    await expect(importProgress(b, 'hello', OPTS)).rejects.toThrow(/not a DEKurs progress file/);
  });
});

describe('GitHub client', () => {
  function fakeFetch(routes: Record<string, (init?: RequestInit) => Response>) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      const key = Object.keys(routes).find((k) => url.includes(k));
      return key ? routes[key](init) : new Response('{}', { status: 404 });
    }) as typeof fetch;
    return { fn, calls };
  }
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });

  it('parses repository names and URLs', () => {
    expect(parseRepo('t00m/dekurs-progress')).toEqual({ owner: 't00m', name: 'dekurs-progress' });
    expect(parseRepo('https://github.com/t00m/dekurs-progress.git')).toEqual({ owner: 't00m', name: 'dekurs-progress' });
    expect(parseRepo('not a repo')).toBeNull();
  });

  it('refuses a public repository and maps auth errors', async () => {
    const pub = fakeFetch({ '/repos/o/r': () => json({ private: false, default_branch: 'main', permissions: { push: true } }) });
    await expect(new GitHubRemote({ owner: 'o', name: 'r' }, 't', pub.fn).check()).rejects.toMatchObject({ code: 'public-repo' });
    const bad = fakeFetch({ '/repos/o/r': () => json({ message: 'Bad credentials' }, 401) });
    await expect(new GitHubRemote({ owner: 'o', name: 'r' }, 't', bad.fn).check()).rejects.toBeInstanceOf(GitHubError);
  });

  it('sends the token only to api.github.com; empty repository: first write without branch', async () => {
    let putBody: Record<string, unknown> = {};
    const f = fakeFetch({
      '/git/trees/': () => json({ message: 'Git Repository is empty.' }, 409),
      '/contents/': (init) => {
        putBody = JSON.parse(String(init!.body));
        return json({ content: { sha: 'new' } }, 201);
      },
      '/repos/o/r': () => json({ private: true, default_branch: 'main', permissions: { push: true } })
    });
    const remote = new GitHubRemote({ owner: 'o', name: 'r' }, 'secret-token', f.fn);
    expect(await remote.files()).toEqual([]);
    expect(await remote.write('logs/d/2026-11.jsonl', 'Grüße ß\n', undefined, 'msg')).toBe('new');
    expect(putBody.branch).toBeUndefined();
    expect(_test.b64decode(putBody.content as string)).toBe('Grüße ß\n');
    for (const c of f.calls) {
      expect(c.url.startsWith('https://api.github.com/')).toBe(true);
      expect((c.init?.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    }
  });
});
