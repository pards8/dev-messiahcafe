import Order from '../models/Order.js';
import User from '../models/User.js';
import Feedback from '../models/Feedback.js';

function startOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function endOfDay(d) { const x = new Date(d); x.setHours(23,59,59,999); return x; }

function getPeriodMatch(period) {
  const now = new Date();
  let start, end;
  if (period === 'weekly') {
    const day = now.getDay(); // 0=Sun..6=Sat; ISO week start Monday
    const isoMondayOffset = (day === 0 ? -6 : 1 - day);
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + isoMondayOffset);
    start.setHours(0,0,0,0);
    end = new Date(start); end.setDate(start.getDate() + 7);
  } else if (period === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  } else if (period === 'yearly') {
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear() + 1, 0, 1);
  } else if (period === 'daily') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    end = new Date(start); end.setDate(start.getDate() + 1);
  } else {
    return null;
  }
  return { createdAt: { $gte: start, $lt: end } };
}

function getRangeMatch(query) {
  const raw = String(query.range || query.period || 'daily').toLowerCase();
  const range = ['daily','weekly','monthly','yearly','custom','all'].includes(raw) ? raw : 'daily';
  if (range === 'all') {
    return { filter: null, range };
  }
  if (range === 'custom') {
    const { start, end } = query;
    if (!start || !end) return null;
    const s = startOfDay(new Date(start));
    const e = endOfDay(new Date(end));
    return { filter: { createdAt: { $gte: s, $lte: e } }, range };
  }
  return { filter: getPeriodMatch(range), range };
}

export const salesOverTime = async (req, res) => {
  const { filter: match, range: period } = getRangeMatch(req.query) || { filter: null, range: 'daily' };
  let groupId; let sort;
  if (period === 'daily') {
    groupId = { h: { $hour: '$createdAt' } };
    sort = { '_id.h': 1 };
  } else if (period === 'weekly') {
    groupId = { d: { $isoDayOfWeek: '$createdAt' } }; // 1..7
    sort = { '_id.d': 1 };
  } else if (period === 'monthly') { // monthly
    groupId = { w: { $add: [ { $floor: { $divide: [ { $subtract: [ { $dayOfMonth: '$createdAt' }, 1 ] }, 7 ] } }, 1 ] } };
    sort = { '_id.w': 1 };
  } else if (period === 'yearly') {
    groupId = { m: { $month: '$createdAt' } }; // 1..12
    sort = { '_id.m': 1 };
  } else { // custom => group by day
    groupId = { y: { $year: '$createdAt' }, m: { $month: '$createdAt' }, d: { $dayOfMonth: '$createdAt' } };
    sort = { '_id.y': 1, '_id.m': 1, '_id.d': 1 };
  }
  const pipeline = [];
  // Only count realized sales (Delivered orders)
  const statusMatch = { status: 'Delivered' };
  if (match) pipeline.push({ $match: { ...match, ...statusMatch } });
  else pipeline.push({ $match: statusMatch });
  pipeline.push({ $group: { _id: groupId, total: { $sum: '$totalPrice' } } }, { $sort: sort });
  const data = await Order.aggregate(pipeline);
  res.json({ period, data });
};

export const categoryDistribution = async (req, res) => {
  const { filter: match, range: period } = getRangeMatch(req.query) || { filter: null, range: 'daily' };
  const pipeline = [];
  // Consider only completed (Delivered) orders for category counts
  const statusMatch = { status: 'Delivered' };
  if (match) pipeline.push({ $match: { ...match, ...statusMatch } });
  else pipeline.push({ $match: statusMatch });
  pipeline.push(
    { $unwind: '$items' },
    { $lookup: { from: 'menuitems', localField: 'items.productId', foreignField: '_id', as: 'mi' } },
    { $addFields: { category: { $ifNull: [{ $arrayElemAt: ['$mi.category', 0] }, 'Uncategorized'] } } },
    // Count number of items sold per category (units), not revenue
    { $group: { _id: '$category', total: { $sum: '$items.quantity' } } },
    { $sort: { total: -1 } }
  );
  const data = await Order.aggregate(pipeline);
  res.json({ period, data });
};

export const ordersOverTime = async (req, res) => {
  const { filter: match, range: period } = getRangeMatch(req.query) || { filter: null, range: 'daily' };
  let groupId; let sort;
  if (period === 'daily') {
    groupId = { h: { $hour: '$createdAt' } };
    sort = { '_id.h': 1 };
  } else if (period === 'weekly') {
    groupId = { d: { $isoDayOfWeek: '$createdAt' } }; // 1..7
    sort = { '_id.d': 1 };
  } else if (period === 'monthly') {
    groupId = { w: { $add: [ { $floor: { $divide: [ { $subtract: [ { $dayOfMonth: '$createdAt' }, 1 ] }, 7 ] } }, 1 ] } };
    sort = { '_id.w': 1 };
  } else if (period === 'yearly') {
    groupId = { m: { $month: '$createdAt' } }; // 1..12
    sort = { '_id.m': 1 };
  } else { // custom or all => group by day
    groupId = { y: { $year: '$createdAt' }, m: { $month: '$createdAt' }, d: { $dayOfMonth: '$createdAt' } };
    sort = { '_id.y': 1, '_id.m': 1, '_id.d': 1 };
  }
  const pipeline = [];
  if (match) pipeline.push({ $match: match });
  pipeline.push({ $group: { _id: groupId, total: { $sum: 1 } } }, { $sort: sort });
  const data = await Order.aggregate(pipeline);
  res.json({ period, data });
};

