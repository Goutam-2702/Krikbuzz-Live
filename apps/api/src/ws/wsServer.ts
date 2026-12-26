import type { Server as HttpServer, IncomingMessage } from 'node:http';
import { URL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { prisma } from '../config/prisma';
import { getBallsSince } from '../services/matchScoringService';
import {
  BallWsEvent,
  MatchRealtimeEvent,
  realtimeBus,
  RealtimeBus,
} from '../services/realtimeBus';

interface AliveWebSocket extends WebSocket {
  isAlive?: boolean;
}

export function attachWebSocketServer(
  httpServer: HttpServer,
  bus: RealtimeBus = realtimeBus
): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      const ws = client as AliveWebSocket;
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  httpServer.on('upgrade', (req: IncomingMessage, socket, head) => {
    const reqUrl = new URL(req.url ?? '/', 'http://localhost');
    if (reqUrl.pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    const matchId = (reqUrl.searchParams.get('matchId') ?? '').trim();
    const rawSince = reqUrl.searchParams.get('since');

    if (!matchId || !/^[a-zA-Z0-9-]+$/.test(matchId) || matchId.length > 64) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    let since = 0;
    if (rawSince !== null && rawSince !== '') {
      if (!/^\d+$/.test(rawSince)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }
      since = Number(rawSince);
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, { matchId, since });
    });
  });

  wss.on(
    'connection',
    async (
      ws: AliveWebSocket,
      _req: IncomingMessage,
      meta: { matchId: string; since: number }
    ) => {
      const { matchId, since } = meta;
      ws.isAlive = true;
      ws.on('pong', () => {
        ws.isAlive = true;
      });

      const matchExists = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });
      if (!matchExists) {
        ws.close(4004, 'Match not found');
        return;
      }

      let replaying = true;
      let lastSentSeq = since;
      const liveBuffer: MatchRealtimeEvent[] = [];
      let closed = false;

      const sendJson = (payload: unknown) => {
        if (!closed && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(payload));
        }
      };

      const deliverBallWithGapRecovery = async (ballEvent: BallWsEvent) => {
        if (ballEvent.seq <= lastSentSeq) {
          return;
        }
        if (ballEvent.seq > lastSentSeq + 1) {
          const missing = await getBallsSince(matchId, lastSentSeq);
          for (const m of missing) {
            if (m.seq > lastSentSeq && m.seq < ballEvent.seq) {
              sendJson({ type: 'ball', ...m });
              lastSentSeq = m.seq;
            }
          }
        }
        if (ballEvent.seq > lastSentSeq) {
          sendJson(ballEvent);
          lastSentSeq = ballEvent.seq;
        }
      };

      // Subscribe immediately before reading history so no live event is missed
      const unsubscribe = bus.subscribe(matchId, (event) => {
        if (closed) return;
        if (replaying) {
          liveBuffer.push(event);
          return;
        }

        if (event.type === 'ball') {
          void deliverBallWithGapRecovery(event);
        } else {
          sendJson(event);
        }
      });

      ws.on('close', () => {
        closed = true;
        unsubscribe();
      });

      ws.on('error', () => {
        closed = true;
        unsubscribe();
      });

      try {
        // Replay historical balls with seq > since
        const historical = await getBallsSince(matchId, since);
        for (const ball of historical) {
          if (closed) return;
          if (ball.seq > lastSentSeq) {
            sendJson({ type: 'ball', ...ball });
            lastSentSeq = ball.seq;
          }
        }

        // Drain buffered live events in order, deduplicating & recovering any gaps
        while (liveBuffer.length > 0 && !closed) {
          const buffered = liveBuffer.shift()!;
          if (buffered.type === 'ball') {
            await deliverBallWithGapRecovery(buffered);
          } else {
            sendJson(buffered);
          }
        }

        replaying = false;
      } catch (err) {
        console.error(
          JSON.stringify({
            level: 'error',
            component: 'ws-replay',
            matchId,
            error: err instanceof Error ? err.message : String(err),
          })
        );
        if (!closed) {
          ws.close(1011, 'Replay failed');
        }
      }
    }
  );

  return wss;
}
