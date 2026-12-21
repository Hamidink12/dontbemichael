/**
 * Google sign-in for the app's own Google app (docs/designs/google-workspace.md,
 * sections 4 and 5). Main process only.
 *
 * RFC 8252 installed-app flow: the owner's system browser opens Google's
 * consent screen; Google returns to a one-use listener on 127.0.0.1 at a random
 * port; the code is exchanged with PKCE (S256). A desktop client's "secret" is
 * not secret to Google; security rests on PKCE and the loopback return.
 *
 * The client id and secret come from the build (CI adds them to official
 * builds; forks and source builds have none, and Google shows as unavailable).
 * Tokens never leave the main process: the refresh token goes to the secret
 * store, the access token stays in memory (GoogleTokens).
 */
import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { APP_NAME } from '../shared/appName';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';

/** How long the listener waits for the owner to finish on Google's screen. */
export const SIGN_IN_TIMEOUT_MS = 5 * 60_000;
const TOKEN_TIMEOUT_MS = 20_000;

export interface GoogleClient { clientId: string; clientSecret: string }

/** The build's Google key, or null when the build has none. */
export function googleClientFrom(id: string | undefined, secret: string | undefined): GoogleClient | null {
  const clientId = (id ?? '').trim();
  const clientSecret = (secret ?? '').trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** Which key made a sign-in: a short hash, never the key. */
export function keyFingerprint(client: GoogleClient): string {
  return createHash('sha256').update(client.clientId).digest('hex').slice(0, 16);
}

export interface Pkce { verifier: string; challenge: string }

export function newPkce(): Pkce {
  const verifier = randomBytes(48).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

export function authUrl(p: { clientId: string; redirectUri: string; scopes: readonly string[]; state: string; challenge: string; loginHint?: string; base?: string }): string {
  const u = new URL(p.base ?? GOOGLE_AUTH_URL);
  u.searchParams.set('client_id', p.clientId);
  u.searchParams.set('redirect_uri', p.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', p.scopes.join(' '));
  u.searchParams.set('state', p.state);
  u.searchParams.set('code_challenge', p.challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  // A refresh token every time: a second sign-in of the same account would
  // otherwise come back without one.
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  // Allow in Google adds a scope to what the account already gave.
  u.searchParams.set('include_granted_scopes', 'true');
  if (p.loginHint) u.searchParams.set('login_hint', p.loginHint);
  return u.toString();
}

/** Why a token call failed, in kinds the app acts on. */
export type GoogleAuthErrorKind = 'invalid_grant' | 'invalid_client' | 'network' | 'other';

export class GoogleAuthError extends Error {
  constructor(public kind: GoogleAuthErrorKind, message: string) { super(message); }
}

export interface TokenAnswer { access_token: string; expires_in: number; scope?: string; refresh_token?: string; id_token?: string }

export interface AuthDeps {
  client: GoogleClient;
  fetchImpl?: typeof fetch;
  tokenUrl?: string;
  revokeUrl?: string;
}

async function tokenCall(deps: AuthDeps, form: Record<string, string>): Promise<TokenAnswer> {
  const f = deps.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await f(deps.tokenUrl ?? GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: deps.client.clientId, client_secret: deps.client.clientSecret, ...form }).toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
    });
  } catch (e) {
    throw new GoogleAuthError('network', `Google could not be reached (${(e as Error)?.name ?? 'error'}).`);
  }
  let body: Record<string, unknown> = {};
  try { body = await res.json() as Record<string, unknown>; } catch { /* not JSON */ }
  if (!res.ok) {
    const code = typeof body.error === 'string' ? body.error : '';
    if (code === 'invalid_grant') throw new GoogleAuthError('invalid_grant', 'Google no longer accepts this sign-in.');
    if (code === 'invalid_client' || code === 'unauthorized_client') throw new GoogleAuthError('invalid_client', 'This build\'s Google key was refused.');
    throw new GoogleAuthError(res.status >= 500 ? 'network' : 'other', `Google answered ${res.status}.`);
  }
  if (typeof body.access_token !== 'string') throw new GoogleAuthError('other', 'Google sent no access token.');
  return {
    access_token: body.access_token,
    expires_in: typeof body.expires_in === 'number' ? body.expires_in : 3600,
    ...(typeof body.scope === 'string' ? { scope: body.scope } : {}),
    ...(typeof body.refresh_token === 'string' ? { refresh_token: body.refresh_token } : {}),
    ...(typeof body.id_token === 'string' ? { id_token: body.id_token } : {})
  };
}

export function exchangeCode(deps: AuthDeps, code: string, verifier: string, redirectUri: string): Promise<TokenAnswer> {
  return tokenCall(deps, { grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri });
}

export function refreshAccess(deps: AuthDeps, refreshToken: string): Promise<TokenAnswer> {
  return tokenCall(deps, { grant_type: 'refresh_token', refresh_token: refreshToken });
}

