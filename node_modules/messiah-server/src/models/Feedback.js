import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
  stars: { type: Number, min: 1, max: 5, required: true },
  isAnonymous: { type: Boolean, default: false },
  comment: { type: String, default: '' },
  q1: { type: Number, min: 1, max: 5 }, // Overall experience
  q2: { type: Number, min: 1, max: 5 }, // Food quality
  q3: { type: Number, min: 1, max: 5 }, // Delivery speed/service
  q4: { type: Number, min: 1, max: 5 }, // Ease of ordering
  q5: { type: Number, min: 1, max: 5 }, // Value for money
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

// Ensure a customer can only submit one feedback per order
feedbackSchema.index({ orderId: 1, customerId: 1 }, { unique: true });

const Feedback = mongoose.model('Feedback', feedbackSchema);
export default Feedback;
