import mongoose from 'mongoose';

const DeliveryHistorySchema = new mongoose.Schema({
  // riderId may be an ObjectId (real user) or a string identifier like "admin:delivery".
  // Store as string for compatibility with both modes.
  riderId: { type: String, required: true, index: true },
  orderId: { type: String, required: true },
  customerName: { type: String, required: true },
  address: { type: String, required: true },
  deliveryDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['Delivered','Failed'], required: true },
  notes: { type: String },
  proofImage: { type: String }
}, { timestamps: true });

export default mongoose.model('DeliveryHistory', DeliveryHistorySchema);
