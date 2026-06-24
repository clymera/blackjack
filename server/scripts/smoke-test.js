#!/usr/bin/env node
'use strict';

const https = require('https');
const http  = require('http');
const ws    = require('ws');

// ── URL resolution ────────────────────────────────────────────────────────────

const arg = process.argv.find(a => a.startsWith('--env=') || a === '--env');
const env = arg
  ? (arg === '--env' ? process.argv[process.argv.indexOf('--env') + 1] : arg.split('=')[1])
  : null;

let wsUrl, httpUrl;

if (env === 'staging') {
  wsUrl = process.env.STAGING_WS_URL;
} else if (env === 'prod') {
  wsUrl = process.env.PROD_WS_URL;
} else {
  // Allow direct override for custom environments.
  wsUrl = process.env.SMOKE_WS_URL;
}

if (!wsUrl) {
  console.error('Error: could not determine WebSocket URL.');
  console.error('Pass --env staging|prod, or set SMOKE_WS_URL.');
  process.exit(1);
}

// Derive the HTTP URL from the WebSocket URL (wss → https, ws → http).
httpUrl = wsUrl.replace(/^wss:\/\//, 'https://').replace(/^ws:\/\//, 'http://');

// ── Test harness ──────────────────────────────────────────────────────────────

const results = [];

function pass(name) {
  console.log(`  ✓ ${name}`);
  results.push({ name, ok: true });
}

function fail(name, detail) {
  console.error(`  ✗ ${name}: ${detail}`);
  results.push({ name, ok: false, detail });
}

function httpGet(url) {
  const get = url.startsWith('https') ? https.get : http.get;
  return new Promise((resolve, reject) => {
    get(url, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

// ── TEST 1: Health check ──────────────────────────────────────────────────────

async function test1() {
  try {
    const res = await httpGet(`${httpUrl}/health`);
    const body = JSON.parse(res.body);
    if (res.status === 200 && body.status === 'ok') {
      pass('Health check');
    } else {
      fail('Health check', `expected 200/ok, got ${res.status}/${body.status}`);
    }
  } catch (err) {
    fail('Health check', err.message);
  }
}

// ── TESTS 2-4: WebSocket connection, JOIN, GAME_STATE ────────────────────────

function test2to4() {
  return new Promise((resolve) => {
    let socket;
    let resolved = false;

    function done() {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    }

    // TEST 2: connection must open within 10 seconds.
    const connectTimeout = setTimeout(() => {
      fail('WebSocket connection', 'did not open within 10s');
      if (socket) socket.terminate();
      done();
    }, 10000);

    socket = new ws(wsUrl);

    socket.on('error', (err) => {
      clearTimeout(connectTimeout);
      fail('WebSocket connection', err.message);
      done();
    });

    socket.on('open', () => {
      clearTimeout(connectTimeout);
      pass('WebSocket connection');

      // TEST 3 + 4: expect JOINED (with name/seat/shoeInfo) and GAME_STATE
      // (with dealer + players) both within 5 seconds of sending JOIN.
      let joinedOk = false;
      let gameStateOk = false;

      const msgTimeout = setTimeout(() => {
        if (!joinedOk) fail('JOIN round trip', 'JOINED event not received within 5s');
        if (!gameStateOk) fail('GAME_STATE received', 'GAME_STATE event not received within 5s');
        socket.terminate();
        done();
      }, 5000);

      socket.send(JSON.stringify({
        type: 'ACTION',
        event: 'JOIN',
        payload: { name: 'SmokeTest' },
      }));

      socket.on('message', (data) => {
        let msg;
        try { msg = JSON.parse(data); } catch { return; }

        if (msg.event === 'JOINED') {
          const p = msg.payload || {};
          if (p.name && p.seat !== undefined && p.shoeInfo) {
            pass('JOIN round trip');
          } else {
            fail('JOIN round trip', `missing fields — got: ${JSON.stringify(p)}`);
          }
          joinedOk = true;
        }

        if (msg.event === 'GAME_STATE') {
          const p = msg.payload || {};
          if (p.dealer !== undefined && Array.isArray(p.players)) {
            pass('GAME_STATE received');
          } else {
            fail('GAME_STATE received', `missing dealer/players — got: ${JSON.stringify(p)}`);
          }
          gameStateOk = true;
        }

        if (joinedOk && gameStateOk) {
          clearTimeout(msgTimeout);
          socket.close();
          // TEST 5 runs after close.
        }
      });

      socket.on('close', () => {
        clearTimeout(msgTimeout);
        done();
      });
    });
  });
}

// ── TEST 5: Clean disconnect ──────────────────────────────────────────────────

async function test5() {
  try {
    const res = await httpGet(`${httpUrl}/health`);
    const body = JSON.parse(res.body);
    if (res.status === 200 && body.status === 'ok') {
      pass('Clean disconnect (server still healthy after disconnect)');
    } else {
      fail('Clean disconnect', `server unhealthy after disconnect: ${res.status}/${body.status}`);
    }
  } catch (err) {
    fail('Clean disconnect', err.message);
  }
}

// ── Runner ────────────────────────────────────────────────────────────────────

async function run() {
  console.log(`\nSmoke tests → ${httpUrl}\n`);

  await test1();
  await test2to4();
  await test5();

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed\n`);

  if (failed.length > 0) {
    console.error('Failed tests:');
    failed.forEach(r => console.error(`  • ${r.name}: ${r.detail}`));
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('\nUnexpected error:', err.message);
  process.exit(1);
});
