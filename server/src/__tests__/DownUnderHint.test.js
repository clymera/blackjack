const http = require('http');
const ws = require('ws');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { DownUnderVariant } = require('../domain/DownUnderVariant');

jest.setTimeout(8000);

function c(rank, suit = 'spades') { return new Card(suit, rank); }

// Deal order per round: p1_card1, dealer_up, p1_card2, dealer_hole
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

function startServer(shoe, variant = null) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const table = new Table({ shoe, ruleSet, variant: variant ?? undefined });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function stopServer(s) { return new Promise(r => s.close(r)); }

function openClient(port) {
  return new Promise((resolve, reject) => {
    const client = new ws(`ws://localhost:${port}`);
    client.once('open', () => resolve(client));
    client.once('error', reject);
  });
}

function action(client, event, payload = {}) {
  client.send(JSON.stringify({ type: 'ACTION', event, payload }));
}

function nextMsg(client) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timed out')), 4000);
    client.once('message', (data) => { clearTimeout(t); resolve(JSON.parse(data)); });
  });
}

function collectMsgs(client, count) {
  const msgs = [];
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout — got ${msgs.length}/${count}`)), 4000);
    function onMsg(data) {
      msgs.push(JSON.parse(data));
      if (msgs.length === count) { clearTimeout(t); resolve(msgs); }
      else client.once('message', onMsg);
    }
    client.once('message', onMsg);
  });
}

// Gets a client to the PLAYING phase: join, buy chips, place bet.
async function reachPlaying(client) {
  action(client, 'JOIN', { name: 'Alice', variant: 'down-under' });
  await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
  action(client, 'BUY_CHIPS', { amount: 500 });
  await nextMsg(client); // GAME_STATE(BETTING)
  action(client, 'PLACE_BET', { amount: 50 });
  await nextMsg(client); // GAME_STATE(PLAYING)
}

// ── Hole card note content tests ─────────────────────────────────────────────

describe('Down Under hint — hole card context in reasoning', () => {
  // Shoe: player A+7 (soft 18), dealer 6 up + 8 hole (red = medium tier, 6-9)
  // Dealer total range: 6+6=12 to 6+9=15
  test('medium hole (6-9): reasoning includes hole card range and dealer total 12-15', async () => {
    const shoe = makeStackedShoe([c('A'), c('6'), c('7'), c('8'), c('K')]);
    const { httpServer, port } = await startServer(shoe, new DownUnderVariant());
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.reasoning).toContain('hole card 6–9');
    expect(msg.payload.reasoning).toContain('dealer total 12–15');
    expect(msg.payload.reasoning).toContain('vs dealer 6');

    client.close();
    await stopServer(httpServer);
  });

  // Shoe: player 5+5 (hard 10), dealer 3 up + 4 hole (blue = small tier, 2-5)
  // Dealer total range: 3+2=5 to 3+5=8
  test('small hole (2-5): reasoning includes hole card range and dealer total', async () => {
    const shoe = makeStackedShoe([c('5'), c('3'), c('5'), c('4'), c('K')]);
    const { httpServer, port } = await startServer(shoe, new DownUnderVariant());
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.reasoning).toContain('hole card 2–5');
    expect(msg.payload.reasoning).toContain('dealer total 5–8');

    client.close();
    await stopServer(httpServer);
  });

  // Shoe: player K+5 (hard 15), dealer J up + Q hole (gold = high tier)
  // After peek with no BJ: hole is 10-K (not A), total = 10+10 = 20
  test('high hole with 10-value up-card: excludes Ace and shows total 20', async () => {
    const shoe = makeStackedShoe([c('K'), c('J'), c('5'), c('Q'), c('7')]);
    const { httpServer, port } = await startServer(shoe, new DownUnderVariant());
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    // Dealer peeked (J up), no BJ (hole is Q not A), hole tier = high
    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.reasoning).toContain('hole card 10–K');
    expect(msg.payload.reasoning).toContain('dealer total 20');

    client.close();
    await stopServer(httpServer);
  });
});

// ── Standard variant is unaffected ──────────────────────────────────────────

describe('Down Under hint — standard variant unaffected', () => {
  // Standard variant: holeCardTier is always null, no Down Under note appended
  test('standard variant hint has no hole card context', async () => {
    // Shoe: player K+5, dealer 6 up + 8 hole (would be "medium" in Down Under)
    const shoe = makeStackedShoe([c('K'), c('6'), c('5'), c('8'), c('7')]);
    const { httpServer, port } = await startServer(shoe); // no DownUnderVariant
    const client = await openClient(port);

    action(client, 'JOIN', { name: 'Bob' });
    await collectMsgs(client, 2);
    action(client, 'BUY_CHIPS', { amount: 500 });
    await nextMsg(client);
    action(client, 'PLACE_BET', { amount: 50 });
    await nextMsg(client);

    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.reasoning).not.toContain('hole card');
    expect(msg.payload.reasoning).not.toContain('dealer total');

    client.close();
    await stopServer(httpServer);
  });
});
