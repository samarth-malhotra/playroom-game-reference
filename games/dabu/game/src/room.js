// A match with a friend. The match server owns the state; the SDK keeps the connection to it.
import { platform } from "./platform.js";

const LIVE = ["waiting", "playing", "paused", "reporting"];
const PING_MS = 10_000; // tells the server that a quiet player is still there

/** `on` gets: seat(index), update(message), refused(message), reconnecting(), ended(message), closed(reason). */
export function joinRoom(on) {
  let finished = false;
  const ping = setInterval(() => link.send('{"ping":true}'), PING_MS); // the exact text the server answers by itself
  const stop = () => {
    finished = true;
    clearInterval(ping);
  };
  const link = platform.connectMatch((event, text) => {
    if (finished) return;
    if (event === "connected") return on.seat(Number(text));
    if (event === "reconnecting") return on.reconnecting();
    if (event === "closed") {
      stop();
      return on.closed(text);
    }
    const message = JSON.parse(text);
    if (message.pong) return;
    if (message.refused) return on.refused(message);
    if (LIVE.includes(message.phase)) return on.update(message);
    stop();
    on.ended(message);
  });
  return {
    play: (revision, tiles) => link.send(JSON.stringify({ revision, move: { tiles } })),
    leave() {
      if (!finished) link.send(JSON.stringify({ leave: true }));
      stop();
      setTimeout(() => link.close(), 200); // after the message has gone
    },
  };
}
