const cron = require('node-cron');
const { runDueChecks } = require('../services/checker');

module.exports = function startScheduler() {
  cron.schedule('* * * * *', runDueChecks); // every minute
  runDueChecks(); // and once at startup, so new monitors don't wait a minute
  console.log('Scheduler started');
};
