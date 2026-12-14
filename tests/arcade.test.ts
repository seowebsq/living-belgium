import { expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { Rush } from '../shared/rush.ts';
import { replay, RushBoard } from '../server/src/rush-board.ts';

it('collects each gem once, expires boosts and earns both rewards', () => {
  const r = new Rush(100);
  r.collect(100, 0);
  r.collect(6000, 0);
  r.hit(6100, 1, true);
  expect(r.points).toBe(200);
  r.collect(6500, 1);
  r.hit(11500, 1, true);
  expect(r.points).toBe(400);
  r.hit(17000, 1, true);
  expect(r.rewards).toBe(2);
  r.collect(18000, 2);
  expect(r.rewards).toBe(3);
  expect(r.chainLeft(21000)).toBe(0);
  expect(replay(r.events)).toBe(r.points);
});

it('rejects duplicate gems, invalid timing and fabricated event types', () => {
  for (const bad of [[60000,'step'],[1,'smash'],[100,0],[100,-1],[100,'bonus'],[0,null]]) {
    expect(replay([[0,0],[1,'smash'],bad])).toBe(0);
  }
});

it('keeps only ten best players per city and never replaces a higher score', () => {
  const db = new Database(':memory:');
  const board = new RushBoard(db, 'boston');
  const submit = (n: number, hits: number) => board.submit({
    key: n.toString(16).padStart(32,'0'),
    events: Array.from({ length: hits }, (_, i) => [i * 2000, 'smash']),
  });
  for (let i = 1; i <= 12; i++) submit(i, i);
  const rows = board.top();
  expect(rows).toHaveLength(10);
  expect(rows[0]).toMatchObject({ points: 5000 });
  expect(submit(12, 1)?.rows).toEqual(rows);
  expect(new RushBoard(db, 'brussels').top()).toEqual([]);
  expect(board.submit({ key: 'bad', points: 12345 })).toBeNull();
  db.close();
});
