import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const deliveryRiderSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true },
  phoneNumber: { type: String, trim: true },
  email: { type: String, trim: true, lowercase: true },
  isActive: { type: Boolean, default: true },
  notes: { type: String }
}, { timestamps: true });

deliveryRiderSchema.methods.setPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 10);
};

deliveryRiderSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

// Index for faster lookups (username already has unique index from unique: true)
deliveryRiderSchema.index({ isActive: 1 });

const DeliveryRider = mongoose.model('DeliveryRider', deliveryRiderSchema);
export default DeliveryRider;

