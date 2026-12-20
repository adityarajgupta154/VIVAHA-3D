import { setTimeout as delay } from 'node:timers/promises';
import { MEASURE_BYTES } from './compactPlan';

export type TableItem = Record<string, unknown> & {
  PK: string;
  SK: string;
  GSI1PK?: string;
};

export interface TableAdapter {
  get(pk: string, sk: string): Promise<TableItem | null>;
  put(item: TableItem): Promise<void>;
  update(pk: string, sk: string, patch: Record<string, unknown>): Promise<void>;
  queryPrefix(pk: string, skPrefix: string): Promise<TableItem[]>;
  queryGsi1(gsi1pk: string): Promise<TableItem[]>;
  batchPut(items: TableItem[]): Promise<void>;
}

const MAX_DDB_ITEM_BYTES = 400_000;

/** In-memory DynamoDB single-table simulator enforcing PK/SK, GSI1, and 400 KB limit. */
export class MemoryTableAdapter implements TableAdapter {
  private readonly rows = new Map<string, TableItem>();

  private key(pk: string, sk: string): string {
    return `${pk}\u0000${sk}`;
  }

  async get(pk: string, sk: string): Promise<TableItem | null> {
    const found = this.rows.get(this.key(pk, sk));
    return found ? (structuredClone(found) as TableItem) : null;
  }

  async put(item: TableItem): Promise<void> {
    const bytes = MEASURE_BYTES(item);
    if (bytes >= MAX_DDB_ITEM_BYTES) {
      throw new Error(`DynamoDB item size ${bytes} exceeds 400 KB limit`);
    }
    this.rows.set(this.key(item.PK, item.SK), structuredClone(item) as TableItem);
  }

  async update(pk: string, sk: string, patch: Record<string, unknown>): Promise<void> {
    const existing = (await this.get(pk, sk)) ?? ({ PK: pk, SK: sk } as TableItem);
    const merged: TableItem = { ...existing, ...patch, PK: pk, SK: sk };
    await this.put(merged);
  }

  async queryPrefix(pk: string, skPrefix: string): Promise<TableItem[]> {
    const out: TableItem[] = [];
    for (const item of this.rows.values()) {
      if (item.PK === pk && item.SK.startsWith(skPrefix)) {
        out.push(structuredClone(item) as TableItem);
      }
    }
    return out;
  }

  async queryGsi1(gsi1pk: string): Promise<TableItem[]> {
    const out: TableItem[] = [];
    for (const item of this.rows.values()) {
      if (item.GSI1PK === gsi1pk) {
        out.push(structuredClone(item) as TableItem);
      }
    }
    return out;
  }

  async batchPut(items: TableItem[]): Promise<void> {
    for (const item of items) {
      await this.put(item);
    }
  }
}

interface DocClientLike {
  send(command: unknown): Promise<{
    Item?: TableItem;
    Items?: TableItem[];
    LastEvaluatedKey?: Record<string, unknown>;
    UnprocessedItems?: Record<string, Array<{ PutRequest: { Item: TableItem } }>>;
  }>;
}

interface DdbModules {
  doc: DocClientLike;
  GetCommand: new (input: Record<string, unknown>) => unknown;
  PutCommand: new (input: Record<string, unknown>) => unknown;
  UpdateCommand: new (input: Record<string, unknown>) => unknown;
  QueryCommand: new (input: Record<string, unknown>) => unknown;
  BatchWriteCommand: new (input: Record<string, unknown>) => unknown;
}

