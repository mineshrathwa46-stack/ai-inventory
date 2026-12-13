import { MongoClient, Db } from 'mongodb';

let client: MongoClient | null = null;
let database: Db | null = null;

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('MONGODB_URI is not configured');
  return uri;
}

export async function connectMongo(): Promise<Db> {
  if (database) return database;

  client = new MongoClient(getMongoUri());
  await client.connect();
  database = client.db(process.env.MONGODB_DB_NAME || 'stocktine');
  return database;
}

export async function loadMongoState(): Promise<any | null> {
  const db = await connectMongo();
  return db.collection('app_state').findOne({ key: 'main' });
}

export async function saveMongoState(state: any): Promise<void> {
  const db = await connectMongo();
  const { store: _legacyStore, ...stateWithoutLegacyStore } = state;
  await db.collection('app_state').updateOne(
    { key: 'main' },
    {
      $set: { ...stateWithoutLegacyStore, key: 'main', updatedAt: new Date() },
      $unset: { store: '', subscription: '' }
    },
    { upsert: true }
  );
}

export async function saveStoreProfileFields(
  userId: string,
  profile: {
    name: string;
    category?: string;
    address: string;
    gstNumber: string;
    ownerName: string;
    contactNumber: string;
    logoDataUrl: string;
  }
): Promise<void> {
  const db = await connectMongo();
  const storePrefix = `storesByUser.${userId}`;
  const updates: Record<string, unknown> = {
    [`${storePrefix}.name`]: profile.name,
    [`${storePrefix}.address`]: profile.address,
    [`${storePrefix}.gstNumber`]: profile.gstNumber,
    [`${storePrefix}.ownerName`]: profile.ownerName,
    [`${storePrefix}.contactNumber`]: profile.contactNumber,
    [`${storePrefix}.logoDataUrl`]: profile.logoDataUrl,
    'users.$[user].storeName': profile.name,
    'users.$[user].name': profile.ownerName
  };
  if (profile.category !== undefined) {
    updates[`${storePrefix}.category`] = profile.category;
    updates['users.$[user].storeCategory'] = profile.category;
  }

  await db.collection('app_state').updateOne(
    { key: 'main' },
    { $set: updates },
    { arrayFilters: [{ 'user.id': userId }], upsert: true }
  );
}

export async function closeMongo(): Promise<void> {
  await client?.close();
  client = null;
  database = null;
}
