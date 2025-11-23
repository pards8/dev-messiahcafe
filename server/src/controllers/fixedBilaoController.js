import FixedBilao from '../models/FixedBilao.js'

const escapeRegex = (s = '') => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const list = async (req, res) => {
  const items = await FixedBilao.find().sort({ createdAt: -1 })
  res.json(items)
}

export const create = async (req, res) => {
  try {
    if (req.file) req.body.imageUrl = req.file.path // Cloudinary URL
    const name = (req.body.name || '').trim()
    if (!name) return res.status(400).json({ message: 'Name is required' })
    
    // Parse sizes from request body
    const sizes = []
    const sizeOrder = ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE']
    for (const size of sizeOrder) {
      const minPeople = parseInt(req.body[`${size}_minPeople`] || '2')
      const maxPeople = parseInt(req.body[`${size}_maxPeople`] || '4')
      const description = (req.body[`${size}_description`] || '').trim()
      const price = parseFloat(req.body[`${size}_price`] || '0')
      if (price <= 0) return res.status(400).json({ message: `${size} price must be greater than 0` })
      if (minPeople > maxPeople) return res.status(400).json({ message: `${size} min people must be less than or equal to max people` })
      sizes.push({ size, minPeople, maxPeople, description, price })
    }
    req.body.sizes = sizes
    
    // Check duplicate (case-insensitive)
    const exists = await FixedBilao.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
    if (exists) return res.status(409).json({ message: 'Fixed Bilao name already exists' })
    
    req.body.name = name
    const item = await FixedBilao.create(req.body)
    res.status(201).json(item)
  } catch (e) {
    if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')) {
      return res.status(409).json({ message: 'Fixed Bilao name already exists' })
    }
    res.status(400).json({ message: e.message })
  }
}

export const update = async (req, res) => {
  try {
    if (req.file) req.body.imageUrl = req.file.path // Cloudinary URL
    
    if (typeof req.body.name === 'string') {
      const name = req.body.name.trim()
      if (!name) return res.status(400).json({ message: 'Name is required' })
      const exists = await FixedBilao.findOne({ name: { $regex: `^${escapeRegex(name)}$`, $options: 'i' } })
      if (exists && String(exists._id) !== String(req.params.id)) {
        return res.status(409).json({ message: 'Fixed Bilao name already exists' })
      }
      req.body.name = name
    }
    
    // Update sizes if provided
    if (req.body.sizes || req.body.SMALL_minPeople) {
      const sizes = []
      const sizeOrder = ['SMALL', 'MEDIUM', 'LARGE', 'EXTRA LARGE']
      for (const size of sizeOrder) {
        const minPeople = parseInt(req.body[`${size}_minPeople`] || req.body[`${size}_minPeopleCount`] || '2')
        const maxPeople = parseInt(req.body[`${size}_maxPeople`] || req.body[`${size}_maxPeopleCount`] || '4')
        const description = (req.body[`${size}_description`] || '').trim()
        const price = parseFloat(req.body[`${size}_price`] || '0')
        if (price <= 0) return res.status(400).json({ message: `${size} price must be greater than 0` })
        if (minPeople > maxPeople) return res.status(400).json({ message: `${size} min people must be less than or equal to max people` })
        sizes.push({ size, minPeople, maxPeople, description, price })
      }
      req.body.sizes = sizes
    }
    
    const updated = await FixedBilao.findByIdAndUpdate(req.params.id, req.body, { new: true })
    if (!updated) return res.status(404).json({ message: 'Not found' })
    res.json(updated)
  } catch (e) {
    if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')) {
      return res.status(409).json({ message: 'Fixed Bilao name already exists' })
    }
    res.status(400).json({ message: e.message })
  }
}

export const remove = async (req, res) => {
  await FixedBilao.findByIdAndDelete(req.params.id)
  res.json({ ok: true })
}

