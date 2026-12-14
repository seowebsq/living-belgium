export const CHAIN_MS = 4000;

export const ORBS = 18;
export type Action = [number, 'step' | 'smash' | number];
export class Rush {
  readonly events: Action[] = [];
  readonly collected = new Set<number>();
  doubleUntil = 0;
  chainUntil = 0;
  private started: number;

  collect(now: number, id: number) {
    if (!this.seconds(now) || !Number.isInteger(id) || id < 0 || id >= ORBS || this.collected.has(id)) return;
    this.collected.add(id);
    this.events.push([now - this.started, id]);
    if (id % 2 === 0) this.doubleUntil = now + 8000;
    else {
      this.chainUntil = now + 10000;
      if (this.expires > now) this.expires = Math.min(now + 7000, this.expires + 3000);
    }
  }

  get rewards() {
    return (this.collected.size >= 3 ? 1 : 0) | (this.peak >= 3 ? 2 : 0);
  }

  points = 0;
  combo = 0;
  peak = 0;
  private expires = 0;
  private deadline: number;

  constructor(now: number) {
    this.started = now;
    this.deadline = now + 60000;
  }

  seconds(now: number) {
    return Math.max(0, Math.ceil((this.deadline - now) / 1000));
  }

  chainLeft(now: number) {
    if (now >= this.expires) this.combo = 0;
    return Math.max(0, this.expires - now);
  }

  // Only impacts that change the damage grid count. Footsteps never extend a chain.
  hit(now: number, freshCells: number, smash: boolean) {
    if (!this.seconds(now) || freshCells <= 0) return;
    this.events.push([now - this.started, smash ? 'smash' : 'step']);
    const bonus = now < this.doubleUntil ? 2 : 1;
    if (!smash) { this.points += 10 * bonus; return; }
    this.chainLeft(now);
    this.combo = Math.min(5, this.combo + 1);
    this.peak = Math.max(this.peak, this.combo);
    this.expires = now + CHAIN_MS + (now < this.chainUntil ? 3000 : 0);
    this.points += 100 * this.combo * bonus;
  }
}
