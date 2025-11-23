import mongoose from 'mongoose';

const bilaoItemSchema = new mongoose.Schema({
	name: { type: String, required: true, trim: true },
	nameLower: { type: String, select: false },
	description: { type: String, default: '' },
	price: { type: Number, required: true, min: 0 },
	imageUrl: { type: String, default: '' },
	availability: { type: Boolean, default: true }
}, { timestamps: true })

// Compute lowercase for case-insensitive unique index
bilaoItemSchema.pre('save', function(next){
	if (this.isModified('name')){
		this.name = (this.name || '').trim().replace(/\s+/g, ' ')
		this.nameLower = this.name.toLowerCase()
	}
	next()
})
bilaoItemSchema.pre('findOneAndUpdate', function(next){
	const update = this.getUpdate() || {}
	if (typeof update.name === 'string'){
		const normalized = update.name.trim().replace(/\s+/g, ' ')
		update.name = normalized
		update.nameLower = normalized.toLowerCase()
		this.setUpdate(update)
	}
	next()
})

// Enforce unique lowercase index
bilaoItemSchema.index({ nameLower: 1 }, { unique: true })

export default mongoose.models.BilaoItem || mongoose.model('BilaoItem', bilaoItemSchema)
