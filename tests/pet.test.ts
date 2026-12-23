import { describe, expect, it } from 'vitest';
import * as C from '../src/sim/config';
import { act, advance, isAlive, minutesToNextStage, newEgg, rewardPlay, type Pet } from '../src/sim/pet';

const H = 60 * C.MINUTE;
const D = 24 * H;
const START = 9 * H; // 09:00 UTC on day zero
const hour = (ms: number) => Math.floor(ms / H) % 24;
const adv = (p: Pet, ms: number) => advance(p, p.lastTick + ms, hour);
/** Hatched, and growing at exactly the average pace. */
const hatch = (seed = 1): Pet => ({ ...adv(newEgg(START, seed), C.EGG_MINUTES * C.MINUTE), pace: 1 });
const ok = (p: Pet, a: Parameters<typeof act>[1]) => {
  const r = act(p, a);
  expect(r.refused).toBeNull();
  return r.pet;
};

/** Looks in every `hours` hours and does whatever is needed. */
function raise(hours: number, seed: number, until = 12 * D): Pet[] {
  const seen: Pet[] = [];
  let p = newEgg(START, seed);
  while (p.stage !== 'dead' && p.lastTick < START + until) {
    p = adv(p, hours * H);
    if (p.tantrum > 0) p = act(p, 'scold').pet;
    for (const a of ['clean', 'medicine', 'meal', 'meal'] as const) p = act(p, a).pet;
    for (let i = 0; i < 3 && p.happy < 80; i++) {
      const r = act(p, 'play');
      if (!r.refused) p = rewardPlay(r.pet, true);
    }
    if (p.energy < 40 && p.sleep === 'awake') p = act(p, 'sleep').pet;
    seen.push(p);
  }
  return seen;
}

describe('time', () => {
  it('gives the same result in one jump as in many small steps', () => {
    const start = hatch();
    let stepped = start;
    for (let t = start.lastTick; t <= start.lastTick + 30 * H; t += 7_000) stepped = advance(stepped, t, hour);
    expect(stepped).toEqual(advance(start, stepped.lastTick, hour));
  });

  it('does not mutate its input', () => {
    const p = Object.freeze(hatch());
    expect(adv(p, 5 * H)).not.toBe(p);
  });

  it('keeps going if the clock moves backwards', () => {
    const p = advance(hatch(), START - 5 * D, hour);
    expect(isAlive(p)).toBe(true);
    expect(adv(p, H).ageMinutes).toBe(p.ageMinutes + 60);
  });
});

describe('life cycle', () => {
  it('hatches, then grows through every stage on schedule', () => {
    expect(adv(newEgg(START, 1), 4 * C.MINUTE).stage).toBe('egg');
    expect(hatch().stage).toBe('baby');
    const stages = new Set(raise(2, 1).map((p) => p.stage));
    expect([...stages]).toEqual(['baby', 'child', 'teen', 'adult', 'dead']);
  });

  it.each([1, 2, 3, 4, 5])('good care gives the good form and a long life (seed %i)', (seed) => {
    const end = raise(3, seed).at(-1)!;
    expect(end).toMatchObject({ stage: 'dead', causeOfDeath: 'age' });
    expect(['good', 'sporty', 'round']).toContain(end.form);
    expect(end.ageMinutes).toBeGreaterThan(9 * C.DAY);
    expect(end.ageMinutes).toBeLessThanOrEqual(10 * C.DAY);
  });

  it.each(['egg', 'baby', 'child', 'teen'] as const)('predicts exactly when a %s grows', (stage) => {
    const ages = { egg: 0, baby: 7, child: 3 * C.HOUR, teen: 2.5 * C.DAY };
    const p: Pet = { ...newEgg(START, 1), stage, ageMinutes: ages[stage] };
    const left = minutesToNextStage(p)!;
    expect(adv(p, (left - 1) * C.MINUTE).stage).toBe(stage);
    expect(adv(p, left * C.MINUTE).stage).not.toBe(stage);
    expect(minutesToNextStage({ ...p, stage: 'adult' })).toBeNull();
  });

  it('varies growth a little between pets, but not lifespan', () => {
    const eggs = Array.from({ length: 200 }, (_, seed) => newEgg(START, seed));
    const paces = eggs.map((p) => p.pace);
    expect(Math.min(...paces)).toBeGreaterThanOrEqual(0.9);
    expect(Math.max(...paces)).toBeLessThanOrEqual(1.1);
    expect(Math.max(...paces) - Math.min(...paces)).toBeGreaterThan(0.15);

    const old: Pet = { ...hatch(), stage: 'adult', form: 'ok', careMinutes: 1e6, careTotal: 5e7, ageMinutes: 8 * C.DAY };
    const deathAge = (pace: number) => adv({ ...old, pace }, 2 * D).ageMinutes;
    expect(deathAge(0.9)).toBe(deathAge(1.1));
  });

  it('every adult form is reachable', () => {
    const teen: Pet = { ...hatch(), stage: 'teen', ageMinutes: C.ADULT_AT - 1, careMinutes: 1e6, discipline: 100 };
    const formAt = (care: number) => adv({ ...teen, careTotal: care * 1e6 }, C.MINUTE).form;
    expect([90, 50, 20].map(formAt)).toEqual(['good', 'ok', 'bad']);
    const special = (care: number, extra: Partial<Pet>) =>
      adv({ ...teen, careTotal: care * 1e6, ...extra }, C.MINUTE).form;
    expect(special(90, { wins: C.SPORTY_WINS })).toBe('sporty');
    expect(special(90, { discipline: 0 })).toBe('rebel');
    expect(special(50, { snacks: C.ROUND_SNACKS })).toBe('round');
    expect(special(20, { wins: 99, snacks: 99 })).toBe('bad');
  });
});

