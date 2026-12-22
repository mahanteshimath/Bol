import {
  DynamoDBClient,
  GetItemCommand,
  QueryCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';

export const ddb = new DynamoDBClient({});
type Key = Record<string, AttributeValue>;

/** Every row of one table whose index key equals `value`, read with unmarshall (AppSync keeps JSON fields as maps). */
export async function queryAll<T>(
  table: string | undefined,
  index: string,
  key: string,
  value: string,
) {
  const items: T[] = [];
  let start: Key | undefined;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: table,
        IndexName: index,
        KeyConditionExpression: '#k = :v',
        ExpressionAttributeNames: { '#k': key },
        ExpressionAttributeValues: { ':v': { S: value } },
        ExclusiveStartKey: start,
      }),
    );
    items.push(...(page.Items ?? []).map((i) => unmarshall(i) as T));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}

export async function getRow<T>(table: string | undefined, id: string) {
  const { Item } = await ddb.send(new GetItemCommand({ TableName: table, Key: { id: { S: id } } }));
  return Item ? (unmarshall(Item) as T) : undefined;
}
