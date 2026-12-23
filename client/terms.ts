// Game words that explain themselves. markTerms() underlines them; hovering one shows its entry.
type Entry = [words: RegExp, title: string, text: string];
const TERMS: Record<string, Entry> = {
  ritual: [/Rituals? of Annihilation|Rituals?/, 'Ritual of Annihilation', 'Once in each Doom phase you may pay the current cost in Power. You gain 1 Doom for each Gate you control, and 1 Elder Sign for each of your own Great Old Ones in play. Every Ritual makes the next one dearer.'],
  goo: [/Great Old Ones?/, 'Great Old One', 'The giants of the game. Each wakes in its own way and cannot be Captured. Yours guard your Cultists, win Battles and earn Elder Signs at your Rituals.'],
  elder: [/Elder Signs?/, 'Elder Sign', 'Hidden Doom, worth 1, 2 or 3. Only the owner knows the value. Reveal yours at any time to add them to your Doom.'],
  book: [/Spellbooks?/, 'Spellbook', 'A lasting power for your faction. Meet one of your six requirements to take any one you like. With all six you can win, and your Battles become Unlimited.'],
  unlimited: [/Unlimited(?: Battles?)?/, 'Unlimited Battle', 'With all six Spellbooks, Battle no longer uses up your one Action. Fight as many Battles as you like in your turn, before or after your Action. Each still costs 1 Power, and you can only fight once in each Area.'],
  first: [/First Player/, 'First Player', 'Goes first this turn and picks the direction of play. It is whoever has the most Power after Gather Power.'],
  death: [/Instant Death/, 'Instant Death', 'The last space of the Ritual track. Once a Ritual is performed there, the game ends after that Doom phase.'],
  gate: [/Gates?/, 'Gate', 'Controlled by a Cultist standing on it. Each one gives you 2 Power and 1 Doom every turn, and lets you Summon Monsters there. If its Cultist leaves or dies, another of your Cultists in the Area can take it over.'],
  doom: [/Doom/, 'Doom', 'Victory points. When anyone reaches 30 the game ends after the Doom phase, and the most Doom wins, among the players who own all six Spellbooks.'],
  power: [/Power/, 'Power', 'What you spend on everything. At 0 Power you are out until the next turn. Each turn you gain 1 per Cultist on the map, 2 per Gate you control, 1 per abandoned Gate and 1 per captive.'],
  capture: [/Captur(?:es?|ed|ing)/, 'Capture', 'Always costs 1 Power, with no dice. Your Monster takes an enemy Cultist that shares its Area, unless an enemy Monster or Great Old One is there to protect it. Your Great Old One ignores Monsters: only another Great Old One can stop it.'],
  cultist: [/Cultists?/, 'Cultist', 'Your workers. Each earns 1 Power a turn while on the map, and only they can build and hold Gates. They have no Combat and need protection.'],
  monster: [/Monsters?/, 'Monster', 'Summoned at a Gate you control. Monsters fight, guard your Cultists and Capture unprotected enemy ones.'],
  kill: [/Kill(?:s|ed)?/, 'Kill', 'A Combat die of 6. The Unit is eliminated and goes back to its owner\'s Pool. The owner chooses who.'],
  pain: [/Pain(?:s|ed)?/, 'Pain', 'A Combat die of 4 or 5. The Unit survives but must retreat to an adjacent Area with none of the enemy\'s Units. The owner chooses who.'],
  combat: [/Combat/, 'Combat', 'How many dice a Unit rolls in Battle. A 6 is a Kill, 4 or 5 is a Pain, 1 to 3 misses.'],
  pool: [/Pool/, 'Pool', 'Your Units that are not on the map. Bring them back by Recruiting, Summoning or Awakening.'],
  retreat: [/[Rr]etreat(?:s|ed|ing)?/, 'Retreat', 'Pained Units move to an adjacent Area that holds none of the enemy\'s Units. If there is no such Area, one of them dies and the others stay.'],
};
const WORDS = Object.entries(TERMS).map(([k, [r]]) => `(?<${k}>${r.source})`), any = (first: string[]) => new RegExp(`\\b(?:${[...first, ...WORDS].join('|')})\\b`, 'g'), ANY = any([]);
/** Units that explain themselves too: how each is named in the rules, and the entry it opens. Longer names go first, so that a Spawn of Yog-Sothoth is not taken for Yog-Sothoth. */
export interface UnitWord { words: string; term: string }
export const termHtml = (k: string) => (TERMS[k] ? `<h4>${TERMS[k][1]}</h4><p>${TERMS[k][2]}</p>` : '');

/** Underline each game word once per paragraph, and the names of these units. */
export function markTerms(root: HTMLElement, units: UnitWord[] = []) {
  const words = units.length ? any(units.map((u, i) => `(?<unit${i}>${u.words})`)) : ANY;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n: Text) => (n.parentElement!.closest('.kw, a, h1, h2, h3, h4, button:not(.bookCard), select, .noTerms, .chip, .dhd, header') || !/[A-Za-z]/.test(n.data) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) } as unknown as NodeFilter);
  const nodes: Text[] = []; while (walk.nextNode()) nodes.push(walk.currentNode as Text);
  const done = new Map<Element, Set<string>>();
  for (const n of nodes) {
    const block = n.parentElement!.closest('p, li, td, .db, .bookCard, .say') ?? n.parentElement!, seen = done.get(block) ?? done.set(block, new Set()).get(block)!;
    const out = document.createDocumentFragment(); let at = 0, hit = false;
    for (const m of n.data.matchAll(words)) {
      const k = Object.keys(m.groups!).find((x) => m.groups![x])!; if (seen.has(k)) continue; seen.add(k); hit = true;
      out.append(n.data.slice(at, m.index)); const w = document.createElement('span'); w.className = 'kw'; w.dataset.term = k.startsWith('unit') ? units[+k.slice(4)].term : k; w.textContent = m[0]; out.append(w); at = m.index + m[0].length;
    }
    if (hit) { out.append(n.data.slice(at)); n.replaceWith(out); }
  }
}
