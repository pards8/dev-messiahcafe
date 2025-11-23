import { Server } from 'socket.io';

let io;

export const initSocket = (httpServer) => {
  const envOrigins = [
    process.env.CLIENT_URL,
    ...(process.env.CLIENT_URLS ? process.env.CLIENT_URLS.split(',') : [])
  ].filter(Boolean).map(s => s.trim());
  const defaultDevOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5174',
    'http://127.0.0.1:5174'
  ];
  const allowedOrigins = Array.from(new Set([...defaultDevOrigins, ...envOrigins]));

  // In development allow the requesting origin dynamically to avoid local port mismatches.
  const corsOptions = { methods: ['GET', 'POST'] };
  if (process.env.NODE_ENV === 'production') {
    corsOptions.origin = allowedOrigins;
  } else {
    // Permit any origin in dev so the Vite dev server port doesn't block socket connections.
    corsOptions.origin = true;
  }

  io = new Server(httpServer, { cors: corsOptions });

  io.on('connection', (socket) => {
    socket.on('joinUser', (userId) => {
      if (userId) socket.join(`user:${userId}`);
    });
    socket.on('joinAdmin', () => {
      socket.join('admins');
    });
    // Admin emits a local action; broadcast to all clients (including customers & staff)
    socket.on('adminActionLocal', (payload) => {
      try {
        // payload: { action, resource, meta }
        const data = {
          action: payload?.action || 'Updated',
          resource: payload?.resource || 'Resource',
          meta: payload?.meta || '',
          user: payload?.user || 'Admin'
        }
        io.emit('adminAction', data)
      } catch {}
    });
  });
};

export const emitOrderCreated = (order) => {
  if (!io) return;
  io.to('admins').emit('orderCreated', order);
  // Normalize user id in case customerId is a populated object or a Mongoose ObjectId
  const rawCus = order && order.customerId;
  let uid = '';
  if (rawCus) {
    if (typeof rawCus === 'object') {
      if (rawCus._id || rawCus.id) uid = String(rawCus._id || rawCus.id);
      else if (typeof rawCus.toString === 'function') uid = String(rawCus.toString());
    } else {
      uid = String(rawCus);
    }
  }
  if (uid) io.to(`user:${uid}`).emit('orderCreated', order);
};

export const emitOrderUpdated = (order) => {
  if (!io) return;
  io.to('admins').emit('orderUpdated', order);
  // Normalize user id in case customerId is a populated object or a Mongoose ObjectId
  const rawCus = order && order.customerId;
  let uid = '';
  if (rawCus) {
    if (typeof rawCus === 'object') {
      if (rawCus._id || rawCus.id) uid = String(rawCus._id || rawCus.id);
      else if (typeof rawCus.toString === 'function') uid = String(rawCus.toString());
    } else {
      uid = String(rawCus);
    }
  }
  if (uid) io.to(`user:${uid}`).emit('orderUpdated', order);
};

export const emitMenuUpdated = () => {
  if (!io) return;
  io.emit('menuUpdated');
};

export const emitSettingsUpdated = () => {
  if(!io) return;
  io.emit('settingsUpdated');
};

// Notify a specific customer about delivery status changes (e.g., rider started delivery)
export const emitDeliveryUpdated = (customerId, payload) => {
  if (!io || !customerId) return;
  const uid = String(customerId);
  io.to(`user:${uid}`).emit('deliveryUpdated', payload);
};

// Notify admins when a delivery proof/history entry is created
export const emitDeliveryProof = (payload) => {
  if (!io || !payload) return;
  io.to('admins').emit('deliveryProof', payload);
};

// Notify admins when new feedback is submitted
export const emitFeedbackUpdated = (feedback) => {
  if (!io || !feedback) return;
  io.to('admins').emit('feedbackUpdated', feedback);
};