/** Revokes a sign-in at Google. False when Google could not be told (offline). */
export async function revokeToken(deps: AuthDeps, token: string): Promise<boolean> {
  const f = deps.fetchImpl ?? fetch;
  try {
    const res = await f(deps.revokeUrl ?? GOOGLE_REVOKE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
    });
    // 400 invalid_token: already gone, which is what was wanted.
    return res.ok || res.status === 400;
  } catch { return false; }
}

/** The email in an id token. It came straight from Google's token endpoint
 *  over TLS, so its signature need not be checked (OpenID Connect 3.1.3.7). */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const part = idToken?.split('.')[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { email?: unknown; email_verified?: unknown };
    if (claims.email_verified === false || claims.email_verified === 'false') return null;
    return typeof claims.email === 'string' && claims.email.includes('@') ? claims.email : null;
  } catch { return null; }
}

export type SignInResult =
  | { ok: true; email: string; tokens: TokenAnswer & { refresh_token: string } }
  | { ok: false; reason: string; cancelled?: boolean };

export interface SignInDeps extends AuthDeps {
  /** Opens the system browser. */
  openExternal: (url: string) => Promise<void>;
  /** Told the sign-in page's address, so the owner can open it again. */
  onUrl?: (url: string) => void;
  scopes: readonly string[];
  loginHint?: string;
  timeoutMs?: number;
  authBase?: string;
  /** Aborted when the owner cancels in the app: the listener closes and the
   *  sign in ends as cancelled (docs/designs/gmail-signin.md, design D3). */
  signal?: AbortSignal;
}

const DONE_PAGE = (ok: boolean): string => `<!doctype html><meta charset="utf-8"><title>${APP_NAME}</title>
<body style="font:16px system-ui;margin:4em auto;max-width:28em;text-align:center">
<p>${ok ? `Giriş yapıldı. Bu sekmeyi kapatıp uygulamaya (${APP_NAME}) dönebilirsiniz.` : `Giriş tamamlanmadı. Uygulamaya (${APP_NAME}) dönüp yeniden deneyin.`}</p></body>`;

/** Words for an `error` Google sent back to the listener. */
function callbackError(code: string): { reason: string; cancelled?: boolean } {
  if (code === 'access_denied') return { reason: 'Giriş Google sayfasında iptal edildi.', cancelled: true };
  if (code === 'admin_policy_enforced') return { reason: 'This account\'s Google Workspace admin has not allowed Digiens AI Ofis. Ask the admin to trust it in the Google Admin console, under Security, API controls.' };
  return { reason: 'Google girişi tamamlamadı. Yeniden deneyin.' };
}

/**
 * One sign-in, start to end. Resolves; never throws. The listener takes one
 * request on 127.0.0.1 and closes after it, or after the timeout.
 */
export async function signIn(deps: SignInDeps): Promise<SignInResult> {
  const pkce = newPkce();
  const state = randomBytes(16).toString('base64url');
  let server: Server | null = null;
  let timer: NodeJS.Timeout | null = null;
  const close = (): void => {
    if (timer) clearTimeout(timer);
    try { server?.close(); server?.closeAllConnections?.(); } catch { /* already closed */ }
  };
  try {
    const got = await new Promise<{ code: string; redirectUri: string } | { error: string }>((resolve, reject) => {
      let redirectUri = '';
      let answered = false;
      server = createServer((req, res) => {
        const u = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
        if (answered) { res.writeHead(410, { 'content-type': 'text/html; charset=utf-8' }).end(DONE_PAGE(false)); return; }
        answered = true;
        const ok = u.searchParams.get('state') === state && !!u.searchParams.get('code');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(DONE_PAGE(ok));
        if (u.searchParams.get('state') !== state) return resolve({ error: 'state' });
        const err = u.searchParams.get('error');
        if (err) return resolve({ error: err });
        const code = u.searchParams.get('code');
        if (!code) return resolve({ error: 'no_code' });
        resolve({ code, redirectUri });
      });
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const port = (server!.address() as AddressInfo).port;
        redirectUri = `http://127.0.0.1:${port}/callback`;
        timer = setTimeout(() => resolve({ error: 'timeout' }), deps.timeoutMs ?? SIGN_IN_TIMEOUT_MS);
        const url = authUrl({ clientId: deps.client.clientId, redirectUri, scopes: deps.scopes, state, challenge: pkce.challenge, loginHint: deps.loginHint, base: deps.authBase });
        deps.onUrl?.(url);
        deps.openExternal(url).catch(() => resolve({ error: 'open' }));
      });
      if (deps.signal?.aborted) resolve({ error: 'cancelled' });
      deps.signal?.addEventListener('abort', () => resolve({ error: 'cancelled' }), { once: true });
    });
    close();
    if ('error' in got) {
      if (got.error === 'cancelled') return { ok: false, reason: 'Giriş iptal edildi.', cancelled: true };
      if (got.error === 'timeout') return { ok: false, reason: 'Giriş çok uzun sürdü. Yeniden deneyin.', cancelled: true };
      if (got.error === 'state') return { ok: false, reason: 'Giriş tamamlanmadı. Yeniden deneyin.' };
      if (got.error === 'open') return { ok: false, reason: 'Tarayıcı açılamadı.' };
      return { ok: false, ...callbackError(got.error) };
    }
    const tokens = await exchangeCode(deps, got.code, pkce.verifier, got.redirectUri);
    if (!tokens.refresh_token) return { ok: false, reason: 'Google kalıcı bir giriş vermedi. Yeniden deneyin.' };
    const email = emailFromIdToken(tokens.id_token);
    if (!email) return { ok: false, reason: 'Google hangi hesapla giriş yapıldığını bildirmedi. Yeniden deneyin.' };
    return { ok: true, email, tokens: { ...tokens, refresh_token: tokens.refresh_token } };
  } catch (e) {
    close();
    if (e instanceof GoogleAuthError) {
      if (e.kind === 'invalid_client') return { ok: false, reason: 'Bu sürümün Google anahtarı reddedildi. Google girişi için resmî indirme gerekir.' };
      if (e.kind === 'network') return { ok: false, reason: 'Google\'a ulaşılamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.' };
    }
    return { ok: false, reason: 'Giriş tamamlanmadı. Yeniden deneyin.' };
  }
}

