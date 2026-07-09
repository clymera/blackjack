const ws = require('ws');

// Shared WebSocket test client helpers.
//
// Every message received is buffered into a per-client queue by a listener
// attached the instant the socket is constructed (openClient), before the
// caller ever awaits anything. Consumers (nextMsg/collectMsgs/waitForMsg)
// pull from that queue instead of attaching their own once('message', ...)
// listener per call.
//
// This matters because two server broadcasts sent back-to-back with no I/O
// yield between them (e.g. GAME_STATE then ROUND_RESULT) can arrive in the
// same TCP read. A once()-per-await pattern has a gap between one call
// resolving and the next call re-attaching its listener; a message that
// lands in that gap is silently dropped (no listener = no-op), and the next
// await then hangs until its timeout. Queuing removes the gap entirely.

function openClient(port) {
  return new Promise((resolve, reject) => {
    const client = new ws(`ws://localhost:${port}`);
    client._msgQueue = [];
    client._msgWaiters = [];
    client.on('message', (data) => {
      const msg = JSON.parse(data);
      if (client._msgWaiters.length > 0) {
        client._msgWaiters.shift()(msg);
      } else {
        client._msgQueue.push(msg);
      }
    });
    client.once('open', () => resolve(client));
    client.once('error', reject);
  });
}

function action(client, event, payload = {}) {
  client.send(JSON.stringify({ type: 'ACTION', event, payload }));
}

function closeClient(client) {
  return new Promise((resolve) => {
    if (client.readyState === ws.WebSocket.CLOSED) return resolve();
    client.once('close', resolve);
    client.close();
  });
}

function nextMsg(client, timeoutMs = 3000) {
  if (client._msgQueue.length > 0) return Promise.resolve(client._msgQueue.shift());

  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      const idx = client._msgWaiters.indexOf(onMsg);
      if (idx !== -1) client._msgWaiters.splice(idx, 1);
      reject(new Error('Timed out waiting for message'));
    }, timeoutMs);
    function onMsg(msg) { clearTimeout(t); resolve(msg); }
    client._msgWaiters.push(onMsg);
  });
}

async function collectMsgs(client, count, timeoutMs = 8000) {
  const msgs = [];
  for (let i = 0; i < count; i++) {
    msgs.push(await nextMsg(client, timeoutMs));
  }
  return msgs;
}

// Waits for the first message matching `predicate`. Non-matching messages
// (queued or live) are dropped — needed when unrelated broadcasts (e.g. two
// players' inactivity timers firing together) can interleave with the one
// being waited for.
function waitForMsg(client, predicate, timeoutMs = 5000) {
  while (client._msgQueue.length > 0) {
    const msg = client._msgQueue.shift();
    if (predicate(msg)) return Promise.resolve(msg);
  }

  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      const idx = client._msgWaiters.indexOf(onMsg);
      if (idx !== -1) client._msgWaiters.splice(idx, 1);
      reject(new Error('Timed out waiting for matching message'));
    }, timeoutMs);
    function onMsg(msg) {
      if (predicate(msg)) { clearTimeout(t); resolve(msg); }
      else client._msgWaiters.push(onMsg);
    }
    client._msgWaiters.push(onMsg);
  });
}

module.exports = { openClient, action, closeClient, nextMsg, collectMsgs, waitForMsg };
