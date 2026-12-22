import { defineFunction } from '@aws-amplify/backend';

// One function, two ways in: the Sunday 20:00 IST schedule (14:30 UTC) and the generateReport mutation.
export const weeklyReport = defineFunction({
  name: 'weekly-report',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 300,
  memoryMB: 512,
  schedule: '30 14 ? * 1 *', // day-of-week 1 = Sunday
  resourceGroupName: 'data',
});
