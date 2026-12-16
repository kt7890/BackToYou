const Item = require('../models/Item');
const Claim = require('../models/Claim');
const { CATEGORIES } = require('../config/campus');
const PUBLIC_FIELDS = '-identifiers -reporter -questions';
exports.home = async (req, res, next) => {
  try {
    const [total, recovered, active, reunions, found, lost, top] = await Promise.all([
      Item.countDocuments(), Item.countDocuments({ status: 'recovered' }), Item.countDocuments({ status: 'active' }), Claim.countDocuments({ status: 'completed' }),
      Item.find({ type: 'found', status: 'active' }).select(PUBLIC_FIELDS).sort('-createdAt').limit(4).lean(),
      Item.find({ type: 'lost', status: 'active' }).select(PUBLIC_FIELDS).sort('-createdAt').limit(4).lean(),
      Item.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 1 }])]);
    res.render('home', { title: 'Find what you lost', stats: { total, recovered, active, reunions },
      impact: { rate: total ? Math.round(recovered / total * 100) : 0, top: top[0] ? top[0]._id : null, total }, found, lost, categories: CATEGORIES });
  } catch (e) { next(e); }
};
exports.about = (req, res) => res.render('about', { title: 'About' });
