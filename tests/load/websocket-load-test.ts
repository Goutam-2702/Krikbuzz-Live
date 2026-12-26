import 'dotenv/config';
import http from 'node:http';
import WebSocket from 'ws';
import { MatchStatus } from '@prisma/client';
import { app } from '../../apps/api/src/app';
import { prisma } from '../../apps/api/src/config/prisma';
import { processDelivery } from '../../apps/api/src/services/matchScoringService';
import { realtimeBus } from '../../apps/api/src/services/realtimeBus';
import { attachWebSocketServer } from '../../apps/api/src/ws/wsServer';

interface CliArgs {
  clients: number;
  balls: number;
  url?: string;
  matchId: string;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  let clients = 50;
  let balls = 10;
  let url: string | undefined;
  let matchId = 'demo';

  for (const a of args) {
    if (a.startsWith('--clients=')) clients = Number(a.split('=')[1]);
    else if (a.startsWith('--balls=')) balls = Number(a.split('=')[1]);
    else if (a.startsWith('--url=')) url = a.split('=')[1];
    else if (a.startsWith('--matchId=')) matchId = a.split('=')[1];
  }

  return { clients, balls, url, matchId };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

interface ClientTracker {
  id: number;
  ws: WebSocket;
  receivedSeqs: number[];
  latenciesMs: number[];
  duplicates: number;
  outOfOrder: number;
}

async function runLoadTest() {
  const { clients: clientCount, balls: ballCount, url: externalUrl, matchId: rawMatchId } =
    parseArgs();

  const isLocalEphemeral = !externalUrl;
  const matchId = isLocalEphemeral ? `load-${Date.now()}` : rawMatchId;
  let server: http.Server | null = null;
  let wsBaseUrl = externalUrl?.replace(/\/+$/, '') ?? '';

  if (isLocalEphemeral) {
    await prisma.match.create({
      data: {
        id: matchId,
        title: `WebSocket Load Test (${clientCount} clients)`,
        team1: 'Mumbai Mavericks',
        team2: 'Bengaluru Strikers',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });
    server = http.createServer(app);
    attachWebSocketServer(server, realtimeBus);
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const port = (server.address() as { port: number }).port;
    wsBaseUrl = `ws://127.0.0.1:${port}/ws?matchId=${matchId}`;
  } else {
    wsBaseUrl = `${wsBaseUrl}/ws?matchId=${encodeURIComponent(matchId)}`;
  }

  const sentTimestamps = new Map<number, number>();
  const trackers: ClientTracker[] = [];
  let connectionFailures = 0;

  try {
    await Promise.all(
      Array.from({ length: clientCount }, (_, id) => {
        return new Promise<void>((resolve) => {
          const tracker: ClientTracker = {
            id,
            ws: new WebSocket(`${wsBaseUrl}&since=0`),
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
            trackers.push(tracker);
            resolve();
          });
          tracker.ws.once('error', () => {
            connectionFailures += 1;
            resolve();
          });
        });
      })
    );

    if (isLocalEphemeral) {
      for (let i = 1; i <= ballCount; i++) {
        sentTimestamps.set(i, Date.now());
        await processDelivery(matchId, { type: i % 2 === 0 ? 'FOUR' : 'SINGLE' });
        await new Promise((r) => setTimeout(r, 60));
      }

      const deadline = Date.now() + 2500;
      while (
        Date.now() < deadline &&
        trackers.some((c) => c.receivedSeqs.length < ballCount)
      ) {
        await new Promise((r) => setTimeout(r, 25));
      }
    } else {
      // Production observation window (10s) against live autonomous simulator
      await new Promise((r) => setTimeout(r, 10000));
    }

    const allLatencies = trackers.flatMap((c) => c.latenciesMs).sort((a, b) => a - b);
    const report = {
      mode: isLocalEphemeral ? 'local-ephemeral' : 'production-remote',
      target: wsBaseUrl,
      requestedClients: clientCount,
      connectedClients: trackers.length,
      connectionSuccessRate: Number(
        ((trackers.length / clientCount) * 100).toFixed(2)
      ),
      connectionFailures,
      eventsPerClientMin: trackers.length
        ? Math.min(...trackers.map((t) => t.receivedSeqs.length))
        : 0,
      eventsPerClientMax: trackers.length
        ? Math.max(...trackers.map((t) => t.receivedSeqs.length))
        : 0,
      p50LatencyMs: percentile(allLatencies, 50),
      p95LatencyMs: percentile(allLatencies, 95),
      p99LatencyMs: percentile(allLatencies, 99),
      maxLatencyMs: allLatencies[allLatencies.length - 1] ?? 0,
      totalDuplicates: trackers.reduce((s, c) => s + c.duplicates, 0),
      totalOutOfOrder: trackers.reduce((s, c) => s + c.outOfOrder, 0),
      missingEventsClients: isLocalEphemeral
        ? trackers.filter((c) => c.receivedSeqs.length < ballCount).length
        : 0,
    };

    console.log('WEBSOCKET_LOAD_TEST_REPORT:', JSON.stringify(report, null, 2));

    if (
      trackers.length !== clientCount ||
      report.totalDuplicates > 0 ||
      report.totalOutOfOrder > 0 ||
      report.missingEventsClients > 0 ||
      (isLocalEphemeral && report.maxLatencyMs >= 1000)
    ) {
      process.exitCode = 1;
    }
  } finally {
    for (const t of trackers) {
      t.ws.close();
    }
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      await realtimeBus.close();
      await prisma.match.deleteMany({ where: { id: matchId } });
      await prisma.$disconnect();
    }
    setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref();
  }
}

void runLoadTest();
