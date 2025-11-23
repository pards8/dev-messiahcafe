import mongoose from 'mongoose';

const sizeSchema = new mongoose.Schema({
  size: { type: String, required: true, enum: ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE'] },
  minPeople: { type: Number, required: true, min: 1 },
  maxPeople: { type: Number, required: true, min: 1 },
  description: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 }
}, { _id: false });

const fixedBilaoSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  nameLower: { type: String, select: false },
  sizes: {
    type: [sizeSchema],
    required: true,
    validate: {
      validator: function(v) {
        return v && v.length === 4 && 
          ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE'].every(size => 
            v.some(s => s.size === size)
          );
      },
      message: 'Must have exactly 4 sizes: SMALL, MEDIUM, LARGE, EXTRA LARGE'
    }
  },
  imageUrl: { type: String, default: '' },
  availability: { type: Boolean, default: true }
}, { timestamps: true });

// Compute lowercase for case-insensitive unique index
fixedBilaoSchema.pre('save', function(next) {
  if (this.isModified('name')) {
    this.name = (this.name || '').trim().replace(/\s+/g, ' ');
    this.nameLower = this.name.toLowerCase();
  }
  next();
});

fixedBilaoSchema.pre('findOneAndUpdate', function(next) {
  const update = this.getUpdate() || {};
  if (typeof update.name === 'string') {
    const normalized = update.name.trim().replace(/\s+/g, ' ');
    update.name = normalized;
    update.nameLower = normalized.toLowerCase();
    this.setUpdate(update);
  }
  next();
});

// Enforce unique lowercase index
fixedBilaoSchema.index({ nameLower: 1 }, { unique: true });

export default mongoose.models.FixedBilao || mongoose.model('FixedBilao', fixedBilaoSchema);

