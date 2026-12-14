import type Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { Rush } from '../../shared/rush.ts';

// Recompute points from the event sequence. The browser still owns collision detection.
export function replay(events: unknown) {
  if (!Array.isArray(events) || events.length > 200) return 0;
  const run = new Rush(0);
  let prev = 0, smash = -Infinity, step = -Infinity;
  for (const event of events) {
    if (!Array.isArray(event) || event.length !== 2) return 0;
    const [at, action] = event;
    if (!Number.isFinite(at) || at < prev || at >= 60000) return 0;
    prev = at;
    if (action === 'smash' || action === 'step') {
      // Allow for uneven frame delivery at the contact boundary.
      if (action === 'smash') {
        if (at - smash < 1300) return 0;
        smash = at;
      } else {
        if (at - step < 300) return 0;
        step = at;
      }
      run.hit(at, 1, action === 'smash');
    } else {
      const before = run.collected.size;
      run.collect(at, action);
      if (run.collected.size === before) return 0;
    }
  }
  return run.events.length === events.length ? run.points : 0;
}

export class RushBoard {
  constructor(private db: Database.Database, private city: string) {
    db.exec('CREATE TABLE IF NOT EXISTS rush_scores(city TEXT, player TEXT, points INTEGER, PRIMARY KEY(city,player))');
  }

  top() {
    return this.db.prepare('SELECT substr(player,1,8) AS alias, points FROM rush_scores WHERE city=? ORDER BY points DESC, player LIMIT 10').all(this.city);
  }

  submit(input: unknown) {
    if (!input || typeof input !== 'object' || !('key' in input) || !('events' in input)) return null;
    if (typeof input.key !== 'string' || !/^[a-f0-9]{32}$/.test(input.key)) return null;
    const points = replay(input.events);
    if (!points) return null;
    const player = createHash('sha256').update(this.city + input.key).digest('hex');
    this.db.transaction(() => {
      this.db.prepare('INSERT INTO rush_scores VALUES(?,?,?) ON CONFLICT(city,player) DO UPDATE SET points=max(points,excluded.points)').run(this.city, player, points);
      this.db.prepare('DELETE FROM rush_scores WHERE city=? AND player NOT IN (SELECT player FROM rush_scores WHERE city=? ORDER BY points DESC, player LIMIT 10)').run(this.city, this.city);
    })();
    return { alias: player.slice(0, 8), rows: this.top() };
  }
}
