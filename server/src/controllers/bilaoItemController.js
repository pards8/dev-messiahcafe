import BilaoItem from '../models/BilaoItem.js'

const escapeRegex = (s = '') => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const list = async (req,res)=>{
	const items = await BilaoItem.find().sort({ createdAt: -1 })
	res.json(items)
}
export const create = async (req,res)=>{
	try{
		if (req.file) req.body.imageUrl = req.file.path // Cloudinary URL
		const name = (req.body.name || '').trim()
		if (!name) return res.status(400).json({ message: 'Name is required' })
		// Check duplicate (case-insensitive) using anchored regex
		const exists = await BilaoItem.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
		if (exists) return res.status(409).json({ message: 'Item name already exists' })
		req.body.name = name
		const item = await BilaoItem.create(req.body)
		res.status(201).json(item)
	}catch(e){
		if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
			return res.status(409).json({ message: 'Item name already exists' })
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
			const exists = await BilaoItem.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
			if (exists && String(exists._id) !== String(req.params.id)){
				return res.status(409).json({ message: 'Item name already exists' })
			}
			req.body.name = name
		}
		const updated = await BilaoItem.findByIdAndUpdate(req.params.id, req.body, { new:true })
		if (!updated) return res.status(404).json({ message:'Not found' })
		res.json(updated)
	}catch(e){
		if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
			return res.status(409).json({ message: 'Item name already exists' })
		}
		res.status(400).json({ message: e.message })
	}
}
export const remove = async (req,res)=>{
	await BilaoItem.findByIdAndDelete(req.params.id)
	res.json({ ok:true })
}
