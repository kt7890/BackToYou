const mongoose = require('mongoose');
const Item = require('../models/Item');
const { notify } = require('./notificationService');
// Transparent weights (total 100). Brand is folded into the name comparison.
const W = { category: 25, name: 20, colour: 15, description: 20, location: 10, date: 10 };
const MIN = 50;
const STOP = new Set('the and for with from this that was were has have not one near item'.split(' '));
const tokens = s => new Set(String(s || '').toLowerCase().replace(/gray/g, 'grey').split(/[^a-z0-9]+/).filter(t => t.length > 2 && !STOP.has(t)));
const inter = (a, b) => [...a].filter(x => b.has(x)).length;
const overlap = (a, b) => (a.size && b.size ? inter(a, b) / Math.min(a.size, b.size) : 0);
const jaccard = (a, b) => { const i = inter(a, b), u = a.size + b.size - i; return u ? i / u : 0; };
const LABELS = { category: 'same category', name: 'similar name or brand', colour: 'same colour', description: 'similar description', location: 'same location', date: 'close in time' };

function score(lost, found) {
  const p = {};
  p.category = lost.category === found.category ? 1 : 0;
  p.name = overlap(tokens(lost.title + ' ' + (lost.brand || '')), tokens(found.title + ' ' + (found.brand || '')));
  p.colour = overlap(tokens(lost.color), tokens(found.color)) > 0 ? 1 : 0;
  p.description = jaccard(tokens(lost.description), tokens(found.description));
  p.location = lost.location === found.location ? 1 : 0;
  const days = (new Date(found.dateEvent) - new Date(lost.dateEvent)) / 864e5;
  if (days < -1) return { score: 0, reasons: [], parts: p }; // found before it was lost: cannot be a match
  p.date = Math.max(0, 1 - Math.abs(days) / 14);
  const total = Math.round(Object.keys(W).reduce((s, k) => s + W[k] * p[k], 0));
  return { score: total, reasons: Object.keys(W).filter(k => p[k] >= 0.5).map(k => LABELS[k]), parts: p };
}

async function findMatches(item, limit = 5) {
  const d = new Date(item.dateEvent), lo = new Date(d - 30 * 864e5), hi = new Date(+d + 30 * 864e5);
  const others = await Item.find({ type: item.type === 'lost' ? 'found' : 'lost', status: 'active', dateEvent: { $gte: lo, $lte: hi }, reporter: { $ne: item.reporter } })
    .select('-identifiers').sort('-createdAt').limit(200).lean();
  return others.map(o => ({ item: o, ...(item.type === 'lost' ? score(item, o) : score(o, item)) }))
    .filter(m => m.score >= MIN).sort((a, b) => b.score - a.score).slice(0, limit);
}

async function notifyMatches(item) {
  const ms = await findMatches(item);
  if (!ms.length) return;
  if (item.type === 'found') {
    for (const m of ms) await notify(m.item.reporter, 'match', `Possible match (${m.score}%) for your lost "${m.item.title}": a found item "${item.title}" near ${item.location}.`, '/items/' + item._id, `match:${m.item._id}:${item._id}`);
  } else {
    await notify(item.reporter, 'match', `${ms.length} possible match${ms.length > 1 ? 'es' : ''} for your lost "${item.title}". Best: ${ms[0].score}%.`, '/items/' + item._id, `match:${item._id}:summary`);
  }
}
// Used by the report form to warn about near-duplicate reports before submitting.
async function findSimilar({ type, category, title, exclude }, limit = 3) {
  const q = { type, category, status: 'active', createdAt: { $gte: new Date(Date.now() - 60 * 864e5) } };
  if (exclude && mongoose.isValidObjectId(exclude)) q._id = { $ne: exclude };
  const mine = tokens(title);
  const rows = await Item.find(q).select('title location').sort('-createdAt').limit(100).lean();
  return rows.map(r => ({ r, s: overlap(mine, tokens(r.title)) })).filter(x => x.s >= 0.5)
    .sort((a, b) => b.s - a.s).slice(0, limit).map(x => ({ id: String(x.r._id), title: x.r.title, location: x.r.location }));
}
module.exports = { score, findMatches, findSimilar, notifyMatches, WEIGHTS: W, MIN };
