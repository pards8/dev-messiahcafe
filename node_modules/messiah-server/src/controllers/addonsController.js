import AddonSet from '../models/AddonSet.js';

// Normalize category similar to menuController, but more forgiving (strip punctuation, case-insensitive)
const CATEGORY_MAP = {
  snacks: 'Snack',
  snack: 'Snack',
  sandwich: 'Sandwiches',
  sandwiches: 'Sandwiches',
  chaopan: 'Chaopan',
  platter: 'Platter',
  bilao: 'Bilao'
};
const ALLOWED = ['Chaopan','Snack','Platter','Sandwiches','Bilao'];
function normalizeCategory(raw){
  if(!raw) return null;
  let s = String(raw).trim();
  // Remove leading/trailing punctuation like commas, slashes, dots, dashes and extra spaces
  s = s.replace(/^[\s,\/.-]+/, '').replace(/[\s,\/.-]+$/, '');
  const key = s.toLowerCase();
  const mapped = CATEGORY_MAP[key] || (s.charAt(0).toUpperCase() + s.slice(1));
  return ALLOWED.includes(mapped) ? mapped : null;
}

export const getPublicByCategory = async (req,res)=>{
  const cat = normalizeCategory(req.params.category);
  if(!cat) return res.status(400).json({ message:'Invalid category' });
  const set = await findSetWithFallback(cat);
  res.json({ category: cat, items: (set?.items||[]).filter(i=> i.active) });
}

export const getAll = async (req,res)=>{
  const sets = await AddonSet.find().sort({ updatedAt: -1 });
  res.json(sets);
}

async function findSetWithFallback(cat){
  // Try exact normalized category first
  let set = await AddonSet.findOne({ category: cat });
  if (set) return set;
  // Fallback: match case-insensitively and allow stray punctuation/spaces
  const pattern = new RegExp(`^\\s*${cat.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\$&')}[\\s,\\/.-]*$`, 'i')
  set = await AddonSet.findOne({ category: { $regex: pattern } });
  if (set && set.category !== cat) {
    // Migrate to normalized key
    set.category = cat;
    await set.save();
  }
  return set;
}

export const getAdminByCategory = async (req,res)=>{
  const cat = normalizeCategory(req.params.category);
  if(!cat) return res.status(400).json({ message:'Invalid category' });
  const set = await findSetWithFallback(cat);
  res.json({ category: cat, items: set?.items || [] });
}

export const upsertByCategory = async (req,res)=>{
  const cat = normalizeCategory(req.params.category || req.body.category);
  if(!cat) return res.status(400).json({ message:'Invalid category' });
  const items = Array.isArray(req.body.items) ? req.body.items.map(i=>({
    name: String(i.name||'').trim(),
    price: Number(i.price||0),
    active: i.active!==false
  })).filter(i=> i.name) : [];
  // Try to find existing (including migrated) then update
  let doc = await findSetWithFallback(cat);
  if (!doc) {
    doc = new AddonSet({ category: cat, items });
    await doc.save();
  } else {
    doc.items = items;
    doc.category = cat; // ensure normalized
    await doc.save();
  }
  res.json(doc);
}

export const deleteByCategory = async (req,res)=>{
  const cat = normalizeCategory(req.params.category);
  if(!cat) return res.status(400).json({ message:'Invalid category' });
  const set = await findSetWithFallback(cat);
  if (set) {
    await AddonSet.deleteOne({ _id: set._id });
  }
  res.json({ ok:true });
}

// ===== Universal (Global) Add-ons =====
function normalizeName(name){ return String(name||'').trim().toLowerCase() }

export const getPublicGlobal = async (req,res)=>{
  // Prefer a dedicated Global set; if absent, merge all sets
  const global = await AddonSet.findOne({ category: 'Global' });
  if (global) {
    const items = (global.items||[]).filter(i=> i.active)
    return res.json({ category: 'Global', items })
  }
  const sets = await AddonSet.find()
  const seen = new Set()
  const merged = []
  for (const s of sets){
    for (const it of (s.items||[])){
      if (it && it.active){
        const key = normalizeName(it.name)
        if (!seen.has(key)){
          seen.add(key)
          merged.push({ name: String(it.name||'').trim(), price: Number(it.price||0), active: true })
        }
      }
    }
  }
  res.json({ category: 'Global', items: merged })
}

export const getAdminGlobal = async (req,res)=>{
  const global = await AddonSet.findOne({ category: 'Global' })
  res.json({ category: 'Global', items: global?.items || [] })
}

export const upsertGlobal = async (req,res)=>{
  const items = Array.isArray(req.body.items) ? req.body.items.map(i=>({
    name: String(i.name||'').trim(),
    price: Number(i.price||0),
    active: i.active!==false
  })).filter(i=> i.name) : []
  let doc = await AddonSet.findOne({ category: 'Global' })
  if (!doc){
    doc = new AddonSet({ category: 'Global', items })
  } else {
    doc.items = items
  }
  await doc.save()
  res.json({ category: 'Global', items: doc.items })
}
