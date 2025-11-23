import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const dayRangeSchema = new mongoose.Schema({
  enabled: { type: Boolean, default: true },
  open: { type: String, default: '' }, // "08:00"
  close: { type: String, default: '' } // "20:00"
}, { _id: false });

const openingHoursSchema = new mongoose.Schema({
  mon: dayRangeSchema,
  tue: dayRangeSchema,
  wed: dayRangeSchema,
  thu: dayRangeSchema,
  fri: dayRangeSchema,
  sat: dayRangeSchema,
  sun: dayRangeSchema,
}, { _id: false });

const settingsSchema = new mongoose.Schema({
  adminUsername: { type: String, default: 'admin' },
  adminPasswordHash: { type: String, required: true },
  cashierUsername: { type: String, default: 'cashier' },
  cashierPasswordHash: { type: String, default: '' },
  deliveryUsername: { type: String, default: 'delivery' },
  deliveryPasswordHash: { type: String, default: '' },
  gcashNumber: { type: String, default: '' },
  gcashQrUrl: { type: String, default: '' },
  deliveryFee: { type: Number, default: 20 },
  openingHours: { type: openingHoursSchema, default: {
    mon:{enabled:true,open:'07:00',close:'22:00'},
    tue:{enabled:true,open:'07:00',close:'22:00'},
    wed:{enabled:true,open:'07:00',close:'22:00'},
    thu:{enabled:true,open:'07:00',close:'22:00'},
    fri:{enabled:true,open:'07:00',close:'22:00'},
    sat:{enabled:true,open:'08:00',close:'23:00'},
    sun:{enabled:true,open:'08:00',close:'21:00'},
  } },
  defaultDeliveryMinutes: { type: Number, default: 45 }
}, { timestamps: true });

settingsSchema.statics.getSingleton = async function () {
  let doc = await this.findOne();
  if (!doc) {
    doc = await this.create({
      adminPasswordHash: await bcrypt.hash('admin', 10),
      cashierPasswordHash: await bcrypt.hash('cashier', 10),
      deliveryPasswordHash: await bcrypt.hash('delivery', 10)
    });
    return doc;
  }
  // Backfill newly introduced fields if missing on existing documents
  let changed = false;
  if (!doc.cashierUsername) { doc.cashierUsername = 'cashier'; changed = true; }
  if (!doc.cashierPasswordHash) { doc.cashierPasswordHash = await bcrypt.hash('cashier', 10); changed = true; }
  if (!doc.deliveryUsername) { doc.deliveryUsername = 'delivery'; changed = true; }
  if (!doc.deliveryPasswordHash) { doc.deliveryPasswordHash = await bcrypt.hash('delivery', 10); changed = true; }
  if (changed) await doc.save();
  return doc;
};

settingsSchema.methods.setAdminPassword = async function (password) {
  this.adminPasswordHash = await bcrypt.hash(password, 10);
};

settingsSchema.methods.compareAdminPassword = function (password) {
  return bcrypt.compare(password, this.adminPasswordHash);
};

// Cashier credentials helpers
settingsSchema.methods.setCashierPassword = async function (password) {
  this.cashierPasswordHash = await bcrypt.hash(password, 10);
};
settingsSchema.methods.compareCashierPassword = function (password) {
  if (!this.cashierPasswordHash) return false;
  return bcrypt.compare(password, this.cashierPasswordHash);
};

// Delivery credentials helpers
settingsSchema.methods.setDeliveryPassword = async function (password) {
  this.deliveryPasswordHash = await bcrypt.hash(password, 10);
};
settingsSchema.methods.compareDeliveryPassword = function (password) {
  if (!this.deliveryPasswordHash) return false;
  return bcrypt.compare(password, this.deliveryPasswordHash);
};

const Settings = mongoose.model('Settings', settingsSchema);
export default Settings;
