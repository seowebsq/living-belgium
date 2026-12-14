import type { Pose } from '../engine/camera.ts';
import type { PastMaps } from '../live/pastmaps.ts';
import { addLayer, layer } from '../live/layers.ts';
import { h, LANG } from './dom.ts';

const words = {
  en: ['Unbury the Senne', 'Reveal the river beneath Brussels', 'The blue line shows covered sections of the present-day Senne mapped in OpenStreetMap. Gaps may be unmapped. This is not its reconstructed historic course, measured depth or live water flow.', 'Reveal the Senne', 'Hide the Senne', 'See the whole river', 'Compare the ground through time', 'Today', 'Historical maps sit beneath today’s buildings. The blue river line remains present-day data.', 'Loading river data…', 'The river data is unavailable. Try again.', 'Try again', 'Historical maps are not available yet. Reopen this view to try again.'],
  nl: ['Maak de Zenne zichtbaar', 'Ontdek de rivier onder Brussel', 'De blauwe lijn toont overdekte delen van de huidige Zenne zoals gekarteerd in OpenStreetMap. Ontbrekende stukken zijn mogelijk niet gekarteerd. Dit is geen reconstructie van de historische loop, gemeten diepte of actuele waterstroming.', 'Toon de Zenne', 'Verberg de Zenne', 'Bekijk de hele rivier', 'Vergelijk de ondergrond door de tijd', 'Vandaag', 'Historische kaarten liggen onder de gebouwen van vandaag. De blauwe rivierlijn blijft de huidige loop tonen.', 'Riviergegevens laden…', 'De riviergegevens zijn niet beschikbaar. Probeer opnieuw.', 'Opnieuw proberen', 'Historische kaarten zijn nog niet beschikbaar. Open deze weergave opnieuw om te proberen.'],
  fr: ['Révéler la Senne', 'Découvrez la rivière sous Bruxelles', 'La ligne bleue montre les sections couvertes de la Senne actuelle cartographiées dans OpenStreetMap. Les lacunes peuvent être des parties non cartographiées. Ce n’est ni une reconstitution du cours historique, ni une profondeur mesurée, ni un débit en direct.', 'Montrer la Senne', 'Masquer la Senne', 'Voir toute la rivière', 'Comparer le sol au fil du temps', 'Aujourd’hui', 'Les cartes historiques se trouvent sous les bâtiments actuels. La ligne bleue représente toujours le cours actuel.', 'Chargement de la rivière…', 'Les données de la rivière sont indisponibles. Réessayez.', 'Réessayer', 'Les cartes historiques ne sont pas encore disponibles. Rouvrez cette vue pour réessayer.'],
};
const w = words[LANG as keyof typeof words] ?? words.en;
export const senneTitle = w[0];
const estimateWords = {
  en: { show: 'Show estimated connections', mapped: 'Blue solid · mapped covered river', guessed: 'Green dashed · estimated connection', explanation: 'Green dashes are straight-line guesses between nearby mapped ends, at most 600 m apart, that point toward each other. They may cross open-air stretches. They are not verified river routes, tunnels or historical reconstructions. Larger or poorly aligned gaps remain open.', none: 'No estimated connections are available in this river dataset.' },
  nl: { show: 'Toon geschatte verbindingen', mapped: 'Blauw doorgetrokken · gekarteerde overdekte rivier', guessed: 'Groen gestreept · geschatte verbinding', explanation: 'Groene streepjes zijn rechte, geschatte verbindingen tussen gekarteerde uiteinden die naar elkaar wijzen en hoogstens 600 m uit elkaar liggen. Ze kunnen open rivierdelen overbruggen. Het zijn geen bevestigde rivierlopen, tunnels of historische reconstructies. Grotere gaten of slecht aansluitende delen blijven open.', none: 'Deze riviergegevens bevatten geen geschatte verbindingen.' },
  fr: { show: 'Afficher les raccords estimés', mapped: 'Bleu continu · rivière couverte cartographiée', guessed: 'Vert pointillé · raccord estimé', explanation: 'Les tirets verts sont des raccords hypothétiques en ligne droite entre des extrémités cartographiées orientées l’une vers l’autre et distantes de 600 m au maximum. Ils peuvent traverser des tronçons à ciel ouvert. Ce ne sont ni des tracés vérifiés, ni des tunnels confirmés, ni des reconstitutions historiques. Les lacunes plus grandes ou mal alignées restent ouvertes.', none: 'Ces données ne contiennent aucun raccord estimé.' },
};
const ew = estimateWords[LANG as keyof typeof estimateWords] ?? estimateWords.en;

