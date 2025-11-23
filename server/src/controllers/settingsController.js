import dayjs from 'dayjs';
import Settings from '../models/Settings.js';
import { emitSettingsUpdated } from '../socket.js';
import { Server } from 'socket.io';

const weekdayKey = ['sun','mon','tue','wed','thu','fri','sat'];

export const getSettings = async (req, res) => {
  const s = await Settings.getSingleton();
  res.json({
    adminUsername: s.adminUsername,
    cashierUsername: s.cashierUsername,
    deliveryUsername: s.deliveryUsername,
    gcashNumber: s.gcashNumber,
    gcashQrUrl: s.gcashQrUrl,
    deliveryFee: s.deliveryFee,
    openingHours: s.openingHours,
    defaultDeliveryMinutes: s.defaultDeliveryMinutes,
  });
};

export const updateSettings = async (req, res) => {
  const s = await Settings.getSingleton();
  const { adminUsername, adminPassword, cashierUsername, cashierPassword, deliveryUsername, deliveryPassword, gcashNumber, gcashQrUrl, openingHours, defaultDeliveryMinutes, deliveryFee } = req.body;
  if (adminUsername) s.adminUsername = adminUsername;
  if (adminPassword) await s.setAdminPassword(adminPassword);
  if (cashierUsername) s.cashierUsername = cashierUsername;
  if (cashierPassword) await s.setCashierPassword(cashierPassword);
  if (deliveryUsername) s.deliveryUsername = deliveryUsername;
  if (deliveryPassword) await s.setDeliveryPassword(deliveryPassword);
  if (gcashNumber !== undefined) s.gcashNumber = gcashNumber;
  if (gcashQrUrl !== undefined) s.gcashQrUrl = gcashQrUrl;
  if (deliveryFee !== undefined) s.deliveryFee = deliveryFee;
  if (openingHours) s.openingHours = openingHours;
  if (defaultDeliveryMinutes !== undefined) s.defaultDeliveryMinutes = defaultDeliveryMinutes;
  await s.save();
  // Broadcast generic update event so clients can refetch settings (reuse menuUpdated naming or add new)
  try { emitSettingsUpdated(); } catch {}
  res.json({ ok: true });
};

export const getHours = async (req, res) => {
  const s = await Settings.getSingleton();
  res.json(s.openingHours || {});
};

export const updateHours = async (req, res) => {
  const s = await Settings.getSingleton();
  const hours = req.body;
  const validDay = d => ['mon','tue','wed','thu','fri','sat','sun'].includes(d);
  for(const d of Object.keys(hours)){
    if(!validDay(d)) return res.status(400).json({ message: 'Invalid day key '+d });
    const ent = hours[d];
    if(ent.enabled){
      const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/; // 24h HH:MM
      if(!timeRegex.test(ent.open||'')) return res.status(400).json({ message: `Invalid open time for ${d}` });
      if(!timeRegex.test(ent.close||'')) return res.status(400).json({ message: `Invalid close time for ${d}` });
    }
  }
  s.openingHours = hours;
  await s.save();
  res.json({ ok:true });
};

export const isOpen = async (req, res) => {
  const s = await Settings.getSingleton();
  const now = dayjs();
  const day = weekdayKey[now.day()];
  const range = s.openingHours?.[day];
  if (!range || range.enabled === false || !range.open || !range.close) return res.json({ open: false });
  const [oh, om] = range.open.split(':').map(Number);
  const [ch, cm] = range.close.split(':').map(Number);
  const openT = now.hour(oh).minute(om).second(0);
  const closeT = now.hour(ch).minute(cm).second(0);
  const open = now.isAfter(openT) && now.isBefore(closeT);
  res.json({ open, day, openTime: range.open, closeTime: range.close });
};

export const getPublicPayment = async (req, res) => {
  const s = await Settings.getSingleton();
  res.json({ gcashNumber: s.gcashNumber, gcashQrUrl: s.gcashQrUrl, deliveryFee: s.deliveryFee, defaultDeliveryMinutes: s.defaultDeliveryMinutes });
};

export const uploadGcashQr = async (req, res) => {
  if(!req.file) return res.status(400).json({ message:'No file uploaded' });
  // Cloudinary returns the URL in req.file.path
  const url = req.file.path;
  // Optionally persist immediately if query flag set
  if(req.query.save === '1'){
    const s = await Settings.getSingleton();
    s.gcashQrUrl = url;
    await s.save();
    try { emitSettingsUpdated(); } catch {}
  }
  res.json({ url });
};
