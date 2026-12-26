// Star Catch: a sample for the Playroom game SDK (see /developers/sdk).
// It greets the player, keeps the best score in cloud save slot 1, and still
// works when opened outside Playroom.
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const who = document.getElementById("who");
const scoreText = document.getElementById("score");
const note = document.getElementById("note");
let w = 0,
  h = 0,
  x = 0.5,
  score = 0,
  best = 0,
  version = 0,
  lives = 3,
  stars = [],
  last = performance.now();
const pr = window.Playroom;
function resize() {
  w = canvas.width = innerWidth;
  h = canvas.height = innerHeight;
}
addEventListener("resize", resize);
resize();
addEventListener("pointermove", (e) => (x = e.clientX / w));
addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") x = Math.max(0, x - 0.05);
  if (e.key === "ArrowRight") x = Math.min(1, x + 0.05);
});
function show() {
  scoreText.textContent = `${score} · best ${best}`;
}
async function saveBest() {
  if (!pr?.available || !pr.context?.capabilities?.saves) return;
  try {
    const saved = await pr.saves.save(1, { best }, { expect: version });
    version = saved.version;
  } catch (e) {
    if (e.code === "conflict") {
      // Another device saved first: keep whichever best is higher.
      const latest = await pr.saves.load(1);
      version = latest ? latest.version : 0;
      if (latest && latest.data.best >= best) best = latest.data.best;
      else return saveBest();
      show();
    }
  }
}
function gameOver() {
  note.textContent = `Game over: ${score}. Tap or press a key to play again.`;
  if (score > best) {
    best = score;
    void saveBest();
  }
  show();
  const again = () => {
    removeEventListener("pointerdown", again);
    removeEventListener("keydown", again);
    score = 0;
    lives = 3;
    stars = [];
    note.textContent = "Move to catch the stars.";
    requestAnimationFrame(frame);
  };
  addEventListener("pointerdown", again);
  addEventListener("keydown", again);
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (Math.random() < dt * (1.2 + score / 20))
    stars.push({ x: Math.random(), y: -0.05, v: 0.25 + Math.random() * 0.2 });
  ctx.fillStyle = "#14112b";
  ctx.fillRect(0, 0, w, h);
  const px = x * w,
    py = h - 40;
  ctx.fillStyle = "#f5b14c";
  ctx.fillRect(px - 40, py, 80, 12);
  for (const s of stars) {
    s.y += s.v * dt;
    const sx = s.x * w,
      sy = s.y * h;
    if (sy > py - 8 && sy < py + 14 && Math.abs(sx - px) < 46) {
      s.caught = true;
      score++;
    } else if (s.y > 1.05) {
      s.lost = true;
      lives--;
    }
    ctx.fillStyle = "#ffe98a";
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  stars = stars.filter((s) => !s.caught && !s.lost);
  show();
  if (lives <= 0) return gameOver();
  requestAnimationFrame(frame);
}
async function start() {
  pr?.loading(0.5);
  const context = pr ? await pr.init() : null;
  if (context?.player) {
    who.textContent = `Hello, ${context.player.name || "player"}!`;
    if (context.capabilities?.saves) {
      try {
        const save = await pr.saves.load(1);
        if (save) {
          best = Number(save.data.best) || 0;
          version = save.version;
        }
      } catch {
        // Saves are unavailable right now; play on.
      }
    }
  } else if (context) who.textContent = "Hello! Sign in to keep your best.";
  else who.textContent = "Hello!";
  show();
  pr?.ready();
  requestAnimationFrame(frame);
}
void start();
