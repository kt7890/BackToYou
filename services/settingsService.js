const Setting = require('../models/Setting');
exports.get = async (key, fallback) => { const s = await Setting.findOne({ key }).lean(); return s ? s.value : fallback; };
exports.set = (key, value) => Setting.updateOne({ key }, { value }, { upsert: true });
