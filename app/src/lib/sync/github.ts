/**
 * Minimal GitHub REST client for the private progress repository.
 * Only api.github.com is contacted (it allows cross-origin requests), with a
 * fine-grained token limited to that one repository (Contents: read & write).
 */

export const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly code: 'auth' | 'forbidden' | 'not-found' | 'conflict' | 'network' | 'http' | 'public-repo'
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

export interface RepoRef {
  owner: string;
  name: string;
}

/** "owner/name", also accepts a github.com URL. */
export function parseRepo(text: string): RepoRef | null {
  const m = text
    .trim()
    .replace(/^https?:\/\/github\.com\//, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '')
    .match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  return m ? { owner: m[1], name: m[2] } : null;
}

export interface RemoteFile {
  path: string;
  sha: string;
}

/** What the sync needs from a remote (a fake implements it in tests). */
export interface Remote {
  /** all files of the default branch (empty for an empty repository) */
  files(): Promise<RemoteFile[]>;
  read(file: RemoteFile): Promise<string>;
  /** create or replace a file; `sha` = current blob sha when replacing. Returns the new blob sha. */
  write(path: string, text: string, sha: string | undefined, message: string): Promise<string>;
}

function b64encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function b64decode(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export class GitHubRemote implements Remote {
  private branch?: string;
  /** a new repository has no commit (and no branch) until the first file is written */
  private empty = false;

  constructor(
    readonly repo: RepoRef,
    private readonly token: string,
    private readonly fetchFn: typeof fetch = (i, init) => globalThis.fetch(i, init)
  ) {}

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    let resp: Response;
    try {
      resp = await this.fetchFn(`${API}/repos/${this.repo.owner}/${this.repo.name}${path}`, {
        ...init,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.body ? { 'Content-Type': 'application/json' } : {})
        }
      });
    } catch (err) {
      throw new GitHubError(`GitHub is not reachable: ${(err as Error).message}`, 'network');
    }
    if (resp.ok) return resp;
    if (resp.status === 401) throw new GitHubError('The token is invalid or has expired.', 'auth');
    if (resp.status === 403) throw new GitHubError('The token may not access this repository (Contents: read and write is needed).', 'forbidden');
    if (resp.status === 404) throw new GitHubError('Repository not found, or the token has no access to it.', 'not-found');
    if (resp.status === 409) throw new GitHubError('Conflict (the file changed meanwhile).', 'conflict');
    throw new GitHubError(`GitHub answered HTTP ${resp.status}.`, 'http');
  }

  /** Check repository, visibility and write permission; returns the default branch. */
  async check(): Promise<{ branch: string }> {
    const info = await (await this.call('')).json();
    if (!info.private) {
      throw new GitHubError('This repository is public. Use a private repository for your progress.', 'public-repo');
    }
    if (info.permissions && !info.permissions.push) {
      throw new GitHubError('The token cannot write to this repository (Contents: read and write is needed).', 'forbidden');
    }
    this.branch = info.default_branch ?? 'main';
    return { branch: this.branch! };
  }

  private async defaultBranch(): Promise<string> {
    return this.branch ?? (await this.check()).branch;
  }

  async files(): Promise<RemoteFile[]> {
    const branch = await this.defaultBranch();
    let resp: Response;
    try {
      resp = await this.call(`/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    } catch (err) {
      // an empty repository has no tree yet
      if (err instanceof GitHubError && (err.code === 'conflict' || err.code === 'not-found')) {
        this.empty = true;
        return [];
      }
      throw err;
    }
    const data = await resp.json();
    return (data.tree as { path: string; type: string; sha: string }[])
      .filter((e) => e.type === 'blob')
      .map((e) => ({ path: e.path, sha: e.sha }));
  }

  async read(file: RemoteFile): Promise<string> {
    const data = await (await this.call(`/git/blobs/${file.sha}`)).json();
    return data.encoding === 'base64' ? b64decode(data.content) : data.content;
  }

  async write(path: string, text: string, sha: string | undefined, message: string): Promise<string> {
    const branch = await this.defaultBranch();
    const data = await (
      await this.call(`/contents/${path.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'PUT',
        // in an empty repository the first write creates the default branch
        body: JSON.stringify({ message, content: b64encode(text), ...(this.empty ? {} : { branch }), ...(sha ? { sha } : {}) })
      })
    ).json();
    this.empty = false;
    return data.content.sha;
  }
}

export const _test = { b64encode, b64decode };
