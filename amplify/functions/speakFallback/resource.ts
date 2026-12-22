import { defineFunction } from '@aws-amplify/backend';

export const speakFallback = defineFunction({
  name: 'speak-fallback',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
  memoryMB: 256,
  resourceGroupName: 'data',
});
