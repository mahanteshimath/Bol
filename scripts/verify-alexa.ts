/**
 * End-to-end check of the Alexa HELP doorbell against a deployed environment (docs/ALEXA.md).
 * Run it after the Bol Help skill is linked on a real Echo account, near that Echo:
 *
 *   BOL_EMAIL=… BOL_PASSWORD=… npx tsx scripts/verify-alexa.ts
 *
 * Needs BOL_API_URL, AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY like the other verify
 * scripts. BOL_EMAIL/BOL_PASSWORD are the Bol account that linked the skill; nothing is created or
 * deleted. A chime can't be heard by a script, so the last check asks you.
 */
import { createInterface } from 'node:readline/promises';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { backendUrl } from '../functions/bol/src/shared/backend';
import { API, check, fail, finish } from './lib';

const { BOL_EMAIL = '', BOL_PASSWORD = '', AMPLIFY_BACKEND_PUBLISHABLE_KEY = '' } = process.env;
if (!BOL_EMAIL || !BOL_PASSWORD) {
  console.error('Set BOL_EMAIL and BOL_PASSWORD to the Bol account that linked the Alexa skill.');
  process.exit(1);
}

const authorize = (q: Record<string, string>) =>
  fetch(`${API}/oauth/authorize?${new URLSearchParams(q)}`, { redirect: 'manual' });
const alexa = { response_type: 'code', client_id: 'alexa-bol', state: 'x' };

try {
  const ok = await authorize({
    ...alexa,
    redirect_uri: 'https://layla.amazon.com/api/skill/link/M2X',
  });
  check(
    'account linking: Alexa client and redirect are sent on to /alexa/link',
    ok.status === 302 && (ok.headers.get('location') ?? '').includes('/alexa/link?'),
  );
  const evil = await authorize({
    ...alexa,
    redirect_uri: 'https://evil.example/api/skill/link/M2X',
  });
  check('account linking: a foreign redirect is refused', evil.status === 400);

  const client = createClient(backendUrl(), AMPLIFY_BACKEND_PUBLISHABLE_KEY);
  const { error } = await client.auth.signIn.email({ email: BOL_EMAIL, password: BOL_PASSWORD });
  const token = (await client.auth.getSession()).data?.session?.access_token;
  check('signed in as the linked parent', !error && !!token);
  const help = async () => {
    const res = await fetch(`${API}/alexa/help`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: '{}',
    });
    return { status: res.status, ...((await res.json()) as { error?: string }) };
  };

  const first = await help();
  // NOT_LINKED: the skill isn't linked or AcceptGrant failed; FAILED: the Alexa Send Events credentials.
  check(
    `HELP accepted by the Alexa event gateway (${first.error ?? 'ok'})`,
    first.status === 200 && !first.error,
  );
  const second = await help();
  check('a second HELP within 30 s is held back (TOO_SOON)', second.error === 'TOO_SOON');

  if (!first.error) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const heard = await rl.question('Did the Echo chime "Someone is at Bol Help"? (y/n) ');
    rl.close();
    check('the Echo chimed (confirmed by a person)', /^y/i.test(heard.trim()));
  }
} catch (e) {
  fail(e);
}
finish('Alexa');
