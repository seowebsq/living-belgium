import * as THREE from 'three';
import type { Engine } from '../engine/engine.ts';
import { quake } from '../engine/buildings.ts';
import { shore, waterMaterial } from '../engine/water.ts';
import { U } from '../engine/env.ts';
import { h, svg, LANG } from '../ui/dom.ts';
import { CITY } from '../../../shared/city.ts';
import { floodLevels, type GaugeNow } from './flood.ts';

function surge(en: Engine) {
  const { gw, gh, gx0, gn0, cell } = en.city.meta;
  const sea = new Uint8Array(gw * gh);
  const image = shore.uShore.value?.image as { data: Uint8Array; width: number; height: number } | undefined;
  const box = shore.uShoreBox.value;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const k = j * gw + i;
    if (image) {
      const col = Math.floor((gx0 + i * cell - box.x) / box.z * image.width);
      const row = Math.floor((-gn0 - j * cell - box.y) / box.w * image.height);
      if (col >= 0 && col < image.width && row >= 0 && row < image.height)
        sea[k] = image.data[row * image.width + col];
    } else if (i === 0 || j === 0 || i === gw - 1 || j === gh - 1) {
      sea[k] = Number(en.city.heightData[k] <= 0);
    }
  }
  const inland = !sea.some(Boolean);
  let base = 0;
  if (inland) {
    // Use the nearby valley floor and connected waterways as the inland datum.
    const { x, z } = en.rig.pose;
    const cells = [...en.city.inlandCells].filter(k =>
      Math.hypot(gx0 + k % gw * cell - x, gn0 + Math.floor(k / gw) * cell + z) < 3000);
    if (!cells.length) return null;
    const elevations = cells.map(k => en.city.heightData[k]).sort((a, b) => a - b);
    base = elevations[Math.floor(elevations.length * .15)];
    for (const k of cells) if (en.city.heightData[k] <= base + 2) sea[k] = 1;
  }
  const levels = floodLevels(gw, inland ? en.city.heightData.map(y => y - base) : en.city.heightData, sea);
  if (!levels.some(v => v < 120)) return null;
  const tex = new THREE.DataTexture(levels, gw, gh, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const mat = waterMaterial('sea');
  mat.defines = { SURGE: 1 };
  mat.uniforms.uDatum = { value: base };
  mat.uniforms.uArrival = { value: tex };
  mat.uniforms.uBounds = { value: new THREE.Vector4(gx0 - cell / 2, -gn0 + cell / 2, gw * cell, -gh * cell) };
  const geometry = new THREE.PlaneGeometry(gw * cell, gh * cell).rotateX(-Math.PI / 2);
  geometry.setAttribute('pos4', geometry.getAttribute('position'));
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(gx0 + (gw - 1) * cell / 2, 0, -gn0 - (gh - 1) * cell / 2);
  mesh.renderOrder = 10;
  en.scene.add(mesh);
  return {
    base, inland,
    rise(level: number) {
      en.surgeLevel = mesh.position.y = level;
      mesh.updateMatrixWorld(true);
    },
    dispose() {
      en.surgeLevel = null;
      mesh.removeFromParent();
      geometry.dispose();
      mat.dispose();
      tex.dispose();
    }
  };
}

