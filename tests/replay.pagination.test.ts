import 'dotenv/config';
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InningsStatus, MatchStatus } from '@prisma/client';
import WebSocket from 'ws';
import { app } from '../apps/api/src/app';
import { prisma } from '../apps/api/src/config/prisma';
import { processDelivery } from '../apps/api/src/services/matchScoringService';
import { realtimeBus } from '../apps/api/src/services/realtimeBus';
import { attachWebSocketServer } from '../apps/api/src/ws/wsServer';

const runId = Date.now();
const matchId = `replay-pag-${runId}`;

function collectBallsOverWs(
  url: string,
  expectedCount: number,
  timeoutMs = 15000
): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const seqs: number[] = [];
    const ws = new WebSocket(url);
    const timer = setTimeout(() => {
      ws.close();
      reject(
        new Error(
          `Timed out waiting for ${expectedCount} balls over WS; received ${seqs.length}`
        )
      );
    }, timeoutMs);

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type?: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        seqs.push(msg.seq);
        if (seqs.length >= expectedCount) {
          clearTimeout(timer);
          ws.close();
          resolve(seqs);
        }
      }
    });

    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('P0 Paginated WebSocket Replay (100 to 5,000+ Missed Balls)', () => {
  let server: http.Server;
  let baseUrl = '';
  let inningsId = '';

  beforeAll(async () => {
    await prisma.match.create({
      data: {
        id: matchId,
        title: 'Paginated Replay Test Match',
        team1: 'Team Alpha',
        team2: 'Team Beta',
        status: MatchStatus.LIVE,
        currentCycle: 1,
        currentInnings: 1,
      },
    });

    const innings = await prisma.innings.create({
      data: {
        matchId,
        cycle: 1,
        inningsNumber: 1,
        battingTeam: 'Team Alpha',
        bowlingTeam: 'Team Beta',
        runs: 5000,
        wickets: 0,
        legalBalls: 5000,
        status: InningsStatus.ACTIVE,
        striker: 'Batter 1',
        nonStriker: 'Batter 2',
        currentBowler: 'Bowler 1',
      },
    });
    inningsId = innings.id;

    // Seed 5,000 persisted balls in chunks so the test runs quickly
    const TOTAL = 5000;
    const CHUNK = 1000;
    for (let offset = 0; offset < TOTAL; offset += CHUNK) {
      const rows = Array.from({ length: CHUNK }, (_, i) => {
        const seq = offset + i + 1;
        return {
          matchId,
          inningsId,
          cycle: 1,
          inningsNumber: 1,
          seq,
          over: Math.floor((seq - 1) / 6),
          ball: ((seq - 1) % 6) + 1,
          batterName: 'Batter 1',
          bowlerName: 'Bowler 1',
          runs: 1,
          extras: 0,
          totalRuns: 1,
          isLegal: true,
          wicket: false,
          scoreRuns: seq,
          scoreWickets: 0,
          scoreLegalBalls: seq,
        };
      });
      await prisma.ball.createMany({ data: rows });
    }

    server = http.createServer(app);
    attachWebSocketServer(server, realtimeBus, { replayBatchSize: 200 });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as { port: number }).port;
    baseUrl = `ws://127.0.0.1:${port}/ws?matchId=${matchId}`;
  }, 30000);

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({ where: { id: matchId } });
    await prisma.$disconnect();
  });

  it.each([
    { missed: 100, since: 4900 },
    { missed: 500, since: 4500 },
    { missed: 501, since: 4499 },
    { missed: 1000, since: 4000 },
    { missed: 1500, since: 3500 },
    { missed: 5000, since: 0 },
  ])(
    'replays exactly $missed missed deliveries in ascending order with zero duplicates',
    async ({ missed, since }) => {
      const seqs = await collectBallsOverWs(`${baseUrl}&since=${since}`, missed);
      expect(seqs).toHaveLength(missed);
      expect(seqs[0]).toBe(since + 1);
      expect(seqs[seqs.length - 1]).toBe(5000);

      for (let i = 1; i < seqs.length; i++) {
        expect(seqs[i]).toBe(seqs[i - 1] + 1);
      }
    },
    20000
  );

  it('merges live events arriving during paginated replay without gaps or duplicates', async () => {
    // Connect from since=3500 (1,500 historical balls) while emitting 2 new live balls
    const ws = new WebSocket(`${baseUrl}&since=3500`);
    const received: number[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as { type?: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          received.push(msg.seq);
          if (received.length >= 1502) {
            resolve();
          }
        }
      });

      ws.once('open', async () => {
        // Trigger live deliveries while replay is in progress
        await processDelivery(matchId, { type: 'FOUR' }, { maxOvers: 2000 });
        await processDelivery(matchId, { type: 'SIX' }, { maxOvers: 2000 });
      });

      ws.once('error', reject);
    });

    ws.close();
    expect(received).toHaveLength(1502);
    expect(received[0]).toBe(3501);
    expect(received[received.length - 1]).toBe(5002);
    for (let i = 1; i < received.length; i++) {
      expect(received[i]).toBe(received[i - 1] + 1);
    }
  }, 20000);
});
