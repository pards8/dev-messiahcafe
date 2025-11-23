import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
  name: String,
  quantity: Number,
  price: Number,
  note: String,
  addons: [{ type: String }],
  // Pricing snapshots at time of order
  unitAddonsTotal: { type: Number }, // addons cost per single unit
  lineTotal: { type: Number },       // (price + unitAddonsTotal) * quantity
  bilao: {
    size: { type: String },
    items: [{ name: String, itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' }, quantity: Number, price: Number }]
  },
  fixedBilao: {
    size: { type: String },
    minPeople: { type: Number },
    maxPeople: { type: Number },
    description: { type: String }
  }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // For POS/walk-in orders created by staff, we store the typed customer name
  customerName: { type: String },
  items: [orderItemSchema],
  totalPrice: { type: Number, required: true },
  orderType: { type: String, enum: ['Delivery', 'Pickup', 'Dine-in'], required: true },
  address: { type: String },
  paymentMethod: { type: String, enum: ['cod','gcash'], default: 'cod' },
  // Human-friendly short order code for UI (e.g. MC-4a9061)
  orderId: { type: String, index: true },
  // GCash QA fields (optional but required when paymentMethod === 'gcash')
  gcashRef: { type: String }, // 13-digit reference number
  gcashProofUrl: { type: String }, // Cloudinary URL or legacy /uploads/ path
  note: { type: String },
  status: { type: String, enum: ['Pending', 'Preparing', 'Ready', 'Out for Delivery', 'Delivered', 'Canceled'], default: 'Pending' },
  cancelReason: { type: String },
  canceledAt: { type: Date },
  etaMinutes: { type: Number },
  etaTimestamp: { type: Date },
}, { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } });

orderSchema.virtual('displayStatus').get(function(){
  if (!this.status) return this.status;
  return this.status === 'Preparing' ? 'Processing' : this.status;
});

const Order = mongoose.model('Order', orderSchema);
export default Order;
