const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongo;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test_secret';
  mongo = await MongoMemoryServer.create();
  // Jest blocks the driver's dynamic import('os'), so hand the module over
  await mongoose.connect(mongo.getUri(), { runtimeAdapters: { os: require('os') } });
});

// Each test starts with empty collections
afterEach(async () => {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
