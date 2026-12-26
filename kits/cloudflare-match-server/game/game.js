// The browser side of a match. It draws what the server says and sends moves:
// it never decides anything itself.
const playroom = window.Playroom;
const status = document.querySelector("#status");
const board = document.querySelector("#board");
const leave = document.querySelector("#leave");
const LIVE = ["waiting", "playing", "paused", "reporting"];
let link;
let seat = null;
let now = null; // the newest message about the match
let turnEnds = 0;
let over = false;

const cells = Array.from({ length: 9 }, (_, cell) => {
  const button = document.createElement("button");
  // The revision says which board this move is for. A late one is ignored.
  button.onclick = () =>
    link.send(JSON.stringify({ revision: now.revision, move: { cell } }));
  board.append(button);
  return button;
});
leave.onclick = () => {
  link.send(JSON.stringify({ leave: true }));
  finish("You left the match.");
};

function finish(text) {
  over = true;
  status.textContent = text;
  leave.hidden = true;
  for (const button of cells) button.disabled = true;
}

function friend() {
  const id = now.players[1 - seat];
  const member = playroom.room?.members.find((person) => person.id === id);
  return member?.name ?? "Your friend";
}

function draw() {
  const { state, phase } = now;
  if (state) {
    board.hidden = false;
    cells.forEach((button, cell) => {
      const owner = state.cells[cell];
      button.textContent = ["", "O", "X"][owner + 1];
      button.dataset.seat = owner;
      button.disabled =
        over || phase !== "playing" || state.turn !== seat || owner !== -1;
      button.setAttribute(
        "aria-label",
        `Cell ${cell + 1}, ${owner === -1 ? "free" : owner === seat ? "yours" : friend()}`,
      );
    });
  }
  if (over) return;
  if (phase === "waiting") status.textContent = "Waiting for your friend…";
  if (phase === "paused")
    status.textContent = `${friend()} lost the connection. Waiting…`;
  if (phase === "reporting") status.textContent = "Saving the result…";
  if (phase === "playing") {
    const seconds = Math.max(0, Math.ceil((turnEnds - Date.now()) / 1000));
    status.textContent = `${state.turn === seat ? "Your turn" : friend() + "'s turn"} · ${seconds}`;
  }
}

function result({ scores, left }) {
  if (!scores) return "The match ended early and does not count.";
  const [mine, theirs] = [scores[seat], scores[1 - seat]];
  if (mine === theirs) return "A draw.";
  if (left === 1 - seat) return `${friend()} left. You win!`;
  return mine > theirs ? "You win!" : `${friend()} wins.`;
}

function play() {
  leave.hidden = false;
  link = playroom.connectMatch((event, text) => {
    if (over) return;
    if (event === "connected") seat = Number(text);
    if (event === "reconnecting") {
      status.textContent = "Connection lost. Coming back…";
      for (const button of cells) button.disabled = true;
    }
    if (event === "closed") finish("Could not reach the match.");
    if (event !== "message") return;
    const message = JSON.parse(text);
    if (message.pong || message.refused) return;
    now = message;
    turnEnds = Date.now() + (message.remainingMs ?? 0);
    if (!LIVE.includes(message.phase)) finish(result(message));
    draw();
  });
  // Tells the server that a quiet player is still here. Send exactly this text:
  // Cloudflare answers it without waking the server.
  setInterval(() => over || link.send('{"ping":true}'), 10_000);
  setInterval(() => over || (now?.phase === "playing" && draw()), 500);
}

async function start() {
  const context = playroom ? await playroom.init() : null;
  if (context?.round) play();
  else status.textContent = "Start this game from a Playroom room.";
  playroom?.ready();
}
start();
