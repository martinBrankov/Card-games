/**
 * A small GitHub REST client for the browser, authenticated with the user's own fine-grained token.
 * GETs are conditional (ETag): unchanged answers cost no rate limit and tell the panel nothing changed.
 */
const API = 'https://api.github.com';

export class GitHubError extends Error {
    constructor(status, message, path) {
        super(message);
        this.status = status;
        this.path = path;
    }
}

export class GitHub {
    constructor(token, repo) {
        this.token = token;
        this.repo = repo;
        this.cache = new Map(); // url → { etag, data }
        this.version = 0; // grows whenever a GET returns new data
        this.rate = null; // { remaining, limit, reset }
    }

    get owner() { return this.repo.split('/')[0]; }
    r(path) { return `/repos/${this.repo}${path}`; }

    async request(method, path, body, { accept = 'application/vnd.github+json', raw = false } = {}) {
        const url = path.startsWith('http') ? path : `${API}${path}`;
        const headers = { Accept: accept, Authorization: `Bearer ${this.token}`, 'X-GitHub-Api-Version': '2022-11-28' };
        const cached = method === 'GET' && !raw ? this.cache.get(url) : null;
        if (cached?.etag) headers['If-None-Match'] = cached.etag;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        let res;
        try {
            res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' });
        } catch (e) {
            throw new GitHubError(0, String(e?.message ?? e), path);
        }
        const remaining = res.headers.get('x-ratelimit-remaining');
        if (remaining !== null) this.rate = { remaining: Number(remaining), limit: Number(res.headers.get('x-ratelimit-limit')), reset: Number(res.headers.get('x-ratelimit-reset')) };
        if (res.status === 304 && cached) return cached.data;
        if (!res.ok) {
            let message = res.statusText;
            try { message = (await res.json()).message ?? message; } catch { /* not json */ }
            throw new GitHubError(res.status, message, path);
        }
        if (raw) return res.blob();
        const data = res.status === 204 ? null : await res.json();
        if (method === 'GET') {
            const etag = res.headers.get('etag');
            if (etag) this.cache.set(url, { etag, data });
            this.version++;
        } else {
            this.cache.clear(); // a write can change any list
            this.version++;
        }
        return data;
    }

    get(path, opts) { return this.request('GET', path, undefined, opts); }
    post(path, body) { return this.request('POST', path, body ?? {}); }
    patch(path, body) { return this.request('PATCH', path, body); }
    put(path, body) { return this.request('PUT', path, body ?? {}); }
    del(path) { return this.request('DELETE', path); }

    /** null instead of an error on 404 (and on 403 when `forbiddenAsNull`). */
    async maybe(promise, forbiddenAsNull = false) {
        try { return await promise; } catch (e) {
            if (e.status === 404 || (forbiddenAsNull && e.status === 403)) return null;
            throw e;
        }
    }

    user() { return this.get('/user'); }
    repoInfo() { return this.get(this.r('')); }
    myRepos() { return this.get('/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator'); }

    issues(labels, state = 'open') { return this.get(this.r(`/issues?labels=${encodeURIComponent(labels)}&state=${state}&per_page=100&sort=updated`)); }
    issue(n) { return this.get(this.r(`/issues/${n}`)); }
    comments(n) { return this.get(this.r(`/issues/${n}/comments?per_page=100`)); }
    createIssue(data) { return this.post(this.r('/issues'), data); }
    updateIssue(n, data) { return this.patch(this.r(`/issues/${n}`), data); }
    setLabels(n, labels) { return this.put(this.r(`/issues/${n}/labels`), { labels }); }
    addLabels(n, labels) { return this.post(this.r(`/issues/${n}/labels`), { labels }); }
    comment(n, body) { return this.post(this.r(`/issues/${n}/comments`), { body }); }
    recentComments() { return this.get(this.r('/issues/comments?sort=updated&direction=desc&per_page=50')); }
    recentReviewComments() { return this.get(this.r('/pulls/comments?sort=updated&direction=desc&per_page=50')); }
    labels() { return this.get(this.r('/labels?per_page=100')); }
    createLabel(l) { return this.post(this.r('/labels'), l); }

    pulls(state = 'open') { return this.get(this.r(`/pulls?state=${state}&per_page=50&sort=updated&direction=desc`)); }
    pull(n) { return this.get(this.r(`/pulls/${n}`)); }
    pullFiles(n) { return this.get(this.r(`/pulls/${n}/files?per_page=100`)); }
    reviews(n) { return this.get(this.r(`/pulls/${n}/reviews?per_page=100`)); }
    createPull(data) { return this.post(this.r('/pulls'), data); }
    branchRef(branch) { return this.get(this.r(`/git/ref/heads/${encodePath(branch)}`)); }
    createBranch(branch, sha) { return this.post(this.r('/git/refs'), { ref: `refs/heads/${branch}`, sha }); }
    merge(n, title) { return this.put(this.r(`/pulls/${n}/merge`), { merge_method: 'squash', commit_title: title }); }
    closePull(n) { return this.patch(this.r(`/pulls/${n}`), { state: 'closed' }); }
    checkRuns(sha) { return this.get(this.r(`/commits/${sha}/check-runs?per_page=50`)); }
    branchesMatching(prefix) { return this.get(this.r(`/git/matching-refs/heads/${prefix}`)); }

    workflow(file) { return this.get(this.r(`/actions/workflows/${file}`)); }
    enableWorkflow(file) { return this.put(this.r(`/actions/workflows/${file}/enable`)); }
    disableWorkflow(file) { return this.put(this.r(`/actions/workflows/${file}/disable`)); }
    runs(file, extra = '', per = 10) { return this.get(this.r(`/actions/workflows/${file}/runs?per_page=${per}${extra}`)); }
    cancelRun(id) { return this.post(this.r(`/actions/runs/${id}/cancel`)); }
    secret(name) { return this.get(this.r(`/actions/secrets/${name}`)); }

    contents(path, ref) { return this.get(this.r(`/contents/${encodePath(path)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`)); }
    rawFile(path) { return this.get(this.r(`/contents/${encodePath(path)}`), { accept: 'application/vnd.github.raw', raw: true }); }
    putFile(path, base64, message, sha, branch) {
        return this.put(this.r(`/contents/${encodePath(path)}`), { message, content: base64, ...(sha ? { sha } : {}), ...(branch ? { branch } : {}) });
    }

    /** ai-team/config.json → { config, sha } (null when missing). */
    async config() {
        const file = await this.maybe(this.contents('ai-team/config.json'));
        if (!file) return null;
        return { config: JSON.parse(decodeBase64(file.content)), sha: file.sha };
    }
    async saveConfig(config, sha, message) {
        const text = `${JSON.stringify(config, null, 2)}\n`;
        return this.putFile('ai-team/config.json', encodeBase64(text), message, sha);
    }
}

const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

export function encodeBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
}
export function decodeBase64(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
/** A File → base64 (no data: prefix). */
export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}
