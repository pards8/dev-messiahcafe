import mongoose from 'mongoose';

const LocationSchema = new mongoose.Schema({
  lat: { type: Number, required: true },
  lng: { type: Number, required: true }
}, { _id: false });

const DeliveryItemSchema = new mongoose.Schema({
  name: { type: String },
  quantity: { type: Number },
  note: { type: String },
  addons: [{ type: String }]
}, { _id: false });

const DeliverySchema = new mongoose.Schema({
  orderId: { type: String, required: true, index: true },
  // Rider is authenticated via admin JWT (Settings-based), so we store the admin id string (e.g., "admin:delivery")
  riderId: { type: String, required: true, index: true },
  customerName: { type: String, required: true },
  contact: { type: String },
  address: { type: String, required: true },
  location: { type: LocationSchema, required: true },
  items: { type: [DeliveryItemSchema], default: [] },
  status: { type: String, enum: ['Pending','Picked Up','On The Way','Delivered','Failed'], default: 'Pending', index: true },
  proofImage: { type: String },
  notes: { type: String }
}, { timestamps: true });

export default mongoose.model('Delivery', DeliverySchema);
