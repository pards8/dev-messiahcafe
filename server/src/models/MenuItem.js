import mongoose from 'mongoose';

const menuItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  nameLower: { type: String, select: false },
  category: { type: String, enum: ['Chaopan', 'Snack', 'Platter', 'Sandwiches', 'Bilao'], required: true },
  description: { type: String },
  price: { type: Number, required: true, min: 0 },
  availability: { type: Boolean, default: true },
  imageUrl: { type: String },
}, { timestamps: { createdAt: 'createdAt' } });

// Normalize and compute lowercase for unique index
menuItemSchema.pre('save', function(next){
  if (this.isModified('name')){
    this.name = (this.name || '').trim().replace(/\s+/g, ' ')
    this.nameLower = this.name.toLowerCase()
  }
  next()
})
menuItemSchema.pre('findOneAndUpdate', function(next){
  const update = this.getUpdate() || {}
  if (typeof update.name === 'string'){
    const normalized = update.name.trim().replace(/\s+/g, ' ')
    update.name = normalized
    update.nameLower = normalized.toLowerCase()
    this.setUpdate(update)
  }
  next()
})

menuItemSchema.index({ nameLower: 1 }, { unique: true })

const MenuItem = mongoose.models.MenuItem || mongoose.model('MenuItem', menuItemSchema);
export default MenuItem;
