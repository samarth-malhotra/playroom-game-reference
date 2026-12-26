const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const statusLine = document.querySelector("#status"),
  scores = document.querySelector("#scores"),
  label = document.querySelector("#gate"),
  practice = document.querySelector("#practice"),
  controls = document.querySelector("#controls"),
  buttons = [...controls.children];
const colors = ["#ffbc52", "#78eeed", "#ff92b5", "#c0aaff"];
let animation;
let seat = 0,
  socket,
  state,
  choice,
  solo = false,
  started = 0;
const messages = {
  paused: "Race paused while a player reconnects…",
  reconnecting: "Reconnecting to the race…",
  waiting: "Waiting for the other lanterns…",
  reporting: "Saving the finish order…",
  recorded: "Scores recorded. Return to the room to race again.",
  unconfirmed: "Race finished. Results could not be confirmed.",
  expired: "Time ran out. Return to your room for a new race.",
  disconnected: "A player left. Start a new race from the room.",
  denied: "No seat available. Start a new race from your room.",
  practice: "Practice finished. Start a room to race friends.",
};
function show(update) {
  if (update.seat !== undefined) {
    seat = update.seat;
    return;
  }
  state = { ...state, ...update };
  cancelAnimationFrame(animation);
  animation = requestAnimationFrame(draw);
  const live = state.phase === "racing";

  controls.style.display = live ? "flex" : "none";
  choice = update.choice ?? null;
  buttons.forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === choice)),
  );
  if (state.scores) {
    scores.replaceChildren(
      ...state.scores.map((score, i) => {
        const el = document.createElement("span");
        el.style.setProperty("--team", colors[i]);
        el.textContent =
          (seat === i ? "You" : "P" + (i + 1)) + " · " + (score ?? "–");
        return el;
      }),
    );
  }
  if (live) {
    started =
      performance.now() - (state.gateMs - (update.remainingMs ?? state.gateMs));
    label.textContent = "Gate " + state.gate + " / " + state.gates;
    if (update.latencyMs > 250)
      label.textContent += " · Slow connection (" + update.latencyMs + " ms)";
    statusLine.textContent =
      "Catch the star · " + ["Left", "Centre", "Right"][state.lane];
  } else statusLine.textContent = messages[state.phase];
  if (state.phase === "practice") practice.hidden = false;
}
function select(lane) {
  if (state?.phase !== "racing" || choice !== null) return;
  choice = lane;
  buttons[lane].setAttribute("aria-pressed", "true");
  if (!solo && socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify({ gate: state.gate, lane }));
}
buttons.forEach((button, i) => (button.onclick = () => select(i)));
window.addEventListener("keydown", (e) => {
  if (!e.repeat && /^[123]$/.test(e.key)) select(Number(e.key) - 1);
});
practice.onclick = () => {
  solo = true;
  practice.hidden = true;
  let score = 0,
    gate = 0;
  function next() {
    if (gate && choice === state.lane) score++;
    if (gate === 12) return show({ phase: "practice", scores: [score] });
    show({
      phase: "racing",
      scores: [score],
      gate: ++gate,
      gates: 12,
      lane: Math.floor(Math.random() * 3),
      gateMs: 1600,
    });
    setTimeout(next, state.gateMs);
  }
  next();
};

