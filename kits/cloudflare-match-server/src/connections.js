// The open WebSockets. They outlive the object's memory, so what is known about each
// one is attached to it: { game, since } and, once admitted, { session, seat }.
export const PING = '{"ping":true}';
export const PONG = '{"pong":true}';
export const CLOSE = { done: 1000, denied: 1008 };

const isOpen = (socket) => socket.readyState === WebSocket.OPEN;

export function openConnections(ctx) {
  // Cloudflare answers pings by itself, without waking the object.
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  const about = (socket) => socket.deserializeAttachment() ?? {};
  const seats = new Map(); // "session/seat" -> socket
  for (const socket of ctx.getWebSockets()) {
    const { session, seat, replaced } = about(socket);
    if (session && !replaced && isOpen(socket))
      seats.set(`${session}/${seat}`, socket);
  }
  const at = (session, seat) => {
    const socket = seats.get(`${session}/${seat}`);
    return socket && isOpen(socket) ? socket : null;
  };
  function close(socket, code, reason) {
    try {
      socket.close(code, reason);
    } catch {
      // Already closed.
    }
  }
  /** Closes a connection that no longer has its seat. Its close event then means nothing. */
  function drop(socket, code) {
    const { session, seat } = about(socket);
    if (seats.get(`${session}/${seat}`) === socket)
      seats.delete(`${session}/${seat}`);
    socket.serializeAttachment({ ...about(socket), replaced: true });
    close(socket, code);
  }
  return {
    about,
    at,
    close,
    drop,
    count: () => ctx.getWebSockets().length,
    accept(game) {
      const { 0: client, 1: socket } = new WebSocketPair();
      ctx.acceptWebSocket(socket);
      socket.serializeAttachment({ game, since: Date.now() });
      return { client, socket };
    },
    /** Gives a socket its seat. A dead connection the player has replaced is closed. */
    seat(socket, session, seat) {
      const old = at(session, seat);
      if (old && old !== socket) drop(old, CLOSE.done);
      socket.serializeAttachment({
        ...about(socket),
        session,
        seat,
        since: Date.now(),
      });
      seats.set(`${session}/${seat}`, socket);
    },
    send: (socket, data) => {
      if (socket && isOpen(socket)) socket.send(JSON.stringify(data));
    },
    /** Any message counts. Pings only show in the time Cloudflare keeps for them. */
    heard(socket) {
      socket.serializeAttachment({ ...about(socket), since: Date.now() });
    },
    lastHeard: (socket) =>
      Math.max(
        about(socket).since,
        ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0,
      ),
  };
}
