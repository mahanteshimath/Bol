import { defineFunction } from '@aws-amplify/backend';

// Read-only access for therapists: lists what is shared with the caller, or returns one shared child.
export const sharedAccess = defineFunction({
  name: 'shared-access',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
  memoryMB: 256,
  resourceGroupName: 'data',
});
