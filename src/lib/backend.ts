import { createClient } from '@aws-amplifygen3/backend-client-js';
import { ApiStatusError, withWakeRetry } from './wake';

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

/**
 * POST to the Bol API (same origin). Throws on network or server failure; known refusals come back as `error`.
 * A backend that is waking from its free-plan pause (502/503/504 or no connection) is retried up to
 * 3 times with a growing wait, and the waking banner shows meanwhile. Only signed-in calls come
 * here: `/demo` and the offline board never touch it.
 */
export function apiCall<T>(path: string, body: unknown = {}): Promise<T> {
  return withWakeRetry(async () => {
    const token = await accessToken();
    const res = await fetch(`/api${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new ApiStatusError(path, res.status);
    return res.json() as Promise<T>;
  });
}
