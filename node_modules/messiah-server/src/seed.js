import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './utils/db.js';
import Settings from './models/Settings.js';
import MenuItem from './models/MenuItem.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const sampleMenu = [
  { name: 'Chaopan Special', category: 'Chaopan', price: 120 },
  { name: 'Crispy Fries', category: 'Snack', price: 60 },
  { name: 'Club Sandwich', category: 'Sandwiches', price: 150 },
  { name: 'Family Platter', category: 'Platter', price: 599 },
  { name: 'Bilao Base', category: 'Bilao', price: 0 },
];

async function run() {
  await connectDB();
  const s = await Settings.getSingleton();
  if (!s.openingHours || !s.openingHours.mon) {
    s.openingHours = {
      mon: { open: '08:00', close: '20:00' },
      tue: { open: '08:00', close: '20:00' },
      wed: { open: '08:00', close: '20:00' },
      thu: { open: '08:00', close: '20:00' },
      fri: { open: '08:00', close: '22:00' },
      sat: { open: '09:00', close: '22:00' },
      sun: { open: '09:00', close: '18:00' },
    };
  }
  if (!s.gcashNumber) s.gcashNumber = '09xx-xxx-xxxx';
  if (!s.gcashQrUrl) s.gcashQrUrl = '';
  await s.save();

  const count = await MenuItem.countDocuments();
  if (count === 0) {
    await MenuItem.insertMany(sampleMenu);
    console.log('Inserted sample menu');
  } else {
    console.log('Menu already populated');
  }
  console.log('Seed complete');
  process.exit(0);
}

run().catch((e) => { console.error(e); process.exit(1); });
