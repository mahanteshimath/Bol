import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';

const ddb = new DynamoDBClient({});

/**
 * Daily counter in the AiQuota table. Atomic: the limit check and the increment are one write, so
 * parallel calls can't overshoot. Returns false when adding (+1) would pass `max`; -1 gives one back.
 */
export async function adjustQuota(key: string, by: 1 | -1, max: number): Promise<boolean> {
  try {
    await ddb.send(
      new UpdateItemCommand({
        TableName: process.env.AI_QUOTA_TABLE,
        Key: { id: { S: key } },
        UpdateExpression: 'ADD #c :by SET #t = :ttl',
        ConditionExpression: by === 1 ? 'attribute_not_exists(#c) OR #c < :max' : undefined,
        ExpressionAttributeNames: { '#c': 'count', '#t': 'ttl' },
        ExpressionAttributeValues: {
          ':by': { N: String(by) },
          ':ttl': { N: String(Math.floor(Date.now() / 1000) + 3 * 86400) },
          ...(by === 1 ? { ':max': { N: String(max) } } : {}),
        },
      }),
    );
    return true;
  } catch (e) {
    if (e instanceof ConditionalCheckFailedException) return false;
    throw e;
  }
}
