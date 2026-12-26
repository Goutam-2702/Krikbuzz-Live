import 'dotenv/config';
import http from 'node:http';
import WebSocket from 'ws';
import { MatchStatus } from '@prisma/client';
import { app } from '../../apps/api/src/app';
import { prisma } from '../../apps/api/src/config/prisma';
import { processDelivery } from '../../apps/api/src/services/matchScoringService';
import { realtimeBus } from '../../apps/api/src/services/realtimeBus';
import { attachWebSocketServer } from '../../apps/api/src/ws/wsServer';

interface ClientTracker {
  id: number;
  ws: WebSocket;
  receivedSeqs: number[];
  latenciesMs: number[];
  duplicates: number;
  outOfOrder: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runLoadTest() {
  const matchId = `load-test-${Date.now()}`;
  const CLIENT_COUNT = 50;
  const BALL_COUNT = 10;

  await prisma.match.create({
    data: {
      id: matchId,
      title: '50-Client WebSocket Load Test',
      team1: 'Mumbai Mavericks',
      team2: 'Bengaluru Strikers',
      status: MatchStatus.LIVE,
      currentCycle: 1,
      currentInnings: 1,
    },
  });

  const server = http.createServer(app);
  attachWebSocketServer(server, realtimeBus);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as { port: number }).port;
  const baseUrl = `ws://127.0.0.1:${port}/ws?matchId=${matchId}`;

  const sentTimestamps = new Map<number, number>();
  const clients: ClientTracker[] = [];

  try {
    // 1. Connect 50 independent WebSocket clients
    await Promise.all(
      Array.from({ length: CLIENT_COUNT }, (_, id) => {
        return new Promise<void>((resolve, reject) => {
          const tracker: ClientTracker = {
            id,
            ws: new WebSocket(`${baseUrl}&since=0`),
            receivedSeqs: [],
            latenciesMs: [],
            duplicates: 0,
            outOfOrder: 0,
          };

          tracker.ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as { type?: string; seq?: number };
            if (msg.type !== 'ball' || typeof msg.seq !== 'number') return;

            if (tracker.receivedSeqs.includes(msg.seq)) {
              tracker.duplicates += 1;
              return;
            }
            const last = tracker.receivedSeqs[tracker.receivedSeqs.length - 1] ?? 0;
            if (msg.seq < last) {
              tracker.outOfOrder += 1;
            }
            tracker.receivedSeqs.push(msg.seq);

            const sentAt = sentTimestamps.get(msg.seq);
            if (sentAt) {
              tracker.latenciesMs.push(Date.now() - sentAt);
            }
          });

          tracker.ws.once('open', () => {
            clients.push(tracker);
            resolve();
          });
          tracker.ws.once('error', reject);
        });
      })
    );

    // 2. Emit 10 deliveries and measure fan-out latency across all 50 clients
    for (let i = 1; i <= BALL_COUNT; i++) {
      sentTimestamps.set(i, Date.now());
      await processDelivery(matchId, { type: i % 2 === 0 ? 'FOUR' : 'SINGLE' });
      await new Promise((r) => setTimeout(r, 80));
    }

    // Wait up to 1.5s for all 50 clients to receive all 10 deliveries
    const deadline = Date.now() + 1500;
    while (
      Date.now() < deadline &&
      clients.some((c) => c.receivedSeqs.length < BALL_COUNT)
    ) {
      await new Promise((r) => setTimeout(r, 25));
    }

    // 3. Disconnect 10 clients, emit 3 more deliveries, reconnect and verify replay
    const subset = clients.slice(0, 10);
    for (const c of subset) {
      c.ws.close();
    }
    await new Promise((r) => setTimeout(r, 100));

    for (let i = BALL_COUNT + 1; i <= BALL_COUNT + 3; i++) {
      await processDelivery(matchId, { type: 'SINGLE' });
    }

    await Promise.all(
      subset.map(
        (c) =>
          new Promise<void>((resolve, reject) => {
            const lastSeq = c.receivedSeqs[c.receivedSeqs.length - 1] ?? 0;
            const reconnected = new WebSocket(`${baseUrl}&since=${lastSeq}`);
            reconnected.on('message', (raw) => {
              const msg = JSON.parse(raw.toString()) as { type?: string; seq?: number };
              if (msg.type === 'ball' && typeof msg.seq === 'number') {
                if (c.receivedSeqs.includes(msg.seq)) {
                  c.duplicates += 1;
                } else {
                  c.receivedSeqs.push(msg.seq);
                }
              }
            });
            reconnected.once('open', () => {
              c.ws = reconnected;
              resolve();
            });
            reconnected.once('error', reject);
          })
      )
    );

    const replayDeadline = Date.now() + 2000;
    while (
      Date.now() < replayDeadline &&
      subset.some((c) => c.receivedSeqs.length < BALL_COUNT + 3)
    ) {
      await new Promise((r) => setTimeout(r, 25));
    }

    // Aggregate metrics
    const allLatencies = clients.flatMap((c) => c.latenciesMs).sort((a, b) => a - b);
    const p50 = percentile(allLatencies, 50);
    const p95 = percentile(allLatencies, 95);
    const max = allLatencies[allLatencies.length - 1] ?? 0;
    const totalDuplicates = clients.reduce((s, c) => s + c.duplicates, 0);
    const totalOutOfOrder = clients.reduce((s, c) => s + c.outOfOrder, 0);
    const missingLive = clients
      .slice(10)
      .filter((c) => c.receivedSeqs.length !== BALL_COUNT + 3).length;
    const missingReplay = subset.filter(
      (c) => c.receivedSeqs.length !== BALL_COUNT + 3
    ).length;

    const report = {
      connectedClients: clients.length,
      totalEventsEmitted: BALL_COUNT + 3,
      p50LatencyMs: p50,
      p95LatencyMs: p95,
      maxLatencyMs: max,
      underOneSecond: max < 1000,
      totalDuplicates,
      totalOutOfOrder,
      missingLiveClients: missingLive,
      missingReplayClients: missingReplay,
    };

    console.log('50_CLIENT_LOAD_TEST_RESULT:', JSON.stringify(report));

    if (
      clients.length !== CLIENT_COUNT ||
      max >= 1000 ||
      totalDuplicates > 0 ||
      totalOutOfOrder > 0 ||
      missingLive > 0 ||
      missingReplay > 0
    ) {
      process.exitCode = 1;
    }
  } finally {
    for (const c of clients) {
      c.ws.close();
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({ where: { id: matchId } });
    await prisma.$disconnect();
  }
}

void runLoadTest();
