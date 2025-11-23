import BilaoConfig from '../models/BilaoConfig.js'
import { auth, requireRole } from '../middleware/auth.js'

export const getPublic = async (req,res)=>{
	const cfg = await BilaoConfig.getSingleton()
	// Backfill multipliers if this is an older config without them
	const defaults = { Small:1, Medium:1.15, Large:1.3 }
	let changed = false
	for (const k of Object.keys(defaults)) {
		if (cfg.sizes?.[k] && (cfg.sizes[k].multiplier == null)) {
			cfg.sizes[k].multiplier = defaults[k]
			changed = true
		}
	}
	// Backfill fixed prices if missing
	if (!cfg.fixedPrices || !cfg.fixedPrices.Large) {
		cfg.fixedPrices = cfg.fixedPrices || {}
		cfg.fixedPrices.Large = cfg.fixedPrices.Large || 1500
		cfg.fixedPrices['Extra Large'] = cfg.fixedPrices['Extra Large'] || 2000
		changed = true
	}
	if (changed) {
		try { await cfg.save() } catch (e) { /* non-fatal */ }
	}
	res.json({ sizes: cfg.sizes, fixedPrices: cfg.fixedPrices }) // sizes now include multiplier (backfilled if absent), fixedPrices for Large and Extra Large
}

export const getAdmin = [auth, requireRole('admin'), async (req,res)=>{
	try{
		const cfg = await BilaoConfig.getSingleton()
		// Ensure fixed prices exist
		if (!cfg.fixedPrices) {
			cfg.fixedPrices = { Large: 1500, 'Extra Large': 2000 }
			await cfg.save()
		}
		res.json({ sizes: cfg.sizes, fixedPrices: cfg.fixedPrices })
	}catch(e){ res.status(400).json({ message: e.message }) }
}]

export const updateConfig = [auth, requireRole('admin'), async (req,res)=>{
	try{
		const cfg = await BilaoConfig.getSingleton()
		if (req.body?.sizes) cfg.sizes = req.body.sizes // expecting structure with maxItems + multiplier
		if (req.body?.fixedPrices) {
			if (typeof req.body.fixedPrices.Large === 'number') cfg.fixedPrices.Large = Math.max(0, req.body.fixedPrices.Large)
			if (typeof req.body.fixedPrices['Extra Large'] === 'number') cfg.fixedPrices['Extra Large'] = Math.max(0, req.body.fixedPrices['Extra Large'])
		}
		await cfg.save()
		res.json({ sizes: cfg.sizes, fixedPrices: cfg.fixedPrices })
	}catch(e){ res.status(400).json({ message: e.message }) }
}]

