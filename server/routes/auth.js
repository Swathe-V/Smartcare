const router = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const { signToken } = require('../middleware/auth');
const { HttpError, wrap } = require('../utils/http');

const shape = async (u) => {
  const doc = u.role === 'doctor' ? await Doctor.findOne({ userId: u._id }) : null;
  return { id: u._id, name: u.name, email: u.email, role: u.role, doctorId: doc ? doc._id : undefined };
};

router.post('/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) throw new HttpError(400, 'Name, email and password are required');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email address');
  if (String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (await User.findOne({ email: email.toLowerCase() })) throw new HttpError(409, 'An account with this email already exists');
  const user = await User.create({ name: name.trim(), email, password: await bcrypt.hash(password, 10), role: 'patient' }); // public sign-up is patient-only
  res.status(201).json({ token: signToken(user), user: await shape(user) });
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email || '').toLowerCase() });
  if (!user || !(await bcrypt.compare(String(password || ''), user.password))) throw new HttpError(401, 'Incorrect email or password');
  res.json({ token: signToken(user), user: await shape(user) });
}));

module.exports = router;
