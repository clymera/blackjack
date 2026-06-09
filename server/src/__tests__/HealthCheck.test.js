const http = require('http');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Shoe } = require('../domain/Shoe');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');

function startServer() {
  return new Promise((resolve) => {
    const ruleSet = new GameRuleSet();
    const shoe = new Shoe(ruleSet.numDecks, ruleSet.reshuffleThreshold);
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);

    const httpServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('ok');
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function get(port, path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:${port}${path}`, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

describe('HTTP health check endpoint', () => {
  let httpServer, port;

  beforeAll(async () => {
    ({ httpServer, port } = await startServer());
  });

  afterAll((done) => { httpServer.close(done); });

  test('GET /health returns 200 ok', async () => {
    const res = await get(port, '/health');
    expect(res.status).toBe(200);
    expect(res.body).toBe('ok');
  });

  test('GET / returns 404', async () => {
    const res = await get(port, '/');
    expect(res.status).toBe(404);
  });

  test('GET /other returns 404', async () => {
    const res = await get(port, '/other');
    expect(res.status).toBe(404);
  });
});
