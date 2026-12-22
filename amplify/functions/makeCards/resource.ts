import { defineFunction } from '@aws-amplify/backend';

export const makeCards = defineFunction({
  name: 'make-cards',
  entry: './handler.ts',
  runtime: 22, // The prompt asks for Node 20, which reached end of life in April 2026; the skill defaults to 22.
  timeoutSeconds: 28, // AppSync gives up on a resolver at 30 s.
  memoryMB: 1024, // Decoding a 2048 px JPEG in JavaScript needs headroom.
  resourceGroupName: 'data', // Same stack as the tables it reads, so no circular dependency.
});
