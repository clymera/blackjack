const http = require('http');
const ws = require('ws');
const { openClient, action, closeClient, nextMsg, collectMsgs, waitForMsg } = require('./wsTestHelpers');

// A bare echo-ish server (not the app's WebSocketServer) used to prove the
// helpers themselves are race-free, independent of any game logic.
function startRawServer(onConnection) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const wss = new ws.WebSocketServer({ server: httpServer });
    wss.on('connection', onConnection);
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function stopServer(httpServer) {
  return new Promise((resolve) => httpServer.close(resolve));
}

describe('wsTestHelpers', () => {
  test('sequential nextMsg calls each receive one message, even when both are sent in the same tick', async () => {
    const { httpServer, port } = await startRawServer((socket) => {
      // Sent back-to-back with no I/O yield — this is exactly the scenario
      // that dropped the second message under the old once()-per-await
      // pattern (WebSocketServer's GAME_STATE + ROUND_RESULT broadcasts).
      socket.send(JSON.stringify({ event: 'FIRST' }));
      socket.send(JSON.stringify({ event: 'SECOND' }));
    });

    const client = await openClient(port);
    const first = await nextMsg(client);
    const second = await nextMsg(client);

    expect(first.event).toBe('FIRST');
    expect(second.event).toBe('SECOND');

    await closeClient(client);
    await stopServer(httpServer);
  });

  test('collectMsgs(client, 2) receives both messages sent in the same tick', async () => {
    const { httpServer, port } = await startRawServer((socket) => {
      socket.send(JSON.stringify({ event: 'A' }));
      socket.send(JSON.stringify({ event: 'B' }));
    });

    const client = await openClient(port);
    const [a, b] = await collectMsgs(client, 2);

    expect(a.event).toBe('A');
    expect(b.event).toBe('B');

    await closeClient(client);
    await stopServer(httpServer);
  });

  test('a message sent before the client starts awaiting is still delivered', async () => {
    let sendToClient;
    const { httpServer, port } = await startRawServer((socket) => {
      sendToClient = () => socket.send(JSON.stringify({ event: 'EARLY' }));
    });

    const client = await openClient(port);
    sendToClient();
    // No await in between — the message is already queued by the time nextMsg runs.
    const msg = await nextMsg(client);

    expect(msg.event).toBe('EARLY');

    await closeClient(client);
    await stopServer(httpServer);
  });

  test('waitForMsg skips non-matching messages and resolves on the first match', async () => {
    const { httpServer, port } = await startRawServer((socket) => {
      socket.send(JSON.stringify({ event: 'NOISE' }));
      socket.send(JSON.stringify({ event: 'TARGET', payload: { id: 1 } }));
      socket.send(JSON.stringify({ event: 'NOISE' }));
    });

    const client = await openClient(port);
    const msg = await waitForMsg(client, (m) => m.event === 'TARGET');

    expect(msg.event).toBe('TARGET');
    expect(msg.payload.id).toBe(1);

    await closeClient(client);
    await stopServer(httpServer);
  });

  test('nextMsg rejects after its timeout when no message arrives', async () => {
    const { httpServer, port } = await startRawServer(() => {});

    const client = await openClient(port);
    await expect(nextMsg(client, 100)).rejects.toThrow('Timed out waiting for message');

    await closeClient(client);
    await stopServer(httpServer);
  });

  test('action() sends a correctly-shaped ACTION message', async () => {
    let received;
    const { httpServer, port } = await startRawServer((socket) => {
      socket.on('message', (data) => { received = JSON.parse(data); });
    });

    const client = await openClient(port);
    action(client, 'PING', { foo: 'bar' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(received).toEqual({ type: 'ACTION', event: 'PING', payload: { foo: 'bar' } });

    await closeClient(client);
    await stopServer(httpServer);
  });
});