function resize() {
  const scale = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  ctx.scale(scale, scale);
  cancelAnimationFrame(animation);
  animation = requestAnimationFrame(draw);
}
window.addEventListener("resize", resize);
resize();
function circle(x, y, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function draw(now) {
  const w = innerWidth,
    h = innerHeight,
    u = Math.min(w, h),
    sky = ctx.createLinearGradient(0, 0, 0, h);
  ["#100f32", "#46306c", "#cc6386", "#26173f", "#100f32"].forEach((c, i) =>
    sky.addColorStop(i / 4, c),
  );
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let i = 1; i < 90; i++)
    circle((i * 137.53) % w, (i * 47.1) % (h * 0.5), (i % 3) * 0.6, "#ffe6bf");
  circle(w * 0.81, h * 0.33, u * 0.074, "#ffe9ad");
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 3; x += 3)
      ctx.lineTo(
        x,
        h *
          (0.51 +
            layer * 0.075 +
            0.045 * Math.sin((x / u) * 6 + layer * 3) +
            0.02 * Math.cos((x / u) * 16)),
      );
    ctx.lineTo(w, h);
    ctx.fillStyle = ["#854675", "#533565", "#241941"][layer];
    ctx.fill();
  }
  const top = scores.getBoundingClientRect().bottom,
    bottom = statusLine.getBoundingClientRect().top;
  const track = Math.min(w * 0.85, 720),
    left = (w - track) / 2;
  if (state?.phase === "racing") {
    const x = left + ((state.lane + 0.5) * track) / 3;
    const progress = Math.max(0, Math.min(1, (now - started) / state.gateMs));
    ctx.fillStyle = "#ffde8d30";
    ctx.fillRect(x - track / 6, top, track / 3, bottom - top);
    ctx.fillStyle = "#ffde8d";
    ctx.fillRect(left, bottom - 4, track * (1 - progress), 3);
    ctx.textAlign = "center";
    ctx.font = "bold " + u * 0.09 + "px serif";
    ctx.fillText("✦", x, top + (bottom - top) * (0.22 + 0.54 * progress));
  }
  const values = state?.scores || [0];
  values.forEach((score, i) => {
    const x = left + (track * (i + 0.5)) / values.length,
      y = bottom - (bottom - top) * (0.22 + (0.53 * (score || 0)) / 12);
    const r = Math.max(5, Math.min(u * 0.046, (bottom - top) * 0.1));
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = colors[i];
    ctx.shadowBlur = r;
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.78, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#351e3b";
    ctx.fillRect(-r * 0.44, -r, r * 0.88, r * 0.2);
    ctx.fillRect(-r * 0.44, r * 0.8, r * 0.88, r * 0.2);
    ctx.textAlign = "center";
    ctx.font = "bold " + r + "px system-ui";
    ctx.fillText(String(i + 1), 0, r * 0.36);
    ctx.fillStyle = colors[i];
    ctx.fillRect(-1, r, 2, r * 0.6);
    ctx.restore();
  });
  if (state?.phase === "racing") animation = requestAnimationFrame(draw);
}
// Seat credentials stay in this frame. A fresh launch always needs a new ticket.
let resumeToken,
  retryUntil = 0,
  attempts = 0,
  watchdog;
function reconnect(url) {
  if (!retryUntil) retryUntil = performance.now() + 15000;
  if (performance.now() >= retryUntil) return show({ phase: "disconnected" });
  show({ phase: "reconnecting" });
  setTimeout(
    () => {
      if (performance.now() >= retryUntil)
        return show({ phase: "disconnected" });
      connect(
        url,
        resumeToken.startsWith("recover:")
          ? resumeToken
          : "resume:" + resumeToken,
      );
    },
    Math.min(2000, 250 * 2 ** attempts++),
  );
}
function connect(url, credential) {
  const peer = new WebSocket(url);
  socket = peer;
  function stalled() {
    if (socket !== peer) return;
    socket = null;
    peer.close(4001);
    reconnect(url);
  }
  if (retryUntil)
    watchdog = setTimeout(
      stalled,
      Math.min(3000, retryUntil - performance.now()),
    );
  peer.onopen = () => {
    if (socket === peer) peer.send(credential);
  };
  peer.onmessage = (e) => {
    if (socket !== peer) return;
    const update = JSON.parse(e.data);
    if (update.seat !== undefined) {
      resumeToken = update.resume;
    } else {
      clearTimeout(watchdog);
      attempts = retryUntil = 0;
      if (update.phase === "racing")
        watchdog = setTimeout(stalled, update.gateMs + 3000);
      else if (update.phase === "paused") watchdog = setTimeout(stalled, 16000);
      else if (update.phase !== "waiting") resumeToken = null;
    }
    show(update);
  };
  peer.onclose = () => {
    if (socket !== peer) return;
    clearTimeout(watchdog);
    if (
      resumeToken &&
      ["racing", "paused", "reconnecting"].includes(state?.phase)
    )
      return reconnect(url);
    if (!state || ["waiting", "racing", "reporting"].includes(state.phase))
      show({ phase: state?.phase === "reporting" ? "unconfirmed" : "denied" });
  };
}
async function boot() {
  controls.style.display = "none";
  const sdk = window.Playroom;
  try {
    await sdk?.init();
    if (!sdk?.available) {
      practice.hidden = false;
      statusLine.textContent = "Pick the star’s lane with a tap or keys 1–3.";
      resize();
      return;
    }
    const launch = await sdk.session({ recover: true });
    if (!launch || !launch.serverUrl.startsWith("wss://")) throw Error();
    if (launch.recovery) {
      show({ phase: "reconnecting" });
      retryUntil = performance.now() + 15000;
      resumeToken = "recover:" + launch.ticket;
      connect(launch.serverUrl, resumeToken);
    } else connect(launch.serverUrl, launch.ticket);
  } catch {
    show({ phase: "denied" });
  } finally {
    sdk?.ready();
  }
}
void boot();
