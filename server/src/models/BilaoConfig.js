import mongoose from 'mongoose'

const SizeSchema = new mongoose.Schema({
	maxItems: { type: Number, required: true },
	multiplier: { type: Number, default: 1 } // price multiplier applied to sum of item prices
},{ _id:false })

const BilaoConfigSchema = new mongoose.Schema({
	sizes: {
		Small: { type: SizeSchema, default: { maxItems: 3, multiplier: 1 } },
		Medium: { type: SizeSchema, default: { maxItems: 5, multiplier: 1.15 } },
		Large: { type: SizeSchema, default: { maxItems: 8, multiplier: 1.3 } }
	},
	fixedPrices: {
		Large: { type: Number, default: 1500, min: 0 },
		'Extra Large': { type: Number, default: 2000, min: 0 }
	},
	// future: allowedCategories, allowedItems, pricingMultipliers, etc.
}, { timestamps: true })

BilaoConfigSchema.statics.getSingleton = async function(){
	let doc = await this.findOne()
	if (!doc){
		doc = await this.create({})
	}
	return doc
}

const BilaoConfig = mongoose.models.BilaoConfig || mongoose.model('BilaoConfig', BilaoConfigSchema)
export default BilaoConfig

