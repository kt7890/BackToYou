const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
exports.notify = async (user, type, message, link, key) => {
  try { await Notification.create({ user, type, message, link, key }); }
  catch (e) { if (e.code !== 11000) console.error('notify failed:', e.message); }
};
exports.log = (actor, action, entityType, entityId, meta) =>
  ActivityLog.create({ actor, action, entityType, entityId, meta }).catch(e => console.error('log failed:', e.message));
