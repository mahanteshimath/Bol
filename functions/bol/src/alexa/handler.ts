import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { db, must } from '../shared/backend';
import {
  acceptGrantResponse,
  COOLDOWN_MS,
  discoveryResponse,
  doorbellPress,
  errorResponse,
  stateReport,
} from './logic';

type Directive = {
  directive: {
    header: { namespace: string; name: string; messageId: string; correlationToken?: string };
    endpoint?: { scope?: { token?: string } };
    payload: { scope?: { token?: string }; grant?: { code: string }; grantee?: { token: string } };
  };
};
type Result = { error?: string };

const LWA = 'https://api.amazon.com/auth/o2/token';
// The event must go to the gateway of the person's Alexa region (India uses EU); the others reject it.
const EVENTS = ['api.amazonalexa.com', 'api.eu.amazonalexa.com', 'api.fe.amazonalexa.com'].map(
  (host) => `https://${host}/v3/events`,
);

/** LWA token call (code -> refresh token on linking, refresh token -> access token on HELP). */
async function lwa(params: Record<string, string>) {
  const res = await fetch(LWA, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      ...params,
      client_id: process.env.ALEXA_CLIENT_ID ?? '',
      client_secret: process.env.ALEXA_CLIENT_SECRET ?? '',
    }),
  });
  if (!res.ok) throw new Error(`LWA ${res.status}`);
  return (await res.json()) as { access_token: string; refresh_token?: string };
}

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const token = () => randomBytes(32).toString('base64url');

/** The Bol user behind an account-linking access token we issued (only its hash is stored). */
async function userOf(accessToken: string | undefined) {
  if (!accessToken) throw new Error('no token');
  const link = must(
    await db()
      .from('alexa_links')
      .select('owner')
      .eq('accessHash', sha256(accessToken))
      .gt('accessExpiresAt', new Date().toISOString())
      .maybeSingle(),
  ) as { owner: string } | null;
  if (!link) throw new Error('unknown or expired token');
  return link.owner;
}

/** Smart Home directives, forwarded by the bridge Lambda that the Alexa skill invokes. */
export async function skill({ directive: d }: Directive) {
  const { namespace, name, messageId, correlationToken } = d.header;
  const reply = randomUUID();
  try {
    if (namespace === 'Alexa.Authorization' && name === 'AcceptGrant') {
      const owner = await userOf(d.payload.grantee?.token);
      const { refresh_token } = await lwa({
        grant_type: 'authorization_code',
        code: d.payload.grant?.code ?? '',
      });
      must(
        await db()
          .from('alexa_links')
          .update({ lwaRefreshToken: refresh_token ?? null })
          .eq('owner', owner),
      );
      return acceptGrantResponse(reply);
    }
    if (namespace === 'Alexa.Discovery') {
      await userOf(d.payload.scope?.token);
      return discoveryResponse(reply);
    }
    if (namespace === 'Alexa' && name === 'ReportState') {
      await userOf(d.endpoint?.scope?.token);
      return stateReport(reply, correlationToken, new Date());
    }
    return errorResponse(reply, 'INVALID_DIRECTIVE', `${namespace}.${name} is not supported`);
  } catch (e) {
    console.error('alexa directive failed', namespace, name, messageId, e);
    return namespace === 'Alexa.Authorization'
      ? {
          event: {
            header: { namespace, name: 'ErrorResponse', messageId: reply, payloadVersion: '3' },
            payload: { type: 'ACCEPT_GRANT_FAILED', message: 'Linking failed' },
          },
        }
      : errorResponse(reply, 'INVALID_AUTHORIZATION_CREDENTIAL', 'Link Bol again');
  }
}

