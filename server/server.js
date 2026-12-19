require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');
// const startScheduler = require('./src/jobs/scheduler'); // added in Step 5

const PORT = process.env.PORT || 5000;

connectDB(process.env.MONGO_URI)
  .then(() => {
    app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
    // startScheduler(); // added in Step 5
  })
  .catch((err) => {
    console.error('Startup failed:', err.message);
    process.exit(1);
  });
