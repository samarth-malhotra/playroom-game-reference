// A wooden block tapped on the table.
let context;
export function knock(pitch, length) {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    const now = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(pitch, now);
    tone.frequency.exponentialRampToValueAtTime(pitch / 2, now + length);
    volume.gain.setValueAtTime(0.25, now);
    volume.gain.exponentialRampToValueAtTime(0.001, now + length);
    tone.connect(volume).connect(context.destination);
    tone.start(now);
    tone.stop(now + length);
  } catch {
    // No sound on this device. The game does not need it.
  }
}
export const sounds = {
  pick: () => knock(260, 0.05),
  drop: () => knock(170, 0.05),
  rival: () => knock(230, 0.05),
  print: () => knock(110, 0.22),
  refuse: () => knock(70, 0.15),
};
