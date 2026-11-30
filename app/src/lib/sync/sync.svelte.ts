/**
 * Sync state for the UI: connection to the private progress repository,
 * automatic sync (on start, when coming online, shortly after practising)
 * and the last result.
 */
import { db } from '#lib/content/db';
import { platform } from '#lib/platform';
import { review } from '#lib/review/review.svelte';
import { deviceId } from '#lib/review/store';
import { app } from '#lib/state.svelte';
import { GitHubError, GitHubRemote, parseRepo, type RepoRef } from './github';
import { resetSyncState, syncProgress, type SyncResult } from './progress';

const TOKEN = 'github-progress-token';
const REPO_KEY = 'sync.repo';
/** wait this long after the last answer before syncing */
export const AFTER_ANSWER_MS = 30_000;

export type SyncErrorCode = GitHubError['code'] | 'other';

class SyncState {
  repo = $state<RepoRef | null>(null);
  configured = $state(false);
  running = $state(false);
  last = $state<SyncResult | null>(null);
  error = $state<{ code: SyncErrorCode; message: string } | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private started = false;

  async init(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.repo = (await db().getKV<RepoRef>(REPO_KEY)) ?? null;
    this.configured = !!this.repo && !!(await platform.secrets.get(TOKEN));
    this.last = (await db().getKV<SyncResult>('sync.last')) ?? null;
    review.onAnswer = () => this.schedule();
    window.addEventListener('online', () => void this.run());
    if (this.configured && app.online) void this.run();
  }

  private remote(token: string): GitHubRemote {
    return new GitHubRemote(this.repo!, token, platform.fetch);
  }

  /** Check repository and token, store them, and run a first sync. */
  async connect(repoText: string, token: string): Promise<boolean> {
    this.error = null;
    const repo = parseRepo(repoText);
    if (!repo) {
      this.error = { code: 'other', message: 'repo' };
      return false;
    }
    try {
      await new GitHubRemote(repo, token.trim(), platform.fetch).check();
    } catch (err) {
      this.fail(err);
      return false;
    }
    const previous = await db().getKV<RepoRef>(REPO_KEY);
    if (!previous || previous.owner !== repo.owner || previous.name !== repo.name) await resetSyncState(db());
    await db().setKV(REPO_KEY, repo);
    await platform.secrets.set(TOKEN, token.trim());
    this.repo = repo;
    this.configured = true;
    await this.run();
    return this.error === null;
  }

  /** Forget the token on this device (the progress repository is not touched). */
  async disconnect(): Promise<void> {
    clearTimeout(this.timer);
    await platform.secrets.delete(TOKEN);
    this.configured = false;
    this.error = null;
  }

  schedule(delay = AFTER_ANSWER_MS): void {
    if (!this.configured) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), delay);
  }

  async run(): Promise<void> {
    if (!this.configured || this.running || !this.repo) return;
    const token = await platform.secrets.get(TOKEN);
    if (!token) {
      this.configured = false;
      return;
    }
    this.running = true;
    this.error = null;
    try {
      const result = await syncProgress(db(), this.remote(token), await deviceId(db()), {
        retention: app.settings.retention
      });
      this.last = result;
      if (result.imported) await review.load(); // show the merged progress
    } catch (err) {
      this.fail(err);
    } finally {
      this.running = false;
    }
  }

  private fail(err: unknown) {
    this.error =
      err instanceof GitHubError
        ? { code: err.code, message: err.message }
        : { code: 'other', message: err instanceof Error ? err.message : String(err) };
  }
}

export const sync = new SyncState();