describe('discipline', () => {
  const child: Pet = { ...hatch(), stage: 'child', ageMinutes: C.CHILD_AT, hunger: 90, happy: 90 };
  const fussy: Pet = { ...child, tantrum: 60, discipline: 30 };

  it('every teen form is reachable', () => {
    const formAt = (care: number, discipline: number) =>
      adv({ ...child, ageMinutes: C.TEEN_AT - 1, careMinutes: 1e6, careTotal: care * 1e6, discipline }, C.MINUTE).teenForm;
    expect([formAt(80, 60), formAt(80, 0), formAt(20, 100)]).toEqual(['tidy', 'wild', 'gloomy']);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('checking in every 3 hours is enough to teach manners (seed %i)', (seed) => {
    const teen = raise(3, seed, 3 * D).at(-1)!;
    expect(teen).toMatchObject({ stage: 'teen', teenForm: 'tidy' });
  });

  it('scolding teaches only during a tantrum', () => {
    expect(ok(fussy, 'scold')).toMatchObject({ tantrum: 0, discipline: 50 });
    const unfair = ok(child, 'scold');
    expect(unfair.discipline).toBe(0);
    expect(unfair.happy).toBe(75);
    expect(act({ ...child, stage: 'baby' }, 'scold').refused).toBe('TOO YOUNG');
  });

  it('a snack ends a tantrum but spoils the pet', () => {
    expect(ok(fussy, 'snack')).toMatchObject({ tantrum: 0, discipline: 20 });
    expect(ok({ ...fussy, tantrum: 0 }, 'snack').discipline).toBe(30);
    expect(act(fussy, 'play').refused).toBe('TOO GRUMPY');
  });

  it('a real problem, sleep or time ends a tantrum', () => {
    expect(adv({ ...fussy, sick: true }, C.MINUTE).tantrum).toBe(0);
    expect(ok({ ...fussy, energy: 50 }, 'sleep').tantrum).toBe(0);
    expect(adv(fussy, 5 * C.MINUTE).tantrum).toBe(55);
  });
});

describe('neglect', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('two days away are survivable, a long absence is not (seed %i)', (seed) => {
    const p = hatch(seed);
    expect(isAlive(adv(p, 2 * D))).toBe(true);
    expect(adv(p, 5 * D)).toMatchObject({ stage: 'dead', causeOfDeath: 'neglect' });
  });

  it('a dead pet stays dead', () => {
    const dead = adv(hatch(), 6 * D);
    expect(adv(dead, D).ageMinutes).toBe(dead.ageMinutes);
    expect(act(dead, 'meal').refused).toBeTruthy();
  });
});

describe('night', () => {
  const evening = () => adv(hatch(), 13 * H + 30 * C.MINUTE);

  it('pauses needs while asleep and wakes in the morning', () => {
    const p = evening();
    expect(p.sleep).toBe('night');
    const later = adv({ ...p, sick: true }, 6 * H);
    expect(later).toMatchObject({ hunger: p.hunger, happy: p.happy, health: p.health, hygiene: p.hygiene });
    expect(adv(p, 12 * H).sleep).toBe('awake');
  });

  it('can be woken for a while, then drops off again', () => {
    const woken = ok(evening(), 'sleep');
    expect(adv(woken, 20 * C.MINUTE).sleep).toBe('awake');
    expect(adv(woken, 40 * C.MINUTE).sleep).toBe('night');
  });

  it('a pet hatched at night stays up long enough to meet you', () => {
    const p = adv(newEgg(23 * H, 1), 10 * C.MINUTE);
    expect(p).toMatchObject({ stage: 'baby', sleep: 'awake' });
  });
});

describe('actions', () => {
  it('feeds until full', () => {
    const p = { ...hatch(), hunger: 10 };
    expect(ok(p, 'meal').hunger).toBe(45);
    expect(act({ ...p, hunger: 95 }, 'meal').refused).toBe('NOT HUNGRY');
  });

  it('snacks please but never raise or destroy health', () => {
    const p = { ...hatch(), hunger: 10 };
    expect(ok({ ...p, health: 50 }, 'snack').health).toBe(46);
    expect(ok({ ...p, health: 5 }, 'snack').health).toBe(5);
  });

  it('cleans and cures', () => {
    expect(ok({ ...hatch(), poops: 3, hygiene: 5 }, 'clean')).toMatchObject({ poops: 0, hygiene: 100 });
    expect(ok({ ...hatch(), sick: true }, 'medicine').sick).toBe(false);
    expect(act(hatch(), 'medicine').refused).toBe('NOT SICK');
  });

  it('naps until rested', () => {
    const p = ok({ ...hatch(), energy: 30 }, 'sleep');
    expect(act(p, 'meal').refused).toBe('ASLEEP');
    expect(adv(p, 3 * H).sleep).toBe('awake');
  });

  it('refuses to play when sick, tired, hungry or asleep', () => {
    const p = hatch();
    expect(act({ ...p, sick: true }, 'play').refused).toBe('TOO SICK');
    expect(act({ ...p, energy: 5 }, 'play').refused).toBe('TOO TIRED');
    expect(act({ ...p, hunger: 5 }, 'play').refused).toBe('TOO HUNGRY');
    expect(act({ ...p, sleep: 'nap' }, 'play').refused).toBe('ASLEEP');
  });

  it('counts wins and snacks', () => {
    expect(rewardPlay(hatch(), true).wins).toBe(1);
    expect(rewardPlay(hatch(), false).wins).toBe(0);
    expect(ok(hatch(), 'snack').snacks).toBe(1);
  });

  it('winning pleases more than losing', () => {
    const p = { ...hatch(), happy: 20 };
    expect(rewardPlay(p, true).happy).toBeGreaterThan(rewardPlay(p, false).happy);
  });
});
