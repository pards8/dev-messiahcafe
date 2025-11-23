import mongoose from 'mongoose';

const bilaoSetSchema = new mongoose.Schema({
		name: { type: String, required: true, trim: true },
		nameLower: { type: String, select: false },
	size: { type: String, required: true }, // e.g., Small, Medium, Large
			items: [{
				itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'BilaoItem', required: true },
		quantity: { type: Number, default: 1, min: 1 }
	}],
	price: { type: Number, required: true, min: 0 },
	imageUrl: { type: String, default: '' },
	availability: { type: Boolean, default: true }
}, { timestamps: true })

bilaoSetSchema.pre('save', function(next){
	if (this.isModified('name')){
		this.name = (this.name || '').trim().replace(/\s+/g, ' ')
		this.nameLower = this.name.toLowerCase()
	}
	next()
})
bilaoSetSchema.pre('findOneAndUpdate', function(next){
	const update = this.getUpdate() || {}
	if (typeof update.name === 'string'){
		const normalized = update.name.trim().replace(/\s+/g, ' ')
		update.name = normalized
		update.nameLower = normalized.toLowerCase()
		this.setUpdate(update)
	}
	next()
})
bilaoSetSchema.index({ nameLower: 1 }, { unique: true })

export default mongoose.models.BilaoSet || mongoose.model('BilaoSet', bilaoSetSchema)
