import type { Rng } from '../sim/rng';

/** Ventti, the Finnish twenty-one: face cards are worth 11 to 13, an ace 1 or 14, and the bank wins ties. */
export const deal = (rng: Rng) => 1 + Math.floor(rng() * 13);
export const face = (card: number) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[card] ?? String(card);

export function total(cards: number[]): number {
  let sum = cards.reduce((a, b) => a + b, 0);
  for (const card of cards) if (card === 1 && sum + 13 <= 21) sum += 13;
  return sum;
}

/** What comes back for a bet of one. A clean twenty-one pays extra. */
export function payout(mine: number[], bank: number[]): number {
  const [me, them] = [total(mine), total(bank)];
  if (me > 21 || (them <= 21 && them >= me)) return 0;
  return me === 21 ? 3 : 2;
}

/** The bank takes cards up to this. A drunk one doesn't know when to stop. */
export const bankStops = (drunk: boolean) => (drunk ? 19 : 16);