export function installApocalypse(en: Engine, gauge: () => GaugeNow | null = () => null) {
  const rail = document.querySelector('.rail');
  if (!rail) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const nl = (LANG || CITY.locale || 'en').startsWith('nl');
  const toggle = h('button', { class: 'ib', title: 'Apocalypse', 'aria-label': 'Apocalypse', 'aria-expanded': 'false' },
    svg('M12 3 2 20h20L12 3zM6 15h3l2-5 2 7 2-4 1 2h2'));
  rail.insertBefore(toggle, rail.querySelector('#b-settings'));
  let elapsed = 0, shaking = false, water: ReturnType<typeof surge> = null;
  const status = h('span', {}, 'Choose a scenario');
  const flood = h('button', { onclick: () => start(true, false) }, 'Flood');
  const tremor = h('button', { onclick: () => start(false, true) }, 'Earthquake');
  const both = h('button', { onclick: () => start(true, true) }, nl ? 'Beide' : 'Both');
  const reset = h('button', { onclick: stop }, 'Reset');
  const panel = h('section', { class: 'apocalypse', hidden: true, 'aria-label': 'Apocalypse simulation' },
    h('header', {}, h('b', {}, 'Apocalypse'), h('small', {}, 'Simulation'), h('button', { onclick: close, 'aria-label': nl ? 'Sluiten en herstellen' : 'Close and reset' }, '×')),
    h('div', {}, flood, tremor, both), h('footer', {}, status, reset));
  document.body.append(panel);
  function stop() {
    water?.dispose();
    water = null;
    shaking = false;
    quake.value.w = 0;
    status.textContent = nl ? 'Kies een scenario' : 'Choose a scenario';
    reset.disabled = true;
    for (const b of [flood, tremor, both]) b.setAttribute('aria-pressed', 'false');
  }
  function close() {
    stop();
    panel.hidden = true;
    toggle.classList.remove('on');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
  toggle.onclick = () => {
    if (!panel.hidden) return close();
    panel.hidden = false;
    toggle.classList.add('on');
    toggle.setAttribute('aria-expanded', 'true');
    flood.focus();
  };
  document.addEventListener('keydown', e => { if (!panel.hidden && e.key === 'Escape') close(); });
  function start(wet: boolean, shake: boolean) {
    stop();
    if (wet) water = surge(en);
    if (wet && !water) { status.textContent = nl ? 'Ga dichter bij water' : 'Move closer to water'; return; }
    elapsed = 0;
    shaking = shake;
    const { x, z } = en.rig.pose;
    quake.value.set(x, z, 0, 0);
    reset.disabled = false;
    (wet ? shake ? both : flood : tremor).setAttribute('aria-pressed', 'true');
  }
  stop();
  en.onFrame.push(dt => {
    if (!water && !shaking) return;
    elapsed += dt;
    const phases: string[] = [];
    if (shaking) {
      const after = elapsed >= 16 ? 16 : elapsed >= 9 ? 9 : 0;
      const t = elapsed - after;
      const strength = after === 16 ? .31 : after ? .55 : 1;
      const q = quake.value;
      q.z = t;
      q.w = strength * (reduced.matches ? .2 : 1);
      const { x, z } = en.rig.pose;
      const d = Math.hypot(x - q.x, z - q.y);
      const age = Math.max(0, t - d / 1400);
      if (!reduced.matches && age > 0) {
        const a = .0024 * strength * Math.min(1, age * 5) * Math.exp(-age * .65) / (1 + d / 2400);
        const camera = en.rig.cam;
        camera.rotateZ(a * Math.sin(age * 19));
        camera.rotateX(a * (.7 * Math.sin(age * 31) + .3 * Math.sin(age * 43)));
        camera.updateMatrixWorld(true);
      }
      phases.push(after ? (nl ? 'Naschok' : 'Aftershock') : tremor.textContent!);
      if (elapsed >= 24) {
        shaking = false;
        q.w = 0;
        if (!water) { stop(); status.textContent = nl ? 'Beving voorbij' : 'Shaking ended'; return; }
        phases.length = 0;
      }
    }
    if (water) {
      const rise = THREE.MathUtils.smoothstep(elapsed, 0, 35);
      const level = THREE.MathUtils.lerp(water.inland ? water.base : Math.max(0, U.uTide.value), water.base + 12, rise);
      water.rise(level);
      // counted from what the river measures today, where the city has a gauge: its reading now, and what it would read
      const g = gauge(), f = (v: number) => (nl ? v.toFixed(1).replace('.', ',') : v.toFixed(1));
      phases.push('Water +' + f(level - water.base) + ' m' + (g ? ` · ${g.name}: ${f(g.level)} → ${f(g.level + level - water.base)} ${g.unit}` : ''));
    }
    const label = phases.join(' · ');
    if (status.textContent !== label) status.textContent = label;
  });
}
