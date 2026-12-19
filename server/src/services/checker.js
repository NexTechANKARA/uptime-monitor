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
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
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
function getStatus(url, signal) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const host = target.hostname.replace(/^\[|\]$/g, '');
    // Node skips the lookup when the URL already holds an IP address
    if (net.isIP(host) && isPrivate(host)) return reject(blockedError());

    const client = target.protocol === 'https:' ? https : http;
    client.get(target, { signal, lookup: safeLookup, headers: { 'User-Agent': 'uptime-monitor' } }, (res) => {
      resolve(res.statusCode);
      res.destroy(); // only the status matters; free the connection
    }).on('error', reject);
  });
}

async function ping(url) {
  const start = Date.now();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const statusCode = await getStatus(url, signal);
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

async function checkMonitor(monitor) {
  const startedAt = Date.now();
  const result = await checkWithRetry(monitor.url);
  const now = new Date();
  await Check.create({ monitor: monitor._id, ...result, checkedAt: now });

  // Open an incident only on the UP/PENDING -> DOWN flip, not on every failed check.
  // Upsert: a URL edit resets status to PENDING while an incident may still be open.
  if (!result.isUp && monitor.status !== 'DOWN') {
    await Incident.updateOne(
      { monitor: monitor._id, resolvedAt: null },
      { $setOnInsert: { startedAt: now, reason: result.error } },
      { upsert: true },
    );
  }
  // Close the open incident when the site is up again (from DOWN, or PENDING after a URL edit)
  if (result.isUp && monitor.status !== 'UP') {
    await Incident.updateMany({ monitor: monitor._id, resolvedAt: null }, { resolvedAt: now });
  }

  // updateOne, not save(): don't overwrite edits the user made during the check.
  // Matching the url too drops a stale result if the URL was changed meanwhile.
  await Monitor.updateOne({ _id: monitor._id, url: monitor.url }, {
    status: result.isUp ? 'UP' : 'DOWN',
    lastCheckedAt: now,
    lastResponseTimeMs: result.responseTimeMs,
    // Count from the start, minus half a cron tick, so the next tick finds it due
    nextCheckAt: new Date(startedAt + monitor.intervalMinutes * 60 * 1000 - 30 * 1000),
  });
}

let running = false;

async function runDueChecks() {
  if (running) return; // previous run still going: skip instead of overlapping
  running = true;
  try {
    const due = await Monitor.find({ isActive: true, nextCheckAt: { $lte: new Date() } });
    for (let i = 0; i < due.length; i += BATCH_SIZE) {
      const batch = due.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(batch.map(checkMonitor));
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
