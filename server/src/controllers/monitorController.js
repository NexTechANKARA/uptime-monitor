const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');

// Always filter by user, so nobody can read another user's monitor by guessing an id
async function findOwned(id, userId) {
  const monitor = await Monitor.findOne({ _id: id, user: userId });
  if (!monitor) throw new AppError('Monitor not found', 404);
  return monitor;
}

exports.list = async (req, res) => {
  const monitors = await Monitor.find({ user: req.userId }).sort({ createdAt: -1 });
  res.json(monitors);
};

exports.create = async (req, res) => {
  const { name, url, intervalMinutes } = req.body;
  const monitor = await Monitor.create({ user: req.userId, name, url, intervalMinutes });
  res.status(201).json(monitor);
};

exports.getOne = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  const [checks, incidents] = await Promise.all([
    Check.find({ monitor: monitor._id }).sort({ checkedAt: -1 }).limit(50),
    Incident.find({ monitor: monitor._id }).sort({ startedAt: -1 }).limit(20),
  ]);
  res.json({ monitor, checks, incidents });
};

exports.update = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  // Express 5 leaves req.body undefined when the request has no JSON body
  const { name, url, intervalMinutes, isActive } = req.body || {};
  if (name !== undefined) monitor.name = name;
  if (intervalMinutes !== undefined) monitor.intervalMinutes = intervalMinutes;
  if (isActive !== undefined) monitor.isActive = isActive;
  if (url !== undefined && url !== monitor.url) {
    monitor.url = url;
    monitor.status = 'PENDING'; // old status belonged to the old URL
  }
  monitor.nextCheckAt = new Date(); // check again soon after any change
  await monitor.save();
  res.json(monitor);
};

exports.remove = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  await Promise.all([
    Check.deleteMany({ monitor: monitor._id }),
    Incident.deleteMany({ monitor: monitor._id }),
    monitor.deleteOne(),
  ]);
  res.status(204).end();
};

const RANGES = { '24h': 24 * 60 * 60 * 1000, '7d': 7 * 24 * 60 * 60 * 1000 };

exports.stats = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId); // ownership check first
  const range = req.query.range || '24h';
  const since = new Date(Date.now() - RANGES[range]);

  const [row] = await Check.aggregate([
    // aggregate() does not cast types, so pass a real ObjectId (monitor._id is one)
    { $match: { monitor: monitor._id, checkedAt: { $gte: since } } },
    { $group: {
      _id: null,
      total: { $sum: 1 },
      up: { $sum: { $cond: ['$isUp', 1, 0] } },
      // average only successful checks; $avg skips nulls
      avgResponseMs: { $avg: { $cond: ['$isUp', '$responseTimeMs', null] } },
    } },
  ]);

  res.json({
    range,
    totalChecks: row?.total || 0,
    uptimePercent: row ? Math.round((row.up / row.total) * 10000) / 100 : null,
    avgResponseMs: row?.avgResponseMs ? Math.round(row.avgResponseMs) : null,
  });
};
