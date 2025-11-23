import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import BilaoItem from '../models/BilaoItem.js';
import BilaoSet from '../models/BilaoSet.js';
import MenuItem from '../models/MenuItem.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Try server/.env first
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
// Fallback to current working directory .env if not loaded
if (!process.env.MONGO_URI && !process.env.MONGODB_URI) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}

export const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGO_URI not set');
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { dbName: uri.split('/').pop().split('?')[0] });
  console.log('MongoDB connected');
  try {
    const coll = mongoose.connection.collection('users');
    const indexes = await coll.indexes();
    if (indexes.some(ix => ix.name === 'phone_1')) {
      await coll.dropIndex('phone_1');
      console.log('Dropped legacy index users.phone_1');
    }
  } catch (e) {
    // Non-fatal; continue if collection not present yet
  }

  // Backfill and enforce unique indexes for Bilao models
  try {
    // BilaoItem: ensure nameLower exists and indexes are in place
    await mongoose.connection.db.collection('bilaoitems').updateMany(
      { name: { $type: 'string' } },
      [{ $set: { nameLower: { $toLower: { $trim: { input: '$name' } } } } }]
    )
    await BilaoItem.syncIndexes()
  } catch (e) {
    console.warn('BilaoItem index/backfill warning:', e?.message || e)
  }
  try {
    // BilaoSet: ensure nameLower exists and indexes are in place
    await mongoose.connection.db.collection('bilaosets').updateMany(
      { name: { $type: 'string' } },
      [{ $set: { nameLower: { $toLower: { $trim: { input: '$name' } } } } }]
    )
    await BilaoSet.syncIndexes()
  } catch (e) {
    console.warn('BilaoSet index/backfill warning:', e?.message || e)
  }
  try {
    // MenuItem: ensure nameLower exists and indexes are in place
    await mongoose.connection.db.collection('menuitems').updateMany(
      { name: { $type: 'string' } },
      [{ $set: { nameLower: { $toLower: { $trim: { input: '$name' } } } } }]
    )
    await MenuItem.syncIndexes()
  } catch (e) {
    console.warn('MenuItem index/backfill warning:', e?.message || e)
  }
};
