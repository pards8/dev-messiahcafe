import MenuItem from '../models/MenuItem.js';
import { emitMenuUpdated } from '../socket.js';

// Helper: normalize UI category variants to DB enum
const CATEGORY_MAP = { Snacks: 'Snack', Snack: 'Snack', Sandwich: 'Sandwiches', Sandwiches: 'Sandwiches' };
const ALLOWED = ['Chaopan','Snack','Platter','Sandwiches','Bilao'];
function normalizeCategory(raw){
  if(!raw) return null;
  const trimmed = String(raw).trim();
  const mapped = CATEGORY_MAP[trimmed] || trimmed;
  return ALLOWED.includes(mapped) ? mapped : null;
}

export const listPublic = async (req, res) => {
  const items = await MenuItem.find({ availability: true }).sort({ createdAt: -1 });
  res.json(items);
};

export const listAll = async (req, res) => {
  const items = await MenuItem.find().sort({ createdAt: -1 });
  res.json(items);
};

export const createItem = async (req, res) => {
  try {
    // Temp debug logging to diagnose failed fetch when adding item
    console.log('[menu:create] fields', req.body, 'file', req.file && { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size, filename: req.file.filename });
    const cat = normalizeCategory(req.body.category);
    if(!cat) return res.status(400).json({ message: 'Invalid or missing category' });
    req.body.category = cat;
    if (req.file) {
      // Cloudinary returns the URL in req.file.path
      req.body.imageUrl = req.file.path;
    }
    if (typeof req.body.name === 'string') req.body.name = req.body.name.trim()
    // Pre-check duplicate (case-insensitive)
    if (req.body.name) {
      const exists = await MenuItem.findOne({ nameLower: req.body.name.toLowerCase() }).lean().select('_id')
      if (exists) return res.status(409).json({ message: 'Item name already exists' })
    }
    const item = await MenuItem.create(req.body);
    emitMenuUpdated();
    res.status(201).json(item);
  } catch (e) {
    console.error('[menu:create] error', e);
    if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
      return res.status(409).json({ message: 'Item name already exists' })
    }
    res.status(400).json({ message: e.message });
  }
};

export const updateItem = async (req, res) => {
  try {
    if(Object.prototype.hasOwnProperty.call(req.body,'category')){
      const cat = normalizeCategory(req.body.category);
      if(!cat) return res.status(400).json({ message: 'Invalid or missing category' });
      req.body.category = cat;
    }
    if (req.file) {
      // Cloudinary returns the URL in req.file.path
      req.body.imageUrl = req.file.path;
    }
    if (typeof req.body.name === 'string'){
      req.body.name = req.body.name.trim()
      const lower = req.body.name.toLowerCase()
      const exists = await MenuItem.findOne({ nameLower: lower }).lean().select('_id')
      if (exists && String(exists._id) !== String(req.params.id)){
        return res.status(409).json({ message: 'Item name already exists' })
      }
    }
    const item = await MenuItem.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if(!item) return res.status(404).json({ message: 'Menu item not found' });
    emitMenuUpdated();
    res.json(item);
  } catch(e){
    if (e && (e.code === 11000 || e.codeName === 'DuplicateKey')){
      return res.status(409).json({ message: 'Item name already exists' })
    }
    res.status(400).json({ message: e.message });
  }
};

export const deleteItem = async (req, res) => {
  await MenuItem.findByIdAndDelete(req.params.id);
  emitMenuUpdated();
  res.json({ ok: true });
};
