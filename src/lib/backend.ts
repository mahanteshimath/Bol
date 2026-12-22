import { createClient } from '@aws-amplifygen3/backend-client-js';

/**
 * The one Amplify Gen 3 client: Better Auth sign-in plus the Data API (Postgres, row-level security).
 * Created at app load, so an email-verification or password-reset redirect can finish its sign-in.
 * The URL and key are public; `aws amplifygen3 local run` and every deployment set them for the build.
 */
export const backend = createClient(
  import.meta.env.AMPLIFY_BACKEND_URL,
  import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
);

/** The signed-in user's access token (refreshed by the client), for the Bol API under /api. */
export async function accessToken() {
  const { data } = await backend.auth.getSession();
  return data?.session?.access_token;
}

/** POST to the Bol API (same origin). Throws on network or server failure; known refusals come back as `error`. */
export async function apiCall<T>(path: string, body: unknown = {}): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Bol API ${path} ${res.status}`);
  return res.json() as Promise<T>;
}
