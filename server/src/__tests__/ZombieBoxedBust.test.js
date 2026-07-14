const http = require('http');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { ZombieVariant } = require('../domain/ZombieVariant');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { openClient, action, collectMsgs } = require('./wsTestHelpers');

jest.setTimeout(8000);

function c(rank, suit = 'spades') { return new Card(suit, rank); }

function makeStackedShoe(cards) {
  const total = cards.length;
  const pile = [...cards].reverse();
  return {
    deal() { return pile.pop(); },
    returnCards() {},
    needsReshuffle() { return false; },
    shuffle() {},
    cardsRemaining() { return pile.length; },
    totalCards() { return total; },
    numDecks() { return 1; },
    reshuffleThreshold() { return 0.75; },
    runningCount() { return 0; },
    trueCount() { return 0; },
  };
}

function startServer(shoe) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const table = new Table({ shoe, ruleSet, variant: new ZombieVariant() });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function stopServer(s) { return new Promise(r => s.close(r)); }

// Mirrors the join/buy-chips/bet choreography from Multiplayer.test.js —
// every action that isn't the *last* one to complete a phase transition
// still broadcasts a GAME_STATE (or PLAYER_JOINED/TABLE_STATUS) to every
// connected client, so both sockets' message queues must be drained in
// lockstep or later reads desync onto the wrong message.
async function joinBothClients(client1, client2) {
  const p2StatusDrain = collectMsgs(client2, 1); // TABLE_STATUS (empty→1 player)
  action(client1, 'JOIN', { name: 'Alice', variant: 'zombie' });
  await Promise.all([
    collectMsgs(client1, 2), // JOINED + GAME_STATE(BETTING)
    p2StatusDrain,
  ]);
  const p1W = collectMsgs(client1, 1); // PLAYER_JOINED
  action(client2, 'JOIN', { name: 'Bob' });
  await collectMsgs(client2, 2); // JOINED + GAME_STATE(BETTING)
  await p1W;
}

async function buyChipsBoth(client1, client2) {
  const [c1b1, c2b1] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client1, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([c1b1, c2b1]);

  const [c1b2, c2b2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client2, 'BUY_CHIPS', { amount: 500 });
  await Promise.all([c1b2, c2b2]);
}

async function startRoundBoth(client1, client2) {
  const [c1b1, c2b1] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client1, 'PLACE_BET', { amount: 50 });
  await Promise.all([c1b1, c2b1]);

  const [c1b2, c2b2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
  action(client2, 'PLACE_BET', { amount: 50 });
  await Promise.all([c1b2, c2b2]);
}

describe('Zombie — live boxed flag mid-round (multiplayer)', () => {
  test('Alice sees boxed=true immediately after busting, while Bob still has to act', async () => {
    // Alice: 10+6=16, Bob: 10+7=17. Dealer up 8, hole 5 (13).
    // Alice hits and busts (26). Bob hasn't acted yet — round stays PLAYING.
    const shoe = makeStackedShoe([
      c('10'), c('10'), c('8'), c('6'), c('7'), c('5'), // initial deal
      c('10'), // Alice's hit — busts to 26
    ]);
    const { httpServer, port } = await startServer(shoe);
    const client1 = await openClient(port);
    const client2 = await openClient(port);

    await joinBothClients(client1, client2);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);

    const [c1, c2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'HIT'); // Alice busts
    const [[gs1]] = await Promise.all([c1, c2]);

    expect(gs1.event).toBe('GAME_STATE');
    expect(gs1.payload.phase).toBe('PLAYING'); // still waiting on Bob
    const alice = gs1.payload.players.find(p => p.name === 'Alice');
    expect(alice.hands[0].status).toBe('bust');
    expect(alice.hands[0].boxed).toBe(true);

    client1.close();
    client2.close();
    await stopServer(httpServer);
  });
});

