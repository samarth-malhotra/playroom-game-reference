// Injected only into simulator frames. Delay and loss affect gameplay sends.
export function localNetwork(parentOrigin, target) {
  let active,
    offlineUntil = 0,
    delay = 0,
    loss = 0;
  const NativeSocket = window.WebSocket;
  // The newest local race socket, so an outage can close it.
  const track = (socket) => {
    active = socket;
  };
  addEventListener("message", ({ source, origin, data }) => {
    if (source !== parent || origin !== parentOrigin) return;
    if (
      data?.type === "local-outage" &&
      [3000, 18000, 60000].includes(data.ms)
    ) {
      offlineUntil = performance.now() + data.ms;
      active?.close(4001);
    }
    if (data?.type === "local-network") {
      if ([0, 100, 400].includes(data.delay)) delay = data.delay;
      if ([0, 10, 30].includes(data.loss)) loss = data.loss;
    }
  });
  window.WebSocket = class extends NativeSocket {
    constructor(url, ...args) {
      const local = String(url) === "wss://race.invalid/race";
      super(local ? target : url, ...args);
      if (!local) return;
      track(this);
      if (performance.now() < offlineUntil) this.close(4001);
      let first = true;
      this.send = (payload) => {
        if (first || this.readyState !== NativeSocket.OPEN) {
          first = false;
          return super.send(payload);
        }
        if (Math.random() * 100 < loss) return;
        if (!delay) return super.send(payload);
        const copy = ArrayBuffer.isView(payload)
          ? new Uint8Array(
              payload.buffer,
              payload.byteOffset,
              payload.byteLength,
            ).slice()
          : payload instanceof ArrayBuffer
            ? payload.slice(0)
            : payload;
        setTimeout(() => {
          if (this.readyState === NativeSocket.OPEN) super.send(copy);
        }, delay);
      };
    }
  };
}
