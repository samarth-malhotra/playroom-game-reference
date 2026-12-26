// Every number that shapes the server, in one place.
export const limits = {
  joinMs: 60_000, // everyone must connect within this
  pauseMs: 120_000, // time one match can spend waiting for dropped players
  endedMs: 120_000, // a finished match is remembered: returning players learn the outcome, and a late retry cannot restart it
  checkMs: 20_000, // how often a running match looks for connections that died without saying so
  silentMs: 75_000, // a player not heard from for this long is gone. Browsers slow a hidden page to one message a minute
  matches: 100, // at once, for all games
  connections: 400, // at once
  messageLength: 4096,
  burst: 16, // messages at once
  perSecond: 8, // then this many
  admissionMs: 10_000,
  callbackMs: 4_000,
  proofs: 64, // recovery proofs in one match
  resultTries: [0, 300, 900], // waits before each quick try to deliver a result
  resultRetryMs: 5_000, // then again after this, doubling
  resultRetryMaxMs: 300_000,
  resultLifetimeMs: 24 * 60 * 60_000,
};
