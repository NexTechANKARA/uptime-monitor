const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');
const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');

const TIMEOUT_MS = 5000;     // a site slower than this counts as down
const RETRY_DELAY_MS = 2000; // wait before the single retry
const BATCH_SIZE = 10;       // max URLs pinged at the same time

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Users choose the URLs, so never connect to our own machine or network (SSRF)
const blocked = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['192.0.0.0', 24],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]
  .forEach(([ip, bits]) => blocked.addSubnet(ip, bits));
const publicV6 = new net.BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6'); // 6to4 can wrap a private IPv4 address

const isPrivate = (ip) => (net.isIPv6(ip)
  ? !publicV6.check(ip, 'ipv6') || blocked.check(ip, 'ipv6')
  : blocked.check(ip));
const blockedError = () => Object.assign(new Error('Address not allowed'), { code: 'BLOCKED_ADDRESS' });

// Checks the addresses the socket will really use, so DNS rebinding can't get past it
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (addresses.some((a) => isPrivate(a.address))) return callback(blockedError());
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

// Redirects are not followed: a 3xx counts as up and can't lead to a private address
function getStatus(url, signal, allowPrivate) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const host = target.hostname.replace(/^\[|\]$/g, '');
    // Node skips the lookup when the URL already holds an IP address
    if (!allowPrivate && net.isIP(host) && isPrivate(host)) return reject(blockedError());

    const client = target.protocol === 'https:' ? https : http;
    const lookup = allowPrivate ? undefined : safeLookup;
    client.get(target, { signal, lookup, headers: { 'User-Agent': 'uptime-monitor' } }, (res) => {
      resolve(res.statusCode);
      res.destroy(); // only the status matters; free the connection
    }).on('error', reject);
  });
}

// allowPrivate is for tests only; the checker never passes it
async function ping(url, { allowPrivate = false } = {}) {
  const start = Date.now();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const statusCode = await getStatus(url, signal, allowPrivate);
    const isUp = statusCode < 400; // 2xx and 3xx = up
    return {
      isUp,
      statusCode,
      responseTimeMs: Date.now() - start,
      error: isUp ? undefined : `HTTP ${statusCode}`,
    };
  } catch (err) {
    const error = signal.aborted
      ? `Timed out after ${TIMEOUT_MS} ms`
      : err.code || err.message; // e.g. ENOTFOUND, ECONNREFUSED
    return { isUp: false, responseTimeMs: Date.now() - start, error };
  }
}

async function checkWithRetry(url) {
  const first = await ping(url);
  if (first.isUp) return first;
  await sleep(RETRY_DELAY_MS);
  return ping(url); // one retry filters out a single network blip
}

async function checkMonitor(monitor, tick) {
  const result = await checkWithRetry(monitor.url);
  const now = new Date();

  // updateOne, not save(): don't overwrite edits the user made during the check.
  // Every edit moves nextCheckAt, so matching it drops a result that is now stale.
  const { matchedCount } = await Monitor.updateOne({ _id: monitor._id, nextCheckAt: monitor.nextCheckAt }, {
    status: result.isUp ? 'UP' : 'DOWN',
    lastCheckedAt: now,
    lastResponseTimeMs: result.responseTimeMs,
    // Count from the tick, minus half of one, so the next due tick finds it
    nextCheckAt: new Date(tick + monitor.intervalMinutes * 60 * 1000 - 30 * 1000),
  });
  if (!matchedCount) return; // edited or deleted while we were checking

  await Check.create({ monitor: monitor._id, ...result, checkedAt: now });

  // Both writes are safe to repeat: one open incident while down, none while up
  if (result.isUp) {
    await Incident.updateMany({ monitor: monitor._id, resolvedAt: null }, { resolvedAt: now });
  } else {
    await Incident.updateOne(
      { monitor: monitor._id, resolvedAt: null },
      { $setOnInsert: { startedAt: now, reason: result.error } },
      { upsert: true },
    );
  }
}

let running = false;

async function runDueChecks() {
  if (running) return; // previous run still going: skip instead of overlapping
  running = true;
  try {
    const tick = Date.now();
    const due = await Monitor.find({ isActive: true, nextCheckAt: { $lte: new Date() } });
    for (let i = 0; i < due.length; i += BATCH_SIZE) {
      const batch = due.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(batch.map((m) => checkMonitor(m, tick)));
      results.forEach((r, j) => {
        if (r.status === 'rejected') console.error(`Check failed for ${batch[j].url}:`, r.reason?.message);
      });
    }
  } catch (err) {
    console.error('Checker run failed:', err.message);
  } finally {
    running = false; // always release, even after an error
  }
}

module.exports = { runDueChecks, ping };
