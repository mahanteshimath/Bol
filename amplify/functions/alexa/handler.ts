import {
  CognitoIdentityProviderClient,
  GetUserCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import type { AppSyncResolverEvent } from 'aws-lambda';
import { randomUUID } from 'node:crypto';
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

const ddb = new DynamoDBClient({});
const cognito = new CognitoIdentityProviderClient({});
const TABLE = process.env.ALEXA_LINK_TABLE;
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

/** The Bol user behind an Alexa account-linking token (Cognito checks the token itself). */
async function userSub(token: string | undefined) {
  if (!token) throw new Error('no token');
  const user = await cognito.send(new GetUserCommand({ AccessToken: token }));
  const sub = user.UserAttributes?.find((a) => a.Name === 'sub')?.Value;
  if (!sub) throw new Error('no sub');
  return sub;
}

async function skill({ directive: d }: Directive) {
  const { namespace, name, messageId, correlationToken } = d.header;
  const reply = randomUUID();
  try {
    if (namespace === 'Alexa.Authorization' && name === 'AcceptGrant') {
      const sub = await userSub(d.payload.grantee?.token);
      const { refresh_token } = await lwa({
        grant_type: 'authorization_code',
        code: d.payload.grant?.code ?? '',
      });
      await ddb.send(
        new PutItemCommand({
          TableName: TABLE,
          Item: { sub: { S: sub }, refreshToken: { S: refresh_token ?? '' } },
        }),
      );
      return acceptGrantResponse(reply);
    }
    if (namespace === 'Alexa.Discovery') {
      await userSub(d.payload.scope?.token);
      return discoveryResponse(reply);
    }
    if (namespace === 'Alexa' && name === 'ReportState') {
      await userSub(d.endpoint?.scope?.token);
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

/** HELP from the board: ring the caller's linked Echo devices, at most once per 30 seconds. */
async function help(event: AppSyncResolverEvent<Record<string, never>>): Promise<Result> {
  const sub = (event.identity as { sub?: string } | null)?.sub;
  if (!sub) return { error: 'NOT_LINKED' };
  const { Item } = await ddb.send(
    new GetItemCommand({ TableName: TABLE, Key: { sub: { S: sub } } }),
  );
  if (!Item?.refreshToken?.S) return { error: 'NOT_LINKED' };

  const now = Date.now();
  try {
    // Claim the press first, so two quick HELPs can't both get through.
    await ddb.send(
      new UpdateItemCommand({
        TableName: TABLE,
        Key: { sub: { S: sub } },
        UpdateExpression: 'SET lastPress = :now',
        ConditionExpression: 'attribute_not_exists(lastPress) OR lastPress < :since',
        ExpressionAttributeValues: {
          ':now': { N: String(now) },
          ':since': { N: String(now - COOLDOWN_MS) },
        },
      }),
    );
  } catch (e) {
    if ((e as Error).name === 'ConditionalCheckFailedException') return { error: 'TOO_SOON' };
    throw e;
  }

  try {
    const { access_token } = await lwa({
      grant_type: 'refresh_token',
      refresh_token: Item.refreshToken.S,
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

export const handler = (event: Directive | AppSyncResolverEvent<Record<string, never>>) =>
  'directive' in event ? skill(event) : help(event);
