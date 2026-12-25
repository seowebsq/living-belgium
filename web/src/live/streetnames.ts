/**
 * Who or what a street is named after, where the city baked it (tools/bake/streetnames.py): /city/names/streets.json,
 * { streets: { street name: [Wikidata id, ...] }, items: { id: { n: names by language, d: a line about it by language,
 * g: 'f' | 'm' | '', y: [born, died], w: Wikipedia articles by language } } }. Read once, when a street's card first opens.
 */
export interface Namesake { n: Record<string, string>; d?: Record<string, string>; g?: string; y?: [number | null, number | null]; w?: Record<string, string> }
interface Names { streets: Record<string, string[]>; items: Record<string, Namesake> }
let all: Promise<Names | null> | undefined;

/** The text in the visitor's language, else English, else whichever there is. */
export const inLang = (o: Record<string, string> | undefined, lang: string) => o?.[lang || 'en'] ?? o?.en ?? Object.values(o ?? {})[0] ?? '';
/** "1850–1920", "° 1950", or nothing; a year before our era is written with BC. */
export function years(y: Namesake['y']): string { const f = (v: number) => (v < 0 ? `${-v} BC` : String(v)); return !y ? '' : y[0] != null && y[1] != null ? `${f(y[0])}–${f(y[1])}` : y[0] != null ? `° ${f(y[0])}` : y[1] != null ? `† ${f(y[1])}` : ''; }
/** What follows the name on the card: the years of a life unless the line about it already gives them, then that line. */
export function story(i: Namesake, lang: string): string { const d = inLang(i.d, lang), y = i.y?.[0] != null && d.includes(String(Math.abs(i.y[0]))) ? '' : years(i.y); return (y ? ` (${y})` : '') + (d ? `, ${d}` : '') + '. '; }
export const namesakesIn = (d: Names | null, street: string): Namesake[] => (d?.streets?.[street] ?? []).map((q) => d!.items?.[q]).filter((i) => i?.n);
export async function namesakes(street: string): Promise<Namesake[]> {
  all ??= fetch('/city/names/streets.json', { priority: 'low' }).then((r) => (r.ok ? (r.json() as Promise<Names>) : null), () => null);
  return namesakesIn(await all, street);
}
