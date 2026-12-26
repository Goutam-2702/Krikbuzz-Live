import 'dotenv/config';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchStatus } from '@prisma/client';
import WebSocket from 'ws';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';
import { RealtimeBus, realtimeBus } from '../apps/api/src/services/realtimeBus';
import { attachWebSocketServer } from '../apps/api/src/ws/wsServer';

const runId = Date.now();
const matchId = `ws-test-${runId}`;
const otherMatchId = `ws-other-${runId}`;

function connectClient(url: string): Promise<{
  ws: WebSocket;
  messages: Array<Record<string, unknown>>;
}> {
  return new Promise((resolve, reject) => {
    const messages: Array<Record<string, unknown>> = [];
    const ws = new WebSocket(url);
    ws.on('message', (data) => {
      messages.push(JSON.parse(data.toString()) as Record<string, unknown>);
    });
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('error', reject);
  });
}

async function waitForCount(
  arr: unknown[],
  expected: number,
  timeoutMs = 3000
): Promise<void> {
  const start = Date.now();
  while (arr.length < expected && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe('M3 & G1 WebSocket Server, Replay, and Redis Pub/Sub Tests', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    await prisma.match.createMany({
      data: [
        {
          id: matchId,
          title: 'WS Test Match',
          team1: 'Team A',
          team2: 'Team B',
          status: MatchStatus.LIVE,
          currentCycle: 1,
          currentInnings: 1,
        },
        {
          id: otherMatchId,
          title: 'Other WS Match',
          team1: 'Team C',
          team2: 'Team D',
          status: MatchStatus.LIVE,
          currentCycle: 1,
          currentInnings: 1,
        },
      ],
    });

    server = http.createServer(app);
    attachWebSocketServer(server, realtimeBus);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as { port: number };
    baseUrl = `ws://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({
      where: { id: { in: [matchId, otherMatchId] } },
    });
    await prisma.$disconnect();
  });

  it('streams ball events to subscribed match rooms and isolates other matches', async () => {
    const c1 = await connectClient(`${baseUrl}/ws?matchId=${matchId}&since=0`);
    const cOther = await connectClient(`${baseUrl}/ws?matchId=${otherMatchId}&since=0`);

    await processDelivery(matchId, { type: 'FOUR' });
    await processDelivery(matchId, { type: 'SINGLE' });

    await waitForCount(
      c1.messages.filter((m) => m.type === 'ball'),
      2
    );

    const ballMsgs = c1.messages.filter((m) => m.type === 'ball');
    expect(ballMsgs).toHaveLength(2);
    expect(ballMsgs[0]).toMatchObject({
      type: 'ball',
      seq: 1,
      innings: 1,
      over: 0,
      ball: 1,
      runs: 4,
      totalRuns: 4,
      isLegal: true,
      wicket: false,
      score: { runs: 4, wickets: 0, overs: '0.1' },
    });

    expect(cOther.messages.filter((m) => m.type === 'ball')).toHaveLength(0);

    c1.ws.close();
    cOther.ws.close();
  });

  it('replays missed balls on reconnection with since cursor without duplicates or gaps', async () => {
    // Emit 3 more balls (seq 3, 4, 5) while client is disconnected
    await processDelivery(matchId, { type: 'DOT' });
    await processDelivery(matchId, { type: 'SIX' });
    await processDelivery(matchId, { type: 'DOUBLE' });

    const reconnected = await connectClient(`${baseUrl}/ws?matchId=${matchId}&since=2`);
    await waitForCount(
      reconnected.messages.filter((m) => m.type === 'ball'),
      3
    );

    const seqs = reconnected.messages
      .filter((m) => m.type === 'ball')
      .map((m) => m.seq);

    expect(seqs).toEqual([3, 4, 5]);
    reconnected.ws.close();
  });

  it('distributes events across two separate RealtimeBus instances via Redis Pub/Sub', async () => {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    const busA = new RealtimeBus();
    const busB = new RealtimeBus();

    const okA = await busA.initRedis(redisUrl);
    const okB = await busB.initRedis(redisUrl);

    if (!okA || !okB) {
      await busA.close();
      await busB.close();
      return;
    }

    const receivedOnB: number[] = [];
    const unsub = busB.subscribe(matchId, (ev) => {
      if (ev.type === 'ball') receivedOnB.push(ev.seq);
    });

    // Wait briefly for psubscribe propagation
    await new Promise((r) => setTimeout(r, 150));

    await busA.publish(matchId, {
      type: 'ball',
      seq: 999,
      innings: 1,
      cycle: 1,
      over: 1,
      ball: 1,
      batter: 'Test',
      bowler: 'Test',
      runs: 1,
      extras: 0,
      extrasType: null,
      totalRuns: 1,
      isLegal: true,
      wicket: false,
      wicketType: null,
      dismissedBatter: null,
      createdAt: new Date().toISOString(),
      score: { runs: 1, wickets: 0, overs: '1.1', runRate: 1 },
    });

    await waitForCount(receivedOnB, 1, 2000);
    expect(receivedOnB).toEqual([999]);

    unsub();
    await busA.close();
    await busB.close();
  });
});
