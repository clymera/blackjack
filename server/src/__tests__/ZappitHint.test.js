const http = require('http');
const { Card } = require('../domain/Card');
const { GameRuleSet } = require('../domain/GameRuleSet');
const { Table } = require('../domain/Table');
const { TableManager } = require('../TableManager');
const { WebSocketServer } = require('../WebSocketServer');
const { openClient, action, nextMsg, waitForMsg, collectMsgs } = require('./wsTestHelpers');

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

function startServer(shoe) {
  return new Promise((resolve) => {
    const httpServer = http.createServer();
    const ruleSet = new GameRuleSet({ numDecks: 1, reshuffleThreshold: 0.75 });
    const table = new Table({ shoe, ruleSet });
    const tableManager = new TableManager(table);
    new WebSocketServer({ httpServer, tableManager });
    httpServer.listen(0, () => resolve({ httpServer, port: httpServer.address().port }));
  });
}

function stopServer(s) { return new Promise(r => s.close(r)); }

// Gets a client into the PLAYING phase (the pending zap decision, if eligible).
async function reachPlaying(client) {
  action(client, 'JOIN', { name: 'Alice', variant: 'zappit' });
  await collectMsgs(client, 2); // JOINED + GAME_STATE(BETTING)
  action(client, 'BUY_CHIPS', { amount: 500 });
  await nextMsg(client); // GAME_STATE(BETTING)
  action(client, 'PLACE_BET', { amount: 50 });
  await nextMsg(client); // GAME_STATE(PLAYING)
}

describe('Zappit hint — live zap decision', () => {
  test('recommends "zap" when the chart prefers it (hard 16 vs 6)', async () => {
    const shoe = makeStackedShoe([c('9'), c('6'), c('7'), c('9')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.action).toBe('zap');
    expect(msg.payload.reasoning).toContain('Zap');

    client.close();
    await stopServer(httpServer);
  });

  test('does not recommend zapping when the chart prefers standing (hard 18 vs 2)', async () => {
    const shoe = makeStackedShoe([c('K'), c('2'), c('8'), c('9')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'HINT_REQUEST');
    const msg = await nextMsg(client);

    expect(msg.event).toBe('HINT_RESPONSE');
    expect(msg.payload.action).toBe('stand');
    // Spells out the decline step — the player can't just "Stand" yet, they
    // have to decline the zap first.
    expect(msg.payload.reasoning).toContain('Decline Zap, then Stand');

    client.close();
    await stopServer(httpServer);
  });
});

describe('Zappit ROUND_RESULT — zapAction review', () => {
  test('correct decline: recommendation matches action, both "decline"', async () => {
    // Player K+8=18 vs dealer 2 (chart prefers stand, not zap). Decline, stand.
    // Dealer: 2 + 9(hole) = 11, hits 6 → 17, stops.
    const shoe = makeStackedShoe([c('K'), c('2'), c('8'), c('9'), c('6')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'DECLINE_ZAP');
    await nextMsg(client); // GAME_STATE(PLAYING)
    action(client, 'STAND');

    const rr = await waitForMsg(client, m => m.event === 'ROUND_RESULT');
    const zapAction = rr.payload.outcomes[0].zapAction;
    expect(zapAction.action).toBe('decline');
    expect(zapAction.recommendation).toBe('decline');
    expect(rr.payload.outcomes[0].zapped).toBe(false);
    expect(rr.payload.outcomes[0].outcome).toBe('win'); // 18 beats dealer 17

    client.close();
    await stopServer(httpServer);
  });

  test('correct zap: recommendation matches action, both "zap"', async () => {
    // Player 9+7=16 vs dealer 6 (chart prefers zap). Zap into K+2=12, stand.
    // Dealer: 6 + 9(hole) = 15, hits 3 → 18, stops.
    const shoe = makeStackedShoe([c('9'), c('6'), c('7'), c('9'), c('K'), c('2'), c('3')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'ZAP');
    await nextMsg(client); // GAME_STATE(PLAYING) with new 12-value hand
    action(client, 'STAND');

    const rr = await waitForMsg(client, m => m.event === 'ROUND_RESULT');
    const zapAction = rr.payload.outcomes[0].zapAction;
    expect(zapAction.action).toBe('zap');
    expect(zapAction.recommendation).toBe('zap');
    expect(rr.payload.outcomes[0].zapped).toBe(true);
    expect(rr.payload.outcomes[0].outcome).toBe('lose'); // 12 loses to dealer 18

    client.close();
    await stopServer(httpServer);
  });

  test('wrong decision: declining a hand the chart says to zap', async () => {
    // Player 9+7=16 vs dealer 6 (chart prefers zap). Decline anyway, stand.
    // Dealer: 6 + 9(hole) = 15, hits 5 → 20, stops.
    const shoe = makeStackedShoe([c('9'), c('6'), c('7'), c('9'), c('5')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client);
    action(client, 'DECLINE_ZAP');
    await nextMsg(client); // GAME_STATE(PLAYING)
    action(client, 'STAND');

    const rr = await waitForMsg(client, m => m.event === 'ROUND_RESULT');
    const zapAction = rr.payload.outcomes[0].zapAction;
    expect(zapAction.action).toBe('decline');
    expect(zapAction.recommendation).toBe('zap');
    expect(rr.payload.outcomes[0].zapped).toBe(false);

    client.close();
    await stopServer(httpServer);
  });

  test('zapAction is null for a hand that was never zap-eligible', async () => {
    // Player 10+9=19 (not eligible). Dealer 6 up, 5 hole = 11, hits 6 → 17, stops.
    const shoe = makeStackedShoe([c('10'), c('6'), c('9'), c('5'), c('6')]);
    const { httpServer, port } = await startServer(shoe);
    const client = await openClient(port);

    await reachPlaying(client); // ineligible hand auto-decided; lands straight in normal PLAYING
    action(client, 'STAND');

    const rr = await waitForMsg(client, m => m.event === 'ROUND_RESULT');
    expect(rr.payload.outcomes[0].zapAction).toBeNull();
    expect(rr.payload.outcomes[0].zapped).toBe(false);

    client.close();
    await stopServer(httpServer);
  });
});
