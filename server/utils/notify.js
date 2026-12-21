const Notification = require('../models/Notification');
const User = require('../models/User');

const notify = (userId, title, message) => Notification.create({ userId, title, message }).catch((e) => console.error('notify failed', e.message));
const notifyAdmins = async (title, message) => {
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(admins.map((a) => notify(a._id, title, message)));
};
module.exports = { notify, notifyAdmins };
