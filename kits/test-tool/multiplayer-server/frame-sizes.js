// Shows the game at the sizes Playroom gives it, without loading it again.
// Used by the playground and by each seat of the local simulator.
const sizes = [
  ["As it is"],
  ["Small phone, chat open", 330, 290],
  ["Phone, Theatre", 360, 640],
  ["Tall phone, Theatre", 390, 780],
  ["Phone sideways, Fullscreen", 844, 390, true],
  ["Computer, chat beside", 915, 515],
  ["Computer, Fullscreen", 1280, 720, true],
];
const frame = document.querySelector("iframe");
const original = frame.style.cssText;
const box = document.createElement("div");
const label = document.createElement("label");
const choice = document.createElement("select");
label.append("Frame ", choice);
for (const [name, width, height] of sizes)
  choice.add(new Option(width ? `${name} · ${width} × ${height}` : name));
document.querySelector("button").before(label, " ");
// What Playroom puts over a game in full screen. Nothing of yours belongs here.
const covers = [
  ["Exit fullscreen", "top:8px;right:8px;width:150px;height:44px"],
  ["", "top:calc(50% - 32px);right:0;width:20px;height:64px"],
].map(([text, place]) => {
  const cover = document.createElement("div");
  cover.textContent = text;
  cover.style.cssText = `position:absolute;${place};display:grid;place-items:center;border:1px solid #fff;border-radius:8px;background:#000b;color:#fff;font:12px sans-serif;pointer-events:none`;
  return cover;
});
box.append(...covers);
box.hidden = true;
document.body.append(box);
function show() {
  const [, width, height, full] = sizes[choice.selectedIndex];
  frame.style.cssText = width
    ? `flex:none;width:${width}px;height:${height}px;margin:8px;outline:1px solid #888;border:0`
    : original;
  // The frame never moves in the page: moving it would load the game again.
  const at = frame.getBoundingClientRect();
  box.hidden = !full;
  box.style.cssText = `position:absolute;pointer-events:none;left:${at.left + scrollX}px;top:${at.top + scrollY}px;width:${at.width}px;height:${at.height}px`;
}
choice.addEventListener("change", show);
addEventListener("resize", show);
