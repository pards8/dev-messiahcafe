import mongoose from 'mongoose';
import Order from '../models/Order.js';

// Simple migration: backfill orderId for existing orders that don't have one.
// Run with: node ./server/src/migrations/20251112_add_orderId.js (ensure MONGO_URI env is set)

async function run(){
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/messiah';
  await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  console.log('Connected to DB');
  const cursor = Order.find({ orderId: { $exists: false } }).cursor();
  let updated = 0;
  for (let doc = await cursor.next(); doc != null; doc = await cursor.next()){
    try{
      const code = `MC-${String(doc._id).slice(-6)}`;
      await Order.updateOne({ _id: doc._id }, { $set: { orderId: code } });
      updated++;
      if (updated % 100 === 0) console.log('updated', updated);
    }catch(e){ console.error('failed for', doc._id, e) }
  }
  console.log('Done. Updated:', updated);
  await mongoose.disconnect();
}

if (require.main === module) run().catch(e=>{ console.error(e); process.exit(1) });
