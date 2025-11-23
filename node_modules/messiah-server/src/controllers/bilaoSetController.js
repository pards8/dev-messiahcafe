import BilaoSet from '../models/BilaoSet.js'
import BilaoConfig from '../models/BilaoConfig.js'
import BilaoItem from '../models/BilaoItem.js'
import { emitMenuUpdated } from '../socket.js'

const escapeRegex = (s = '') => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const normalizeItems = (items = []) => {
	const seen = new Set()
	const result = []
	for (const it of (items || [])){
		if (!it || !it.itemId) continue
		const key = String(it.itemId)
		if (seen.has(key)) continue
		seen.add(key)
		result.push({ itemId: it.itemId, quantity: Math.max(1, Number(it.quantity)||1) })
	}
	return result
}

export const list = async (req,res)=>{
	const sets = await BilaoSet.find().sort({ createdAt: -1 }).populate('items.itemId')
	res.json(sets)
}
export const listPublic = async (req,res)=>{
	const sets = await BilaoSet.find({ availability: true })
		.sort({ createdAt: -1 })
		.populate('items.itemId')
		.lean()
	res.json(sets.map(s => ({
		_id: s._id,
		name: s.name,
		size: s.size,
		price: s.price,
		imageUrl: s.imageUrl,
		items: (s.items || []).map(it => ({
		  itemId: it.itemId?._id || it.itemId,
		  name: it.itemId?.name,
		  quantity: it.quantity
		}))
	})))
}
export const create = async (req,res)=>{
	try{
		if (req.file) req.body.imageUrl = req.file.path // Cloudinary URL
		const name = (req.body.name || '').trim()
		if (!name) return res.status(400).json({ message: 'Name is required' })
		// Duplicate set name check
		const exists = await BilaoSet.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
		if (exists) return res.status(409).json({ message: 'Set name already exists' })
		req.body.name = name
		req.body.items = normalizeItems(req.body.items)
		// enforce capacity based on config
		const cfg = await BilaoConfig.getSingleton()
		const size = req.body.size || 'Small'
		const max = cfg?.sizes?.[size]?.maxItems
		if (typeof max === 'number' && Array.isArray(req.body.items) && req.body.items.length > max){
			return res.status(400).json({ message: `Too many items for ${size}. Max is ${max}.` })
		}
		// SERVER-SIDE PRICE CALCULATION (authoritative)
		const sizeMultFallback = { Small:1, Medium:1.15, Large:1.3 }
		const sizeKey = size in sizeMultFallback ? size : 'Small'
		const rawMult = cfg?.sizes?.[sizeKey]?.multiplier
		const mult = (rawMult==null || (sizeKey!=='Small' && Number(rawMult)===1)) ? sizeMultFallback[sizeKey] : Number(rawMult)
		// Fetch item prices to build subtotal
		const itemDocs = await BilaoItem.find({ _id: { $in: (req.body.items||[]).map(it=> it.itemId) } }, { price:1 }).lean()
		const priceMap = Object.fromEntries(itemDocs.map(d=> [String(d._id), Number(d.price||0)]))
		const subtotal = (req.body.items||[]).reduce((s,it)=> s + (priceMap[String(it.itemId)]||0) * Number(it.quantity||1), 0)
		req.body.price = subtotal * mult
		const set = await BilaoSet.create(req.body)
		emitMenuUpdated()
		res.status(201).json(set)
	}catch(e){
		if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
			return res.status(409).json({ message: 'Set name already exists' })
		}
		res.status(400).json({ message: e.message })
	}
}
export const update = async (req,res)=>{
	try{
		if (req.file) req.body.imageUrl = req.file.path // Cloudinary URL
		if (typeof req.body.name === 'string'){
			const name = req.body.name.trim()
			if (!name) return res.status(400).json({ message: 'Name is required' })
			const exists = await BilaoSet.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
			if (exists && String(exists._id) !== String(req.params.id)){
				return res.status(409).json({ message: 'Set name already exists' })
			}
			req.body.name = name
		}
		if (Array.isArray(req.body.items)) req.body.items = normalizeItems(req.body.items)
		// enforce capacity based on config
		const cfg = await BilaoConfig.getSingleton()
		const size = req.body.size || 'Small'
		const max = cfg?.sizes?.[size]?.maxItems
		if (typeof max === 'number' && Array.isArray(req.body.items) && req.body.items.length > max){
			return res.status(400).json({ message: `Too many items for ${size}. Max is ${max}.` })
		}
		// SERVER-SIDE PRICE RECALCULATION
		const sizeMultFallback = { Small:1, Medium:1.15, Large:1.3 }
		const sizeKey = size in sizeMultFallback ? size : 'Small'
		const rawMult = cfg?.sizes?.[sizeKey]?.multiplier
		const mult = (rawMult==null || (sizeKey!=='Small' && Number(rawMult)===1)) ? sizeMultFallback[sizeKey] : Number(rawMult)
		const itemDocs = await BilaoItem.find({ _id: { $in: (req.body.items||[]).map(it=> it.itemId) } }, { price:1 }).lean()
		const priceMap = Object.fromEntries(itemDocs.map(d=> [String(d._id), Number(d.price||0)]))
		const subtotal = (req.body.items||[]).reduce((s,it)=> s + (priceMap[String(it.itemId)]||0) * Number(it.quantity||1), 0)
		req.body.price = subtotal * mult
		const updated = await BilaoSet.findByIdAndUpdate(req.params.id, req.body, { new:true })
		if (!updated) return res.status(404).json({ message:'Not found' })
		emitMenuUpdated()
		res.json(updated)
	}catch(e){
		if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
			return res.status(409).json({ message: 'Set name already exists' })
		}
		res.status(400).json({ message: e.message })
	}
}
export const remove = async (req,res)=>{
	await BilaoSet.findByIdAndDelete(req.params.id)
	emitMenuUpdated()
	res.json({ ok:true })
}
