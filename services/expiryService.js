const Item = require('../models/Item');
const { notify, log } = require('./notificationService');
const days = () => parseInt(process.env.EXPIRY_DAYS, 10) || 90;
// Old active reports are moved to "expired" (hidden from browse, kept in the database) so staff or the owner can review them.
exports.runExpiry = async () => {
  const cutoff = new Date(Date.now() - days() * 864e5);
  const items = await Item.find({ status: 'active', $or: [{ renewedAt: { $lt: cutoff } }, { renewedAt: { $exists: false }, createdAt: { $lt: cutoff } }] }).limit(200);
  for (const it of items) {
    it.status = 'expired'; await it.save();
    await notify(it.reporter, 'expiry', `Your report "${it.title}" is over ${days()} days old and was moved to review. Renew it if you still need it.`, '/items/' + it._id, `expire:${it._id}:${(it.renewedAt || it.createdAt).getTime()}`);
    log(undefined, 'item.expired', 'Item', it._id, { item: it._id });
  }
  return items.length;
};
exports.days = days;