/** POST /api/alexa/help: ring the caller's linked Echo devices, at most once per 30 seconds. */
export async function help(uid: string): Promise<Result> {
  const link = must(
    await db().from('alexa_links').select('lwaRefreshToken').eq('owner', uid).maybeSingle(),
  ) as { lwaRefreshToken: string | null } | null;
  if (!link?.lwaRefreshToken) return { error: 'NOT_LINKED' };

  const now = Date.now();
  // Claim the press first, in one conditional update, so two quick HELPs can't both get through.
  const since = new Date(now - COOLDOWN_MS).toISOString();
  const claimed = must(
    await db()
      .from('alexa_links')
      .update({ lastPress: new Date(now).toISOString() })
      .eq('owner', uid)
      .or(`lastPress.is.null,lastPress.lt.${since}`)
      .select('owner'),
  ) as unknown[];
  if (!claimed.length) return { error: 'TOO_SOON' };

  try {
    const { access_token } = await lwa({
      grant_type: 'refresh_token',
      refresh_token: link.lwaRefreshToken,
    });
    const body = JSON.stringify(doorbellPress(access_token, randomUUID(), new Date(now)));
    const errors: string[] = [];
    for (const url of EVENTS) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${access_token}` },
        body,
      });
      if (res.ok) return {};
      errors.push(`${url} ${res.status} ${await res.text()}`);
    }
    throw new Error(`events ${errors.join('; ')}`);
  } catch (e) {
    console.error('doorbell press failed', e);
    return { error: 'FAILED' };
  }
}

// ---- Account linking: a minimal OAuth 2.0 authorization-code server for the Alexa skill. ----
// Gen 2 used the Cognito hosted UI; Better Auth here has no OAuth provider, so Bol issues its own
// opaque tokens. Alexa is the only client (LINK_CLIENT_ID/SECRET), redirecting only to its own hosts.

const CODE_MS = 5 * 60_000;
const ACCESS_S = 3600;
export const ALEXA_REDIRECT =
  /^https:\/\/(pitangui\.amazon\.com|layla\.amazon\.com|alexa\.amazon\.co\.jp)\/api\/skill\/link\/[A-Z0-9]+$/;

const same = (a: string, b: string) =>
  a.length === b.length && b.length > 0 && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The authorize request is only for our Alexa client and Alexa's own redirect pages. */
export const validAuthorize = (q: Record<string, string | undefined>) =>
  q.response_type === 'code' &&
  !!q.client_id &&
  same(q.client_id, process.env.LINK_CLIENT_ID ?? '') &&
  ALEXA_REDIRECT.test(q.redirect_uri ?? '');

/** The signed-in parent said yes on /alexa/link: a one-time code for Alexa, valid 5 minutes. */
export async function issueCode(uid: string, q: Record<string, string | undefined>) {
  if (!validAuthorize(q)) return { error: 'BAD_REQUEST' };
  const code = token();
  must(
    await db()
      .from('oauth_codes')
      .insert({
        codeHash: sha256(code),
        owner: uid,
        redirectUri: q.redirect_uri,
        expiresAt: new Date(Date.now() + CODE_MS).toISOString(),
      }),
  );
  const to = new URL(q.redirect_uri!);
  to.searchParams.set('code', code);
  if (q.state) to.searchParams.set('state', q.state);
  return { redirect: to.toString() };
}

type TokenReply = { status: 200 | 400 | 401; body: Record<string, unknown> };
const oauthError = (status: 400 | 401, error: string): TokenReply => ({ status, body: { error } });

/** Alexa trades the code (or later its refresh token) for tokens. Client auth: Basic or form. */
export async function tokenEndpoint(
  form: Record<string, string>,
  authorization?: string,
): Promise<TokenReply> {
  let [id, secret] = [form.client_id ?? '', form.client_secret ?? ''];
  if (authorization?.startsWith('Basic ')) {
    const raw = Buffer.from(authorization.slice(6), 'base64').toString();
    const at = raw.indexOf(':');
    [id, secret] = [decodeURIComponent(raw.slice(0, at)), decodeURIComponent(raw.slice(at + 1))];
  }
  if (
    !same(id, process.env.LINK_CLIENT_ID ?? '') ||
    !same(secret, process.env.LINK_CLIENT_SECRET ?? '')
  )
    return oauthError(401, 'invalid_client');

  const access = token();
  const accessExpiresAt = new Date(Date.now() + ACCESS_S * 1000).toISOString();
  if (form.grant_type === 'authorization_code') {
    // Single use: the delete is the claim.
    const [row] = must(
      await db()
        .from('oauth_codes')
        .delete()
        .eq('codeHash', sha256(form.code ?? ''))
        .select('owner, redirectUri, expiresAt'),
    ) as { owner: string; redirectUri: string; expiresAt: string }[];
    if (!row || Date.parse(row.expiresAt) < Date.now() || row.redirectUri !== form.redirect_uri)
      return oauthError(400, 'invalid_grant');
    const refresh = token();
    must(
      await db()
        .from('alexa_links')
        .upsert(
          {
            owner: row.owner,
            accessHash: sha256(access),
            refreshHash: sha256(refresh),
            accessExpiresAt,
          },
          { onConflict: 'owner' },
        ),
    );
    return { status: 200, body: tokens(access, refresh) };
  }
  if (form.grant_type === 'refresh_token' && form.refresh_token) {
    // The refresh token stays the same (Alexa keeps it); only the access token turns over.
    const updated = must(
      await db()
        .from('alexa_links')
        .update({ accessHash: sha256(access), accessExpiresAt })
        .eq('refreshHash', sha256(form.refresh_token))
        .select('owner'),
    ) as unknown[];
    if (!updated.length) return oauthError(400, 'invalid_grant');
    return { status: 200, body: tokens(access, form.refresh_token) };
  }
  return oauthError(400, 'unsupported_grant_type');
}

const tokens = (access: string, refresh: string) => ({
  access_token: access,
  token_type: 'Bearer',
  expires_in: ACCESS_S,
  refresh_token: refresh,
});