/** Derive the view from the actual mapped geometry; reject empty or malformed extracts. */
export function riverView(data: unknown): Partial<Pose> | null {
  const lines = (data as { lines?: unknown })?.lines;
  if (!Array.isArray(lines) || !lines.length) return null;
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const line of lines) {
    if (!Array.isArray(line) || line.length < 4 || line.length % 2 || !line.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    for (let i = 0; i < line.length; i += 2) { west = Math.min(west, line[i]); east = Math.max(east, line[i]); south = Math.min(south, line[i + 1]); north = Math.max(north, line[i + 1]); }
  }
  return { x: (west + east) / 2, z: -(south + north) / 2, dist: Math.max(1800, Math.hypot(east - west, north - south) * 1.5), tilt: 25, az: 0 };
}

export async function renderSenne(host: HTMLElement, hooks: { past?: PastMaps; sync: () => void; fly: (p: Partial<Pose>) => void; pastChanged: () => void }) {
  const body = h('div', { class: 'senne-view' }, h('div', { class: 'dh' }, h('h2', {}, w[0])), h('p', {}, w[1]), h('p', { class: 'quiet' }, w[2]));
  const status = h('p', { role: 'status' }, w[9]); body.append(status); host.replaceChildren(body);
  try {
    const r = await fetch('/city/o/senne.json', { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('river unavailable');
    const data = await r.json();
    const pose = riverView(data); if (!pose) throw new Error('empty river');
    if (!body.isConnected) return;
    addLayer({ id: 'o:senne', name: 'Senne / Zenne', group: 'Under the city', on: false, icon: 'wave', color: '#5cc8ff', far: 99, overlay: 'senne' });
    const river = layer('o:senne');
    const guesses = h('input', { type: 'checkbox', checked: river.estimates !== false, disabled: !river.on, onchange: () => { river.estimates = guesses.checked; hooks.sync(); } });
    const reveal = h('button', { 'aria-pressed': String(river.on), onclick: () => { river.on = !river.on; guesses.disabled = !river.on; hooks.sync(); reveal.textContent = river.on ? w[4] : w[3]; reveal.setAttribute('aria-pressed', String(river.on)); if (river.on) hooks.fly(pose); } }, river.on ? w[4] : w[3]);
    status.remove();
    body.append(h('div', { class: 'chips' }, reveal, h('button', { onclick: () => hooks.fly(pose) }, w[5])), h('p', { class: 'senne-legend mapped' }, ew.mapped));
    if (riverView({ lines: data.estimatedLines })) body.append(h('p', { class: 'senne-legend estimated' }, ew.guessed), h('label', { class: 'senne-estimates' }, guesses, ew.show), h('p', { class: 'quiet' }, ew.explanation));
    else body.append(h('p', { class: 'quiet' }, ew.none));
    body.append(h('h3', {}, w[6]));
    const past = hooks.past;
    if (past?.maps.length) {
      body.append(h('select', { 'aria-label': w[6], onchange: (e: Event) => { past.show((e.target as HTMLSelectElement).value || null); hooks.pastChanged(); } }, h('option', { value: '', selected: !past.current }, w[7]), ...past.at(pose.x!, pose.z!).map((m) => h('option', { value: m.id, selected: m.id === past.current?.id }, m.name))));
    } else body.append(h('p', { class: 'quiet' }, w[12]));
    body.append(h('p', { class: 'quiet' }, w[8]), h('p', { class: 'quiet' }, h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer' }, '© OpenStreetMap contributors · ODbL')));
  } catch {
    if (!body.isConnected) return;
    status.textContent = w[10]; body.append(h('button', { onclick: () => void renderSenne(host, hooks) }, w[11]));
  }
}
