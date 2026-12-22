import { defineFunction, secret } from '@aws-amplify/backend';

/**
 * One Lambda for both halves of the Bol Alexa skill: Alexa calls it with Smart Home directives
 * (account linking grant, discovery, state), and the app calls it through the alexaHelp mutation to
 * ring the "Bol Help" doorbell. Deploy with ALEXA_SKILL_ID set (see docs/ALEXA.md) to switch it on.
 */
export const alexa = defineFunction({
  name: 'alexa',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
  memoryMB: 256,
  resourceGroupName: 'data',
  environment: process.env.ALEXA_SKILL_ID
    ? {
        ALEXA_CLIENT_ID: secret('ALEXA_CLIENT_ID'),
        ALEXA_CLIENT_SECRET: secret('ALEXA_CLIENT_SECRET'),
      }
    : {},
});
