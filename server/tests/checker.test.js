const http = require('http');
const { ping } = require('../src/services/checker');

let server;
let base;

beforeAll((done) => {
  server = http.createServer((req, res) => {
    if (req.url === '/fail') { res.statusCode = 500; return res.end(); }
    if (req.url === '/hang') return; // never responds
    res.end('ok');
  }).listen(0, () => {
    base = `http://127.0.0.1:${server.address().port}`;
    done();
  });
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

// The test server is local, which the SSRF guard refuses unless told otherwise
const local = (path) => ping(`${base}${path}`, { allowPrivate: true });

test('200 counts as up', async () => {
  const r = await local('/');
  expect(r.isUp).toBe(true);
  expect(r.statusCode).toBe(200);
});

test('500 counts as down', async () => {
  const r = await local('/fail');
  expect(r.isUp).toBe(false);
  expect(r.error).toBe('HTTP 500');
});

test('a hanging server times out', async () => {
  const r = await local('/hang');
  expect(r.isUp).toBe(false);
  expect(r.error).toMatch(/Timed out/);
});

test('private addresses are refused by default', async () => {
  const r = await ping(`${base}/`);
  expect(r.error).toBe('BLOCKED_ADDRESS');
});