/**
 * Access tokens, in memory only. One refresh in flight per account, so
 * parallel member calls never race; a refused refresh marks the account.
 */
export class GoogleTokens {
  /** `until` is when `get` stops handing the token out (a minute early);
   *  `expiresAt` is when Google stops taking it. */
  private cache = new Map<string, { token: string; until: number; expiresAt: number }>();
  private inFlight = new Map<string, Promise<string>>();

  constructor(private deps: {
    auth: () => AuthDeps | null;
    refreshToken: (accountId: string) => string | undefined;
    /** Google refused the stored sign-in: show the account as needs attention. */
    refused: (accountId: string, kind: GoogleAuthErrorKind) => void;
    now?: () => number;
  }) {}

  private now(): number { return (this.deps.now ?? Date.now)(); }

  /** A usable access token, or a GoogleAuthError. */
  async get(accountId: string): Promise<string> {
    const hit = this.cache.get(accountId);
    if (hit && hit.until > this.now()) return hit.token;
    const running = this.inFlight.get(accountId);
    if (running) return running;
    const p = this.refresh(accountId).finally(() => this.inFlight.delete(accountId));
    this.inFlight.set(accountId, p);
    return p;
  }

  /**
   * A token with at least `minValidMs` left, and when Google stops taking it
   * (docs/designs/gmail-signin.md, eng A1). Gmail ends an IMAP session signed
   * in with a token when the token expires, so a mail connection opens with
   * one that lasts and retires itself before the end. Shares the cache and the
   * one refresh in flight with `get`.
   */
  async getFresh(accountId: string, minValidMs: number): Promise<{ token: string; expiresAt: number }> {
    const lasts = (): { token: string; expiresAt: number } | null => {
      const hit = this.cache.get(accountId);
      return hit && hit.expiresAt - this.now() >= minValidMs ? { token: hit.token, expiresAt: hit.expiresAt } : null;
    };
    const ok = lasts();
    if (ok) return ok;
    const running = this.inFlight.get(accountId);
    if (running) {
      await running;
      const after = lasts();
      if (after) return after;
    }
    // Too short or none: a new one, whatever the cache still holds.
    const p = this.refresh(accountId).finally(() => this.inFlight.delete(accountId));
    this.inFlight.set(accountId, p);
    const token = await p;
    const hit = this.cache.get(accountId);
    return { token, expiresAt: hit?.token === token ? hit.expiresAt : this.now() };
  }

  /** Keeps the access token a sign in just gave, so the first mail login after
   *  it does not refresh at once. */
  prime(accountId: string, token: string, expiresInSec: number): void {
    const now = this.now();
    this.cache.set(accountId, { token, until: now + Math.max(0, expiresInSec - 60) * 1000, expiresAt: now + Math.max(0, expiresInSec) * 1000 });
  }

  /** Drops a cached token (Google answered 401 with it, or the account went). */
  forget(accountId: string): void {
    this.cache.delete(accountId);
  }

  private async refresh(accountId: string): Promise<string> {
    const auth = this.deps.auth();
    if (!auth) throw new GoogleAuthError('invalid_client', 'This build has no Google key.');
    const rt = this.deps.refreshToken(accountId);
    if (!rt) { this.deps.refused(accountId, 'invalid_grant'); throw new GoogleAuthError('invalid_grant', 'No stored sign in.'); }
    try {
      const t = await refreshAccess(auth, rt);
      // A minute early, so a token never expires mid call.
      const now = this.now();
      this.cache.set(accountId, { token: t.access_token, until: now + Math.max(0, t.expires_in - 60) * 1000, expiresAt: now + Math.max(0, t.expires_in) * 1000 });
      return t.access_token;
    } catch (e) {
      if (e instanceof GoogleAuthError && (e.kind === 'invalid_grant' || e.kind === 'invalid_client')) this.deps.refused(accountId, e.kind);
      throw e;
    }
  }
}
