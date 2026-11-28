import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { demoEnabled } from './security.js';

export async function connectDB() {
  if (demoEnabled()) {
    const memory = await MongoMemoryServer.create({ instance: { dbName: 'civicfix' } });
    try {
      await mongoose.connect(memory.getUri());
    } catch (error) {
      await memory.stop();
      throw error;
    }
    return async () => {
      await mongoose.disconnect();
      await memory.stop();
    };
  }
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('Configure MONGODB_URI for persistent storage.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return () => mongoose.disconnect();
}
