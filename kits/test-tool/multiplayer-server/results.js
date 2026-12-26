import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";

const lifetime = 24 * 60 * 60 * 1000;
const capacity = 1024;

// One writer per database. Live races and queued results share a transaction boundary.
// Authentication always comes from the current server configuration.
export function resultQueue(server, file, scope, callback) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS pending (
      scope TEXT NOT NULL, session TEXT NOT NULL, body TEXT NOT NULL,
      created INTEGER NOT NULL, due INTEGER NOT NULL, retries INTEGER DEFAULT 0,
      PRIMARY KEY (scope, session)
    );
    CREATE TABLE IF NOT EXISTS races (
      scope TEXT NOT NULL, session TEXT NOT NULL, snapshot TEXT NOT NULL,
      PRIMARY KEY(scope,session)
    );
    CREATE TRIGGER IF NOT EXISTS finish_race AFTER INSERT ON pending
    BEGIN
      DELETE FROM races WHERE scope=NEW.scope AND session=NEW.session;
    END;
    CREATE INDEX IF NOT EXISTS pending_due ON pending(scope, due);
  `);
  const saveRace = db.prepare("INSERT OR REPLACE INTO races VALUES (?,?,?)");
  const dropRace = db.prepare("DELETE FROM races WHERE scope=? AND session=?");
  const loadRaces = db.prepare("SELECT snapshot FROM races WHERE scope=?");
  const put = db.prepare(
    "INSERT INTO pending(scope,session,body,created,due) VALUES (?,?,?,?,?)",
  );
  const remove = db.prepare("DELETE FROM pending WHERE scope=? AND session=?");
  const next = db.prepare(
    "SELECT session,body,retries FROM pending WHERE scope=? AND due<=? ORDER BY due LIMIT 1",
  );
  const postpone = db.prepare(
    "UPDATE pending SET retries=retries+1,due=? WHERE scope=? AND session=?",
  );
  const expire = db.prepare("DELETE FROM pending WHERE created<=?");
  const count = db.prepare("SELECT count(*) AS total FROM pending");
  const exists = db.prepare(
    "SELECT 1 FROM pending WHERE scope=? AND session=?",
  );
  const active = new Set();
  let closed = false;
  let timer;

  function prune() {
    if (expire.run(Date.now() - lifetime).changes)
      console.warn("Unconfirmed multiplayer results expired");
  }

  async function deliver(session, body, retries, immediate) {
    active.add(session);
    try {
      for (const wait of immediate ? [0, 300, 900] : [0]) {
        if (wait) await delay(wait);
        if (closed) return false;
        let data;
        try {
          const response = await callback(session, "result", body);
          if (response.status !== 200) {
            await response.body?.cancel();
            if ([400, 409, 410, 422].includes(response.status)) {
              console.warn("Multiplayer result rejected", response.status);
              if (!closed) remove.run(scope, session);
              return false;
            }
            continue;
          }
          data = await response.json();
        } catch {
          continue;
        }
        if (data?.recorded === true || data?.duplicate === true) {
          if (!closed) remove.run(scope, session);
          return true;
        }
      }
      const backoff = Math.min(300000, 5000 * 2 ** retries);
      if (!closed) postpone.run(Date.now() + backoff, scope, session);
      return false;
    } finally {
      active.delete(session);
    }
  }

  async function drain() {
    if (closed) return;
    try {
      prune();
      const row = next.get(scope, Date.now());
      if (row && !active.has(row.session)) {
        await deliver(row.session, row.body, row.retries, false);
      }
    } catch {
      console.warn("Multiplayer result recovery deferred");
    } finally {
      if (!closed) timer = setTimeout(drain, 2000).unref();
    }
  }
  server.once("listening", () => void drain());
  server.once("close", () => {
    closed = true;
    clearTimeout(timer);
    db.close();
  });
  return {
    checkpoint(snapshot) {
      saveRace.run(scope, snapshot.session, JSON.stringify(snapshot));
    },
    forget(session) {
      dropRace.run(scope, session);
    },
    restore() {
      return loadRaces.all(scope).map((row) => JSON.parse(row.snapshot));
    },
    canAllocate(session, reserved) {
      return (
        !exists.get(scope, session) && count.get().total + reserved < capacity
      );
    },
    async submit(session, body) {
      try {
        const now = Date.now();
        put.run(scope, session, body, now, now);
        return await deliver(session, body, 0, true);
      } catch {
        console.warn("Multiplayer result storage unavailable");
        return false;
      }
    },
  };
}