export const customersOverTime = async (req, res) => {
  const { filter: match, range: period } = getRangeMatch(req.query) || { filter: null, range: 'yearly' };
  let groupId; let sort;
  if (period === 'daily') {
    groupId = { h: { $hour: '$createdAt' } };
    sort = { '_id.h': 1 };
  } else if (period === 'weekly') {
    groupId = { d: { $isoDayOfWeek: '$createdAt' } };
    sort = { '_id.d': 1 };
  } else if (period === 'monthly') {
    groupId = { w: { $add: [ { $floor: { $divide: [ { $subtract: [ { $dayOfMonth: '$createdAt' }, 1 ] }, 7 ] } }, 1 ] } };
    sort = { '_id.w': 1 };
  } else if (period === 'yearly') {
    groupId = { m: { $month: '$createdAt' } };
    sort = { '_id.m': 1 };
  } else { // custom or all => group by day
    groupId = { y: { $year: '$createdAt' }, m: { $month: '$createdAt' }, d: { $dayOfMonth: '$createdAt' } };
    sort = { '_id.y': 1, '_id.m': 1, '_id.d': 1 };
  }
  const pipeline = [];
  const baseMatch = { role: 'customer' };
  if (match) pipeline.push({ $match: { ...baseMatch, ...match } }); else pipeline.push({ $match: baseMatch });
  pipeline.push({ $group: { _id: groupId, total: { $sum: 1 } } }, { $sort: sort });
  const data = await User.aggregate(pipeline);
  res.json({ period, data });
};

export const bilaoBreakdown = async (req, res) => {
  const data = await Order.aggregate([
    { $unwind: '$items' },
    { $match: { 'items.bilao': { $exists: true } } },
    { $unwind: '$items.bilao.items' },
    { $group: { _id: '$items.bilao.items.name', count: { $sum: '$items.bilao.items.quantity' } } },
    { $sort: { count: -1 } }
  ]);
  res.json(data);
};

export const funnelStatus = async (req, res) => {
  const { filter: match, range: period } = getRangeMatch(req.query) || { filter: null, range: 'daily' };
  const pipeline = [];
  if (match) pipeline.push({ $match: match });
  pipeline.push(
    { $group: { _id: '$status', count: { $sum: 1 } } }
  );
  const rows = await Order.aggregate(pipeline);
  const order = ['Pending','Preparing','Ready','Out for Delivery','Delivered'];
  const data = order.map(stage => ({ stage, count: rows.find(r=> r._id===stage)?.count || 0 }));
  res.json({ period, data });
};

export const kpis = async (req, res) => {
  const range = getRangeMatch(req.query) || { filter: null, range: 'daily' };
  const match = range.filter || {};

  // Current orders = today's active orders only (regardless of selected range)
  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const activeStatuses = ['Pending','Preparing','Ready','Out for Delivery'];

  const [totals, current, totalCustomers] = await Promise.all([
    // For totalSales, only count Delivered orders (realized revenue).
    Order.aggregate([
      ...(Object.keys(match).length ? [{ $match: { ...match, status: 'Delivered' } }] : [{ $match: { status: 'Delivered' } }]),
      { $group: { _id: null, totalSales: { $sum: '$totalPrice' }, totalOrders: { $sum: 1 } } }
    ]),
    Order.countDocuments({ createdAt: { $gte: todayStart, $lte: todayEnd }, status: { $in: activeStatuses } }),
    User.countDocuments({ role: 'customer' })
  ]);

  const agg = totals[0] || { totalSales: 0, totalOrders: 0 };
  res.json({
    range: range.range,
    totalSales: agg.totalSales || 0,
    totalOrders: agg.totalOrders || 0,
    currentOrders: current || 0,
    totalCustomers
  });
};

// Compute average ratings per question (q1..q5) for feedback within a time range
export const feedbackAverages = async (req, res) => {
  const { filter: match } = getRangeMatch(req.query) || { filter: null };
  const pipeline = [];
  if (match) pipeline.push({ $match: match });
  pipeline.push({
    $group: {
      _id: null,
      q1: { $avg: { $ifNull: ['$q1', '$stars'] } },
      q2: { $avg: { $ifNull: ['$q2', '$stars'] } },
      q3: { $avg: { $ifNull: ['$q3', '$stars'] } },
      q4: { $avg: { $ifNull: ['$q4', '$stars'] } },
      q5: { $avg: { $ifNull: ['$q5', '$stars'] } },
      count: { $sum: 1 }
    }
  });
  const rows = await Feedback.aggregate(pipeline);
  const agg = rows[0] || { q1: 0, q2: 0, q3: 0, q4: 0, q5: 0, count: 0 };
  res.json({
    labels: ['Overall','Food Quality','Service/Speed','Ease of Ordering','Value for Money'],
    values: [agg.q1 || 0, agg.q2 || 0, agg.q3 || 0, agg.q4 || 0, agg.q5 || 0],
    count: agg.count || 0
  });
};
