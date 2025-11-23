import DeliveryRider from '../models/DeliveryRider.js';

// Get all riders
export const getRiders = async (req, res) => {
  try {
    const riders = await DeliveryRider.find({}).sort({ name: 1 }).lean();
    // Don't send password hashes
    const safe = riders.map(r => ({
      _id: r._id,
      name: r.name,
      username: r.username,
      phoneNumber: r.phoneNumber,
      email: r.email,
      isActive: r.isActive,
      notes: r.notes,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt
    }));
    res.json(safe);
  } catch (e) {
    res.status(500).json({ message: 'Failed to fetch riders', error: e.message });
  }
};

// Get single rider
export const getRider = async (req, res) => {
  try {
    const rider = await DeliveryRider.findById(req.params.id).lean();
    if (!rider) return res.status(404).json({ message: 'Rider not found' });
    res.json({
      _id: rider._id,
      name: rider.name,
      username: rider.username,
      phoneNumber: rider.phoneNumber,
      email: rider.email,
      isActive: rider.isActive,
      notes: rider.notes,
      createdAt: rider.createdAt,
      updatedAt: rider.updatedAt
    });
  } catch (e) {
    res.status(500).json({ message: 'Failed to fetch rider', error: e.message });
  }
};

// Create new rider
export const createRider = async (req, res) => {
  try {
    const { name, username, password, phoneNumber, email, notes } = req.body;
    if (!name || !username || !password) {
      return res.status(400).json({ message: 'Name, username, and password are required' });
    }
    if (username.trim().length < 3) {
      return res.status(400).json({ message: 'Username must be at least 3 characters' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }
    // Check if username already exists
    const existing = await DeliveryRider.findOne({ username: username.trim().toLowerCase() });
    if (existing) {
      return res.status(400).json({ message: 'Username already exists' });
    }
    const rider = new DeliveryRider({
      name: name.trim(),
      username: username.trim().toLowerCase(),
      phoneNumber: phoneNumber?.trim() || '',
      email: email?.trim().toLowerCase() || '',
      notes: notes?.trim() || '',
      isActive: true
    });
    await rider.setPassword(password);
    await rider.save();
    res.status(201).json({
      _id: rider._id,
      name: rider.name,
      username: rider.username,
      phoneNumber: rider.phoneNumber,
      email: rider.email,
      isActive: rider.isActive,
      notes: rider.notes,
      createdAt: rider.createdAt,
      updatedAt: rider.updatedAt
    });
  } catch (e) {
    if (e.code === 11000) {
      return res.status(400).json({ message: 'Username already exists' });
    }
    res.status(500).json({ message: 'Failed to create rider', error: e.message });
  }
};

// Update rider
export const updateRider = async (req, res) => {
  try {
    const { name, username, password, phoneNumber, email, isActive, notes } = req.body;
    const rider = await DeliveryRider.findById(req.params.id);
    if (!rider) return res.status(404).json({ message: 'Rider not found' });
    if (name !== undefined) rider.name = name.trim();
    if (username !== undefined) {
      const newUsername = username.trim().toLowerCase();
      if (newUsername.length < 3) {
        return res.status(400).json({ message: 'Username must be at least 3 characters' });
      }
      // Check if username is taken by another rider
      const existing = await DeliveryRider.findOne({ username: newUsername, _id: { $ne: rider._id } });
      if (existing) {
        return res.status(400).json({ message: 'Username already exists' });
      }
      rider.username = newUsername;
    }
    if (password !== undefined && password.trim() !== '') {
      if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' });
      }
      await rider.setPassword(password);
    }
    if (phoneNumber !== undefined) rider.phoneNumber = phoneNumber?.trim() || '';
    if (email !== undefined) rider.email = email?.trim().toLowerCase() || '';
    if (isActive !== undefined) rider.isActive = isActive;
    if (notes !== undefined) rider.notes = notes?.trim() || '';
    await rider.save();
    res.json({
      _id: rider._id,
      name: rider.name,
      username: rider.username,
      phoneNumber: rider.phoneNumber,
      email: rider.email,
      isActive: rider.isActive,
      notes: rider.notes,
      createdAt: rider.createdAt,
      updatedAt: rider.updatedAt
    });
  } catch (e) {
    if (e.code === 11000) {
      return res.status(400).json({ message: 'Username already exists' });
    }
    res.status(500).json({ message: 'Failed to update rider', error: e.message });
  }
};

// Delete rider
export const deleteRider = async (req, res) => {
  try {
    const rider = await DeliveryRider.findById(req.params.id);
    if (!rider) return res.status(404).json({ message: 'Rider not found' });
    await DeliveryRider.findByIdAndDelete(req.params.id);
    res.json({ message: 'Rider deleted successfully' });
  } catch (e) {
    res.status(500).json({ message: 'Failed to delete rider', error: e.message });
  }
};

