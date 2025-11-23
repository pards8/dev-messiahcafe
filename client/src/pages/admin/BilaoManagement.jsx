import { useEffect, useMemo, useState } from 'react'
import { api, assetUrl } from '../../lib/api'
import { getSocket } from '../../lib/socket'
import AddMenuItemModal from '../../components/AddMenuItemModal.jsx'
import AddBilaoItemModal from '../../components/AddBilaoItemModal.jsx'
import AddFixedBilaoModal from '../../components/AddFixedBilaoModal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'

export default function BilaoManagement(){
	const [tab,setTab] = useState('items') // 'items' | 'fixed'
		const [items,setItems]=useState([])
	const [fixedBilao,setFixedBilao]=useState([])
	const [search,setSearch]=useState('')
	const [loading,setLoading]=useState(false)
		const [showModal,setShowModal]=useState(false)
		const [showFixedModal,setShowFixedModal]=useState(false)
	const [editingItem,setEditingItem]=useState(null)
	const [editingFixed,setEditingFixed]=useState(null)
	const [error,setError]=useState('')
	  const [confirmState, setConfirmState] = useState({ open: false })
	const [fixedPrices, setFixedPrices] = useState({ Large: 1500, 'Extra Large': 2000 })
	const [editingPrices, setEditingPrices] = useState({ Large: 1500, 'Extra Large': 2000 })
	const [savingPrices, setSavingPrices] = useState(false)

		const load = async ()=>{
		setLoading(true); setError('')
			try{
						const [bilaoItems, fixedItems, config] = await Promise.all([
							api('/bilao-items',{auth:true}).catch(()=>[]),
							api('/fixed-bilao',{auth:true}).catch(()=>[]),
							api('/bilao-config/admin',{auth:true}).catch(()=>{})
						])
						setItems(bilaoItems)
				setFixedBilao(fixedItems)
				if (config && config.fixedPrices) {
					setFixedPrices(config.fixedPrices)
					setEditingPrices(config.fixedPrices)
				}
			}
		catch(e){ setError(e.message||'Failed to load') }
		finally{ setLoading(false) }
	}
	useEffect(()=>{ load() },[])

	const bilaoItems = useMemo(()=>{
		let list = items || [] // BilaoItem documents have no category field
		if (search.trim()){
			const q = search.toLowerCase()
			list = list.filter(i=> (i.name||'').toLowerCase().includes(q) || (i.description||'').toLowerCase().includes(q))
		}
		return list
	},[items,search])

		const onEdit = (item)=>{ setEditingItem(item); setShowModal(true) }
		const onDelete = async (item)=>{
		setConfirmState({
			open: true,
			title: 'Delete item',
			message: `This will permanently delete "${item.name}". This action cannot be undone.`,
			highlight: item?.name || '',
			onConfirm: async ()=>{
				setConfirmState(s=> ({...s, open:false}))
				await api(`/bilao-items/${item._id}`, { method:'DELETE', auth:true })
				await load()
				if (window.__APP_TOAST) window.__APP_TOAST({ title:'Deleted', body:`${item.name} was deleted`, type:'warning' })
			},
			onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
		})
	}

	const handlePriceChange = (size, value) => {
		const numValue = Math.max(0, Number(value) || 0)
		setEditingPrices(prev => ({ ...prev, [size]: numValue }))
	}

	const savePrices = async () => {
		setSavingPrices(true)
		try {
			await api('/bilao-config', { method: 'PUT', auth: true, body: { fixedPrices: editingPrices } })
			setFixedPrices(editingPrices)
			if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Prices updated', body: 'Large and Extra Large prices have been saved.', type: 'success' })
		} catch (e) {
			setError(e.message || 'Failed to save prices')
			if (window.__APP_TOAST) window.__APP_TOAST({ title: 'Save failed', body: e.message || 'Failed to save prices', type: 'danger' })
		} finally {
			setSavingPrices(false)
		}
	}

	return (
				<div>
					<h2 style={{fontWeight:800, marginBottom:8}}>Bilao</h2>
					<div className="page-subtext">Manage Boodle Fight and Bilao items.</div>
					<div className="menu-toolbar">
						<div style={{flex:1}}></div>
						<input className="search-input" placeholder={tab==='items' ? 'Search boodle fight items...' : 'Search bilao...'} value={search} onChange={e=>setSearch(e.target.value)} />
								{tab==='items' && (
									<button className="add-btn" onClick={()=>{ setEditingItem(null); setShowModal(true) }}><i className="bi bi-plus-lg"></i> Add Item</button>
								)}
					</div>
							<div className="category-nav">
								<button className={`category-btn ${tab==='items'?'active':''}`} onClick={()=> setTab('items')}>Boodle Fight</button>
								<button className={`category-btn ${tab==='fixed'?'active':''}`} onClick={()=> setTab('fixed')}>Bilao</button>
								<div style={{flex:1}}></div>
								{tab==='fixed' && (
									<button className="add-btn" onClick={()=>{ setEditingFixed(null); setShowFixedModal(true) }}><i className="bi bi-plus-lg"></i> Add Item</button>
								)}
							</div>
			{error && <div className="alert alert-danger" style={{marginBottom:12}}>{error}</div>}
				{loading ? <div>Loading...</div> : (
					tab==='fixed' ? (
						<div className="bilao-grid">
							{fixedBilao.filter(f => !search.trim() || (f.name||'').toLowerCase().includes(search.toLowerCase())).map(item => (
								<div key={item._id} className="bilao-card">
									{item.imageUrl ? (
										<img src={assetUrl(item.imageUrl)} alt={item.name} className="thumb"/>
									) : (
										<div className="thumb" style={{display:'grid',placeItems:'center',background:'#f3f4f6',color:'#9ca3af'}}>
											<i className="bi bi-box-seam" style={{fontSize:'28px'}}></i>
										</div>
									)}
									<div className="body">
										<div className="title">{item.name}</div>
										<div className="desc">Bilao - 4 Sizes</div>
										{item.sizes && Array.isArray(item.sizes) && item.sizes.length > 0 && (
											<div className="desc" style={{fontSize:11, marginTop:4}}>
												{item.sizes.map(s => `${s.size}: ₱${Number(s.price||0).toFixed(0)}`).join(' • ')}
											</div>
										)}
									</div>
									<div className="actions">
										<button className="btn-secondary" onClick={()=>{ setEditingFixed(item); setShowFixedModal(true) }}><i className="bi bi-pencil"></i> Edit</button>
										<div style={{flex:1}}></div>
										<button className="btn-danger" onClick={()=>{
											setConfirmState({
												open: true,
												title: 'Delete bilao',
												message: `This will permanently delete "${item.name}". This action cannot be undone.`,
												highlight: item?.name || '',
												onConfirm: async ()=>{
													setConfirmState(s=> ({...s, open:false}))
													await api(`/fixed-bilao/${item._id}`, { method:'DELETE', auth:true })
													await load()
													if (window.__APP_TOAST) window.__APP_TOAST({ title:'Deleted', body:`${item.name} was deleted`, type:'warning' })
												},
												onCancel: ()=> setConfirmState(s=> ({...s, open:false}))
											})
										}}><i className="bi bi-trash"></i> Delete</button>
									</div>
								</div>
							))}
							{fixedBilao.length===0 && !loading && (
								<div style={{color:'#6b7280'}}>No Bilao items found.</div>
							)}
						</div>
					) : (
						<>
						{/* Price Configuration Section */}
						<div style={{background:'#fff', borderRadius:8, border:'1px solid #e5e7eb', padding:16, marginBottom:16}}>
							<div style={{fontSize:14, fontWeight:600, color:'#1f2937', marginBottom:12}}>Boodle Fight Size Prices</div>
							<div style={{display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:16}}>
								<div>
									<label style={{display:'block', fontSize:12, fontWeight:600, color:'#6b7280', marginBottom:6}}>Large Price (₱)</label>
									<input
										type="number"
										min="0"
										step="0.01"
										value={editingPrices.Large || 0}
										onChange={e => handlePriceChange('Large', e.target.value)}
										style={{
											width:'100%',
											padding:'8px 12px',
											border:'1px solid #d1d5db',
											borderRadius:6,
											fontSize:14
										}}
									/>
								</div>
								<div>
									<label style={{display:'block', fontSize:12, fontWeight:600, color:'#6b7280', marginBottom:6}}>Extra Large Price (₱)</label>
									<input
										type="number"
										min="0"
										step="0.01"
										value={editingPrices['Extra Large'] || 0}
										onChange={e => handlePriceChange('Extra Large', e.target.value)}
										style={{
											width:'100%',
											padding:'8px 12px',
											border:'1px solid #d1d5db',
											borderRadius:6,
											fontSize:14
										}}
									/>
								</div>
							</div>
							<div style={{display:'flex', justifyContent:'flex-end', marginTop:12, gap:8}}>
								<button
									className="btn-secondary"
									onClick={() => setEditingPrices(fixedPrices)}
									disabled={savingPrices}
									style={{padding:'6px 16px', fontSize:13}}
								>
									Cancel
								</button>
								<button
									className="btn-primary"
									onClick={savePrices}
									disabled={savingPrices || (editingPrices.Large === fixedPrices.Large && editingPrices['Extra Large'] === fixedPrices['Extra Large'])}
									style={{padding:'6px 16px', fontSize:13}}
								>
									{savingPrices ? 'Saving...' : 'Save Prices'}
								</button>
							</div>
						</div>

						{/* Items Table */}
						<div style={{background:'#fff', borderRadius:8, border:'1px solid #e5e7eb', overflow:'hidden'}}>
							{bilaoItems.length > 0 ? (
								<table style={{width:'100%', borderCollapse:'collapse'}}>
									<thead>
										<tr style={{background:'#f9fafb', borderBottom:'1px solid #e5e7eb'}}>
											<th style={{padding:'12px 16px', textAlign:'left', fontSize:12, fontWeight:600, color:'#6b7280'}}>Name</th>
											<th style={{padding:'12px 16px', textAlign:'left', fontSize:12, fontWeight:600, color:'#6b7280'}}>Description</th>
											<th style={{padding:'12px 16px', textAlign:'right', fontSize:12, fontWeight:600, color:'#6b7280', width:120}}>Actions</th>
										</tr>
									</thead>
									<tbody>
										{bilaoItems.map((item, idx) => (
											<tr key={item._id} style={{borderBottom: idx < bilaoItems.length - 1 ? '1px solid #e5e7eb' : 'none'}}>
												<td style={{padding:'12px 16px', fontSize:14, fontWeight:600, color:'#1f2937'}}>{item.name}</td>
												<td style={{padding:'12px 16px', fontSize:13, color:'#6b7280'}}>{item.description || <span style={{color:'#9ca3af', fontStyle:'italic'}}>No description</span>}</td>
												<td style={{padding:'12px 16px', textAlign:'right'}}>
													<div style={{display:'flex', gap:8, justifyContent:'flex-end'}}>
														<button className="btn-secondary" onClick={()=> onEdit(item)} style={{padding:'6px 12px', fontSize:12}}><i className="bi bi-pencil"></i> Edit</button>
														<button className="btn-danger" onClick={()=> onDelete(item)} style={{padding:'6px 12px', fontSize:12}}><i className="bi bi-trash"></i> Delete</button>
													</div>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							) : (
								<div style={{padding:40, textAlign:'center', color:'#6b7280'}}>No Bilao items found.</div>
							)}
						</div>
						</>
					)
				)}

									<AddBilaoItemModal
										open={showModal}
										onClose={()=>{ setShowModal(false); setEditingItem(null) }}
										initialData={editingItem}
										onSave={async (formData, meta)=>{
											try {
												if (meta?.mode === 'edit' && meta?.id) {
													await api(`/bilao-items/${meta.id}`, { method:'PUT', auth:true, body: formData })
												} else {
													if (formData instanceof FormData) {
														await api('/bilao-items', { method:'POST', auth:true, body: formData })
													}
												}
												setShowModal(false); setEditingItem(null); await load()
											} catch (e) { throw e }
										}}
									/>
					<AddFixedBilaoModal
						open={showFixedModal}
						onClose={()=>{ setShowFixedModal(false); setEditingFixed(null) }}
						initialData={editingFixed}
						onSave={async (formData, meta)=>{
							try {
								if (meta?.mode === 'edit' && meta?.id) {
									await api(`/fixed-bilao/${meta.id}`, { method:'PUT', auth:true, body: formData })
								} else {
									if (formData instanceof FormData) {
										await api('/fixed-bilao', { method:'POST', auth:true, body: formData })
									}
								}
								setShowFixedModal(false); setEditingFixed(null); await load()
							} catch (e) { throw e }
						}}
					/>
					<ConfirmDialog
				open={!!confirmState.open}
				title={confirmState.title}
				message={confirmState.message}
				confirmText="Delete"
				type="danger"
						size="sm"
						highlight={confirmState.highlight}
				onConfirm={confirmState.onConfirm}
				onCancel={confirmState.onCancel}
			/>
		</div>
	)
}