/** Real AWS SDK v3 DynamoDB DocumentClient adapter (uses Node 20 Lambda runtime SDK). */
export class DynamoTableAdapter implements TableAdapter {
  private readonly tableName: string;
  private cached: Promise<DdbModules> | null = null;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  private async loadSdk(): Promise<DdbModules> {
    if (!this.cached) {
      this.cached = (async () => {
        // Loaded at runtime in Node 20 Lambda where @aws-sdk/* is bundled in /var/runtime
        const lowName = '@aws-sdk/client-dynamodb';
        const libName = '@aws-sdk/lib-dynamodb';
        const lowMod = (await import(/* @vite-ignore */ lowName)) as {
          DynamoDBClient: new (cfg: Record<string, unknown>) => unknown;
        };
        const libMod = (await import(/* @vite-ignore */ libName)) as {
          DynamoDBDocumentClient: { from(c: unknown): DocClientLike };
          GetCommand: DdbModules['GetCommand'];
          PutCommand: DdbModules['PutCommand'];
          UpdateCommand: DdbModules['UpdateCommand'];
          QueryCommand: DdbModules['QueryCommand'];
          BatchWriteCommand: DdbModules['BatchWriteCommand'];
        };
        const client = new lowMod.DynamoDBClient({});
        return {
          doc: libMod.DynamoDBDocumentClient.from(client),
          GetCommand: libMod.GetCommand,
          PutCommand: libMod.PutCommand,
          UpdateCommand: libMod.UpdateCommand,
          QueryCommand: libMod.QueryCommand,
          BatchWriteCommand: libMod.BatchWriteCommand,
        };
      })();
    }
    return this.cached;
  }

  async get(pk: string, sk: string): Promise<TableItem | null> {
    const sdk = await this.loadSdk();
    const res = await sdk.doc.send(new sdk.GetCommand({ TableName: this.tableName, Key: { PK: pk, SK: sk } }));
    return res.Item ?? null;
  }

  async put(item: TableItem): Promise<void> {
    const sdk = await this.loadSdk();
    await sdk.doc.send(new sdk.PutCommand({ TableName: this.tableName, Item: item }));
  }

  async update(pk: string, sk: string, patch: Record<string, unknown>): Promise<void> {
    const sdk = await this.loadSdk();
    const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const sets: string[] = [];
    entries.forEach(([k, v], i) => {
      names[`#k${i}`] = k;
      values[`:v${i}`] = v;
      sets.push(`#k${i} = :v${i}`);
    });
    await sdk.doc.send(
      new sdk.UpdateCommand({
        TableName: this.tableName,
        Key: { PK: pk, SK: sk },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  }

  async queryPrefix(pk: string, skPrefix: string): Promise<TableItem[]> {
    const sdk = await this.loadSdk();
    const items: TableItem[] = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await sdk.doc.send(
        new sdk.QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
          ExpressionAttributeValues: { ':pk': pk, ':sk': skPrefix },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      if (res.Items) items.push(...res.Items);
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);
    return items;
  }

  async queryGsi1(gsi1pk: string): Promise<TableItem[]> {
    const sdk = await this.loadSdk();
    const items: TableItem[] = [];
    let lastKey: Record<string, unknown> | undefined;
    do {
      const res = await sdk.doc.send(
        new sdk.QueryCommand({
          TableName: this.tableName,
          IndexName: 'GSI1',
          KeyConditionExpression: 'GSI1PK = :pk',
          ExpressionAttributeValues: { ':pk': gsi1pk },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      if (res.Items) items.push(...res.Items);
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);
    return items;
  }

  async batchPut(items: TableItem[]): Promise<void> {
    const sdk = await this.loadSdk();
    for (let i = 0; i < items.length; i += 25) {
      let pending = items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } }));
      for (let attempt = 0; attempt < 5 && pending.length > 0; attempt++) {
        const res = (await sdk.doc.send(
          new sdk.BatchWriteCommand({ RequestItems: { [this.tableName]: pending } }),
        )) as { UnprocessedItems?: Record<string, Array<{ PutRequest: { Item: TableItem } }>> };
        pending = res.UnprocessedItems?.[this.tableName] ?? [];
        if (pending.length > 0) {
          await delay(50 * Math.pow(2, attempt));
        }
      }
      if (pending.length > 0) {
        throw new Error(`DynamoDB batchPut left ${pending.length} unprocessed items`);
      }
    }
  }
}