describe('Zombie — ROUND_RESULT boxed flag', () => {
  test('boxed=true and outcome=win when the dealer subsequently busts 23+', async () => {
    const shoe = makeStackedShoe([
      c('10'), c('10'), c('8'), c('6'), c('7'), c('5'),
      c('10'), // Alice's hit — busts to 26
      c('10'), // dealer draw: 13 + 10 = 23, bust
    ]);
    const { httpServer, port } = await startServer(shoe);
    const client1 = await openClient(port);
    const client2 = await openClient(port);

    await joinBothClients(client1, client2);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);

    const [h1, h2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'HIT');
    await Promise.all([h1, h2]);

    const [s1, s2] = [collectMsgs(client1, 2), collectMsgs(client2, 2)]; // GAME_STATE(ROUND_RESULT) + ROUND_RESULT
    action(client2, 'STAND');
    const [[, rr1]] = await Promise.all([s1, s2]);

    expect(rr1.event).toBe('ROUND_RESULT');
    const alice = rr1.payload.outcomes.find(o => o.name === 'Alice');
    const bob = rr1.payload.outcomes.find(o => o.name === 'Bob');

    expect(rr1.payload.dealerScore).toBe(23);
    expect(alice.outcome).toBe('win');
    expect(alice.handResults[0].boxed).toBe(true);
    expect(bob.outcome).toBe('win'); // 17 vs non-22 dealer bust — ordinary win
    expect(bob.handResults[0].boxed).toBe(false);

    client1.close();
    client2.close();
    await stopServer(httpServer);
  });

  test('boxed bust loses, standing hand pushes, when dealer busts with exactly 22', async () => {
    const shoe = makeStackedShoe([
      c('10'), c('10'), c('8'), c('6'), c('7'), c('5'),
      c('10'), // Alice's hit — busts to 26
      c('9'),  // dealer draw: 13 + 9 = 22, bust
    ]);
    const { httpServer, port } = await startServer(shoe);
    const client1 = await openClient(port);
    const client2 = await openClient(port);

    await joinBothClients(client1, client2);
    await buyChipsBoth(client1, client2);
    await startRoundBoth(client1, client2);

    const [h1, h2] = [collectMsgs(client1, 1), collectMsgs(client2, 1)];
    action(client1, 'HIT');
    await Promise.all([h1, h2]);

    const [s1, s2] = [collectMsgs(client1, 2), collectMsgs(client2, 2)];
    action(client2, 'STAND');
    const [[, rr1]] = await Promise.all([s1, s2]);

    const alice = rr1.payload.outcomes.find(o => o.name === 'Alice');
    const bob = rr1.payload.outcomes.find(o => o.name === 'Bob');

    expect(rr1.payload.dealerScore).toBe(22);
    expect(alice.outcome).toBe('lose'); // boxed bust loses at exactly 22
    expect(alice.handResults[0].boxed).toBe(true);
    expect(bob.outcome).toBe('push'); // push-22 for the standing hand

    client1.close();
    client2.close();
    await stopServer(httpServer);
  });
});

describe('Zombie — solo round, dealer up-card not 7-A', () => {
  test('boxed=false when the dealer up-card is not 7-A', async () => {
    // Solo player busts vs dealer up 4 — never boxed, no zombie chance.
    const shoe = makeStackedShoe([c('10'), c('4'), c('6'), c('9'), c('10')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Alice', variant: 'zombie' });
    await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
    action(client, 'BUY_CHIPS', { amount: 500 });
    await collectMsgs(client, 1);
    action(client, 'PLACE_BET', { amount: 50 });
    await collectMsgs(client, 1); // GAME_STATE(PLAYING)

    const rrMsgs = collectMsgs(client, 2); // GAME_STATE(ROUND_RESULT) + ROUND_RESULT
    action(client, 'HIT'); // busts to 26
    const [, rr] = await rrMsgs;

    const alice = rr.payload.outcomes[0];
    expect(alice.outcome).toBe('lose');
    expect(alice.handResults[0].boxed).toBe(false);

    client.close();
    await stopServer(httpServer);
  });
});
