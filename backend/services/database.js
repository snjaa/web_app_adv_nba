// Optional MongoDB Atlas connection. Local mode needs no npm dependencies.
let db;
export async function database() {
  if (!process.env.MONGODB_URI) return null;
  if (!db)
    db = (async () => {
      const { MongoClient } = await import('mongodb');
      const client = new MongoClient(process.env.MONGODB_URI);
      await client.connect();
      const result = client.db(process.env.MONGODB_DB || 'courtside');
      await result.collection('users').createIndex({ email: 1 }, { unique: true });
      await result.collection('users').createIndex({ id: 1 }, { unique: true });
      await result.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      return result;
    })();
  return db;
}
