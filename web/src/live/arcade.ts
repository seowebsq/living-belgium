import * as THREE from 'three';
import { CITY } from '../../../shared/city.ts';
import { ORBS, type Rush } from './rush.ts';
import { h } from '../ui/dom.ts';

const prefix = 'rush.' + CITY.id + '.';
function read(key: string) {
  try { return localStorage.getItem(prefix + key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem(prefix + key, value); } catch { /* Session only */ }
}

export class Arcade {
  private unlocks = Number(read('abilities')) & 3;
  private key = read('player') || Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  private pickups = new THREE.Group();
  private missions = h('div', { class: 'rush-goals' });
  private boost = h('div', { class: 'rush-boost' });
  private post = h('button', { type: 'button', hidden: true, onclick: () => this.load(true) }, 'Post score anonymously');
  private list = h('ol', {});
  private status = h('div', { role: 'status' });
  private board = h('details', {}, h('summary', {}, CITY.name + ' · Top 10'), this.status, this.list);
  readonly panel = h('div', { class: 'rush-extra' }, this.missions, this.boost, this.post, this.board);
  private finished?: Rush;
  private request = 0;
  get radius() { return this.unlocks & 2 ? 130 : 100; }

  constructor() {
    this.board.addEventListener('toggle', () => {
      if (this.board.open && !this.post.disabled) void this.load(false);
    });
    const gem = new THREE.OctahedronGeometry(20);
    const halo = new THREE.TorusGeometry(26, 2, 6, 32);
    const colors = [0xffc857, 0x69e1ff].map(color => new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true }));
    for (let i = 0; i < ORBS; i++) {
      const item = new THREE.Group();
      const core = new THREE.Mesh(gem, colors[i % 2]);
      const ring = new THREE.Mesh(halo, colors[i % 2]);
      ring.rotation.x = Math.PI / 2;
      core.renderOrder = ring.renderOrder = 65;
      item.add(core, ring);
      this.pickups.add(item);
    }
  }

  reset() {
    this.request++;
    this.finished = undefined;
    this.post.hidden = true;
    this.post.disabled = false;
    this.board.open = false;
    this.pickups.visible = false;
    this.boost.textContent = '';
    this.describe();
  }

  start(parent: THREE.Group, x: number, z: number, heading: number, height: (x: number, z: number) => number) {
    this.reset();
    if (!this.pickups.parent) parent.add(this.pickups);
    this.pickups.visible = true;
    this.pickups.children.forEach((item, i) => {
      const angle = heading + Math.floor(i / 3) * Math.PI / 3;
      const r = 220 + i % 3 * 340;
      const px = x + Math.sin(angle) * r, pz = z + Math.cos(angle) * r;
      item.position.set(px, height(px, pz) + 60, pz);
      item.visible = true;
    });
  }

  private describe(run?: Rush) {
    const magnet = this.unlocks & 1 ? 'Magnet active' : 'Magnet · collect ' + (run?.collected.size ?? 0) + '/3';
    const wave = this.unlocks & 2 ? 'Wide smash active' : 'Wide smash · combo ' + (run?.peak ?? 0) + '/3';
    const label = magnet + '   |   ' + wave;
    if (this.missions.textContent !== label) this.missions.textContent = label;
  }

  tick(run: Rush, now: number, x: number, z: number, reduced: boolean) {
    this.pickups.children.forEach((item, i) => {
      if (!item.visible) return;
      if (!reduced) item.rotation.y = now / 600 + i;
      if (Math.hypot(x - item.position.x, z - item.position.z) <= (this.unlocks & 1 ? 115 : 60)) {
        run.collect(now, i);
        item.visible = false;
      }
    });
    if ((run.rewards | this.unlocks) !== this.unlocks) {
      this.unlocks |= run.rewards;
      save('abilities', String(this.unlocks));
    }
    this.describe(run);
    const remaining = (end: number) => end > now ? ' ' + Math.ceil((end - now) / 1000) + 's' : '';
    const label = 'Gold · double points' + remaining(run.doubleUntil) + '   /   Blue · longer chain' + remaining(run.chainUntil);
    if (this.boost.textContent !== label) this.boost.textContent = label;
  }

  finish(run: Rush) {
    this.finished = run;
    this.pickups.visible = false;
    this.post.hidden = !run.points;
    this.boost.textContent = run.collected.size + ' gems collected · ' + run.peak + '× peak';
  }

  private async load(post: boolean) {
    const id = ++this.request;
    this.post.disabled = post;
    this.board.open = true;
    this.list.replaceChildren();
    this.status.textContent = post ? 'Posting…' : 'Loading…';
    try {
      if (post) save('player', this.key);
      const response = await fetch('/api/rush', {
        signal: AbortSignal.timeout(8000),
        ...(post && { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: this.key, events: this.finished?.events }) }),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (id !== this.request) return;
      const rows: { alias: string; points: number }[] = post ? result.rows : result;
      this.list.replaceChildren(...rows.map(row => h('li', {}, h('b', {}, row.points + ' pts'), 'Player ' + row.alias)));
      this.status.textContent = post ? 'Your ID · ' + result.alias : rows.length ? '' : 'Be the first to post a score.';
      if (post) this.post.hidden = true;
    } catch {
      if (id === this.request) this.status.textContent = post ? 'Score not posted. Try again.' : 'Board offline. You can still play.';
    } finally {
      if (id === this.request) this.post.disabled = false;
    }
  }
}
