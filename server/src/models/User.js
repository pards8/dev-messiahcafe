import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  facebookId: { type: String, unique: true, sparse: true },
  phoneNumber: { type: String, validate: {
    validator: v => !v || /^\d{11}$/.test(v),
    message: 'Phone number must be exactly 11 digits'
  } },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  photo: { type: String },
  verified: { type: Boolean, default: false },
  isFlagged: { type: Boolean, default: false }, // Mark customers who make fake/bogus orders
  verificationToken: { type: String },
  otpCode: { type: String },
  otpExpires: { type: Date },
  deliveryAddress: {
    houseNumber: String,
    street: String,
    barangay: String,
    city: String,
    province: String,
    country: String,
    coords: {
      lat: Number,
      lng: Number
    },
    updatedAt: Date
  },
  // New: support multiple saved addresses like e-commerce apps
  addresses: [{
    houseNumber: String,
    street: String,
    barangay: String,
    city: String,
    province: String,
    country: String,
    coords: {
      lat: Number,
      lng: Number
    },
    isDefault: { type: Boolean, default: false },
    updatedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

userSchema.methods.setPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 10);
};

userSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

const User = mongoose.model('User', userSchema);
export default User;
