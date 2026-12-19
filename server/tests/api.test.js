const request = require('supertest');
const app = require('../src/app');

async function register(email = 'a@test.com') {
  const res = await request(app).post('/api/auth/register')
    .send({ name: 'Test', email, password: 'secret123' });
  return res.body.token;
}

const monitor = { name: 'Example', url: 'https://example.com', intervalMinutes: 5 };

describe('auth', () => {
  test('register returns 201 and a token', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Test', email: 'a@test.com', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
  });

  test('duplicate email returns 409', async () => {
    await register();
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Test', email: 'a@test.com', password: 'secret123' });
    expect(res.status).toBe(409);
  });

  test('wrong password returns 401', async () => {
    await register();
    const res = await request(app).post('/api/auth/login')
      .send({ email: 'a@test.com', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });
});

describe('monitors', () => {
  test('no token returns 401', async () => {
    const res = await request(app).get('/api/monitors');
    expect(res.status).toBe(401);
  });

  test('creates and lists a monitor', async () => {
    const token = await register();
    const created = await request(app).post('/api/monitors')
      .set('Authorization', `Bearer ${token}`).send(monitor);
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('PENDING');
    const list = await request(app).get('/api/monitors').set('Authorization', `Bearer ${token}`);
    expect(list.body).toHaveLength(1);
  });

  test('invalid URL returns 400 with the field name', async () => {
    const token = await register();
    const res = await request(app).post('/api/monitors')
      .set('Authorization', `Bearer ${token}`).send({ ...monitor, url: 'not-a-url' });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe('url');
  });

  test("a user cannot read another user's monitor", async () => {
    const alice = await register('alice@test.com');
    const bob = await register('bob@test.com');
    const created = await request(app).post('/api/monitors')
      .set('Authorization', `Bearer ${alice}`).send(monitor);
    const res = await request(app).get(`/api/monitors/${created.body._id}`)
      .set('Authorization', `Bearer ${bob}`);
    expect(res.status).toBe(404);
  });

  test('malformed id returns 400', async () => {
    const token = await register();
    const res = await request(app).get('/api/monitors/123').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
  });

  test('delete returns 204 and the monitor is gone', async () => {
    const token = await register();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app).post('/api/monitors').set(auth).send(monitor);
    const del = await request(app).delete(`/api/monitors/${created.body._id}`).set(auth);
    expect(del.status).toBe(204);
    const after = await request(app).get(`/api/monitors/${created.body._id}`).set(auth);
    expect(after.status).toBe(404);
  });

  test('stats for a new monitor return null uptime', async () => {
    const token = await register();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app).post('/api/monitors').set(auth).send(monitor);
    const res = await request(app).get(`/api/monitors/${created.body._id}/stats`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.uptimePercent).toBeNull();
  });

  test('stats with an unsupported range returns 400', async () => {
    const token = await register();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app).post('/api/monitors').set(auth).send(monitor);
    const res = await request(app).get(`/api/monitors/${created.body._id}/stats?range=1y`).set(auth);
    expect(res.status).toBe(400);
  });
});
