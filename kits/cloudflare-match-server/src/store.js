// Matches in the object's own SQLite database, one row each: a move writes one row.
// Holds no tickets and no server keys.
export function openStore(storage) {
  const { sql } = storage;
  sql.exec(`CREATE TABLE IF NOT EXISTS matches (
    session TEXT PRIMARY KEY, data TEXT NOT NULL
  ) WITHOUT ROWID`);
  const read = (query, ...values) =>
    sql
      .exec(query, ...values)
      .toArray()
      .map((row) => JSON.parse(row.data));
  return {
    get: (session) =>
      read("SELECT data FROM matches WHERE session = ?", session)[0] ?? null,
    all: () => read("SELECT data FROM matches"),
    save: (match) =>
      sql.exec(
        "INSERT INTO matches VALUES (?1, ?2) ON CONFLICT (session) DO UPDATE SET data = ?2",
        match.session,
        JSON.stringify(match),
      ),
    remove: (session) =>
      sql.exec("DELETE FROM matches WHERE session = ?", session),
  };
}
