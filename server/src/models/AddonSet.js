import mongoose from 'mongoose';

const AddonItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, default: 0 },
  active: { type: Boolean, default: true }
}, { _id: false });

const AddonSetSchema = new mongoose.Schema({
  category: { type: String, required: true, index: true },
  items: { type: [AddonItemSchema], default: [] }
}, { timestamps: true });

AddonSetSchema.statics.getByCategory = async function(cat){
  return this.findOne({ category: cat });
}

const AddonSet = mongoose.model('AddonSet', AddonSetSchema);
export default AddonSet;
