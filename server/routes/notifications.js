const router = require('express').Router();
const Notification = require('../models/Notification');
const { auth } = require('../middleware/auth');
const { wrap } = require('../utils/http');

router.get('/', auth, wrap(async (req, res) => {
  const items = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ unread: items.filter((n) => !n.isRead).length, items });
}));
router.put('/read-all', auth, wrap(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true });
  res.json({ ok: true });
}));
router.put('/:id/read', auth, wrap(async (req, res) => {
  await Notification.updateOne({ _id: req.params.id, userId: req.user._id }, { isRead: true });
  res.json({ ok: true });
}));
module.exports = router;
