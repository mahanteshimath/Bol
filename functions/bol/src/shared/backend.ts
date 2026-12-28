import { createClient } from '@aws-amplifygen3/backend-client-js';
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import { createRemoteJWKSet, jwtVerify } from 'jose';

/** The branch's backend (Data API + auth); Amplify Gen 3 sets it for every deployment and for `local run`. */
export const backendUrl = () => {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) throw new Error('AMPLIFY_BACKEND_URL is not set');
  return url.replace(/\/+$/, '');
};

let service: ReturnType<typeof createClient> | undefined;
/** service_role (SigV4, bypasses RLS): server code only. Every query names its owner filter itself. */
export function db() {
  service ??= createClient(backendUrl(), { awsCredentialsProvider: fromNodeProviderChain() });
  return service;
}

export const admin = () => createServerAdmin({ baseUrl: `${backendUrl()}/auth` });

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type User = { id: string; email?: string; emailVerified: boolean };

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
/** The signed-in user behind `Authorization: Bearer <access_token>`, or undefined. */
export async function userFrom(authorization: string | undefined): Promise<User | undefined> {
  const token = authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return undefined;
  const url = backendUrl();
  jwks ??= createRemoteJWKSet(new URL(`${url}/auth/jwks`), {
    headers: { apikey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '' },
  });
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: url, audience: url });
    if (typeof payload.sub !== 'string') return undefined;
    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return undefined;
  }
}

/** Throws on a Data API error so callers can't mistake a failed read for "no rows". */
export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw new Error(`Data API: ${JSON.stringify(res.error)}`);
  return res.data;
}

/**
 * Daily AI quota (UTC day) in ai_quota. Atomic: the limit check and the increment are one SQL
 * statement. Returns false when +1 would pass `max`; -1 gives one back.
 */
export async function adjustQuota(
  owner: string,
  kind: 'scan' | 'check' | 'speak' | 'report',
  by: 1 | -1,
  max: number,
): Promise<boolean> {
  const res = await db().rpc('adjust_quota', {
    p_owner: owner,
    p_kind: kind,
    p_by: by,
    p_max: max,
  });
  return must(res) === true;
}
