/**
 * Phase 17 (devlog/Phase_17_Guides/Plan.md): what the coach says and when.
 * Pure, no three.js, node-tested. One card at a time:
 *
 * - **basics** (a first game): walk, aim, cast, then fight. Each waits for you
 *   to really do it; the first wave waits for the first three.
 * - **hints**: shown once each, the first time they matter. A warning (a
 *   higher `rank`) takes the place of a calmer card, which comes back later.
 *
 * A card ends when `done` is true, or after `time` seconds. Seen cards are
 * remembered on the device (CoachSystem), so each is shown once. A card that
 * asks you to do something and runs out of time undone is not remembered: it
 * comes back once in each later game until you do it (owner 2026-12-18: fires,
 * runes and charging were shown once, missed, and never again).
 */

/** What the rules look at each frame. CoachSystem fills one of these (no allocation). */
export const newFacts = () => ({
  /** Metres walked, spells cast, kills since load. */
  walked: 0, casts: 0, kills: 0,
  aiming: false,
  wave: 0, onBreak: true,
  /** Before the first wave (whatever its number, `GAME.startWave`), and in it. */
  before: true, first: true,
  /** Health, 0..1. */
  health: 1,
  /** The highest ice level you have. */
  iceLevel: 1,
  /** Counts since load: presses while cooling down, refused casts, backfires, freezes. */
  notReady: 0, rejects: 0, backfires: 0, freezes: 0,
  /** A bruiser winding up, a stalker's landing mark, the boss's attack (0 none, 1 slam, 2 bolts, 3 charge). */
  bruiserSwing: false, stalkerMark: false, bossAttack: 0,
  /** `firePuzzle.state`, braziers frozen, `iceCore.state`, Deep Frost. */
  altar: 'sealed', fires: 0, core: 'pillar', deepFrost: false,
  /** Phase 18, counts since load: crystals blown up, runes woken. */
  crystalBlasts: 0, runeArms: 0,
  /** Runes awake now. */
  runesAwake: 0,
  /** Counts since load: casts let go at full charge (not overcharged), runes woken by a crystal blast, crystals regrown, runes set off, frozen fires that came back. */
  fullCasts: 0, chargedCasts: 0, chains: 0, regrows: 0, novas: 0, thaws: 0,
  /** In the headset (not the browser game); the damage numbers are on. */
  vr: true, numbers: true,
  /** One is alive now. */
  bruiser: false, stalker: false, boss: false,
  /** Since load: dashes, attacks dodged with one, times you were hurt. */
  dashes: 0, dodges: 0, hurts: 0,
});

/** The first level whose ice is pillars (same as `FIRE_PUZZLE.pillarLevel`; a test checks it). */
export const PILLAR_LEVEL = 5;

/** The first level that can be laid across as a fence (same as `ICE_WALL.acrossFrom`; a test checks it). */
export const FENCE_LEVEL = 6;

/** Between two calm cards (s). A warning doesn't wait. */
export const GAP = 0.7;
/** A card shown at least this long counts as seen if a warning replaces it. */
export const READ_TIME = 4;
/** A finished card stays this long, ticked (s). */
export const DONE_TIME = 0.7;
/** No card ends before this (s), so it never just flickers. */
export const MIN_TIME = 0.8;

/** A warning stays at least this long (s) before a newer one may take its place. */
export const WARN_TIME = 1;

// The lesson comes before goals and tips: the first wave is waiting for it.
const TIP = 1, GOAL = 2, LESSON = 3, HEALTH = 4, WARN = 5;

/**
 * `body` is one text, or one per way of playing (`vr`, `desk`, `touch`).
 * `hold`: the first wave waits for this card. `f0` = the facts when it was shown.
 * `when` also gets `b`, the facts when the game (or a replay) began, so a tip is
 * never about something from before. `only`: the card goes away, unseen, when
 * `when` stops being true (you lost the core, a new game). `again`: it asks
 * you to do something; if it runs out undone it comes back next game.
 */
export const CARDS = Object.freeze([
  // The basics, in order.
  {
    id: 'walk', rank: LESSON, time: 20, hold: true, title: 'Move',
    body: { vr: 'Push the left stick to walk.', desk: 'Click to look around. Walk with W A S D.', touch: 'Walk with your left thumb. Swipe on the right to look.' },
    when: (f) => f.before, done: (f, f0) => f.walked - f0.walked > 1.5,
  },
  {
    id: 'aim', rank: LESSON, time: 20, hold: true, title: 'Aim',
    body: { vr: 'Point your right hand and hold the trigger.', desk: 'Hold the left mouse button to aim.', touch: 'Hold the Cast button to aim.' },
    when: (f) => f.before, done: (f, f0) => f.aiming || f.casts > f0.casts,
  },
  {
    id: 'cast', rank: LESSON, time: 20, hold: true, title: 'Cast',
    body: { vr: 'Let go of the trigger to fire your ice.', desk: 'Let go of the button to fire your ice.', touch: 'Let go of Cast to fire your ice.' },
    when: (f) => f.before, done: (f, f0) => f.casts > f0.casts,
  },
  {
    id: 'fight', rank: LESSON, time: 15, title: 'Here they come',
    body: 'Imps walk in through the four gates. Hit them with ice, and keep moving so they can\'t surround you.',
    when: (f) => f.first && !f.onBreak, done: (f, f0) => f.kills > f0.kills,
  },

  // Warnings: short, because you have to move now.
  { id: 'bruiser', rank: WARN, time: 3.5, title: 'Big swing!', body: 'Arms up means a heavy hit. Step back, or dash as it lands.', when: (f) => f.bruiserSwing },
  { id: 'stalker', rank: WARN, time: 3.5, title: 'It\'s leaping at you!', body: 'Move off the mark on the floor, or dash as it lands.', when: (f) => f.stalkerMark },
  { id: 'bossSlam', rank: WARN, time: 3.5, title: 'Boss slam!', body: 'Get out of the ring before it fills. A dash gets you clear.', when: (f) => f.bossAttack === 1 },
  { id: 'bossBolts', rank: WARN, time: 3.5, title: 'Boss bolts!', body: 'Move sideways to dodge them.', when: (f) => f.bossAttack === 2 },
  { id: 'bossCharge', rank: WARN, time: 3.5, title: 'Boss charge!', body: 'Step sideways out of the lane.', when: (f) => f.bossAttack === 3 },

  {
    id: 'lowHealth', rank: HEALTH, time: 6, title: 'Low health',
    body: 'Back away and keep moving. Clearing the wave gives some health back.',
    when: (f) => f.health > 0 && f.health < 0.35,
  },

  // Goals: how you get stronger.
  {
    id: 'claim', again: true, rank: GOAL, time: 15, title: 'Your crystal is ready',
    body: { vr: 'Go to the altar in the centre. Reach for the crystal and hold the grip to crush it.', desk: 'Go to the altar in the centre and hold F.', touch: 'Go to the altar in the centre and hold Claim.' },
    only: true, when: (f) => f.altar === 'ready', done: (f) => f.altar === 'spent',
  },
  {
    id: 'charge', again: true, rank: GOAL, time: 12, title: 'Stronger ice unlocked',
    body: { vr: 'Hold the trigger longer to charge it. The ring on your hand fills.', desk: 'Hold the mouse button longer to charge a stronger cast.', touch: 'Hold Cast longer to charge a stronger cast.' },
    when: (f) => f.iceLevel >= 2, done: (f, f0) => f.chargedCasts > f0.chargedCasts,
  },
  {
    id: 'altarOpen', rank: GOAL, time: 8, title: 'The altar is open',
    body: 'Clear this wave and its crystal is yours.',
    only: true, when: (f) => f.altar === 'open', done: (f) => f.altar === 'ready',
  },
  {
    id: 'carry', again: true, rank: GOAL, time: 12, title: 'You have the ice core',
    body: 'Take it to the altar in the centre. The enemies will rush you.',
    only: true, when: (f) => f.core === 'carried', done: (f) => f.core === 'placed',
  },
  {
    id: 'core', again: true, rank: GOAL, time: 14, title: 'The altar is empty',
    body: {
      vr: 'It needs the ice core under the beam of light. Cast an ice line over the floor mark there, climb up and grab it.',
      desk: 'It needs the ice core under the beam of light. Cast an ice line over the floor mark there, climb up and press F.',
      touch: 'It needs the ice core under the beam of light. Cast an ice line over the floor mark there, climb up and press Claim.',
    },
    only: true, when: (f) => f.altar === 'empty' && f.core === 'pillar', done: (f) => f.core !== 'pillar',
  },
  {
    id: 'firstFire', rank: GOAL, time: 8, title: 'One fire is out',
    body: 'Freeze all four before they light again.',
    when: (f) => f.altar === 'sealed' && f.fires > 0 && f.fires < 4, done: (f) => f.altar !== 'sealed',
  },
  {
    id: 'fires', again: true, rank: GOAL, time: 12, title: 'Want stronger ice?',
    body: 'Four fires seal the altar. Shoot ice at them to put them all out.',
    // Between waves, and in a fight from the second wave on (the breaks are short).
    when: (f) => f.wave > 0 && (f.onBreak || !f.first) && f.altar === 'sealed' && f.iceLevel < PILLAR_LEVEL, done: (f, f0) => f.fires > f0.fires,
  },
  {
    id: 'deepFrost', rank: GOAL, time: 7, title: 'Deep Frost!',
    body: 'Both puzzles in one wave: your ice hits harder and freezes longer.',
    when: (f) => f.deepFrost,
  },

  // Tips: after something went wrong, or a trick worth knowing.
  {
    id: 'backfire', rank: TIP, time: 8, title: 'Held too long',
    body: 'Let go while the ring flashes red for extra damage. Any later and it bursts in your hand.',
    when: (f, b) => f.backfires > b.backfires,
  },
  {
    id: 'shatter', rank: TIP, time: 8, title: 'Frozen!',
    body: 'Hit a frozen enemy with a quick, uncharged shot to shatter it.',
    when: (f, b) => f.freezes > b.freezes,
  },
  // Phase 18: the arena's own weapons. The crystal tip waits for the second wave (the first is the lesson).
  {
    id: 'crystal', again: true, rank: TIP, time: 9, title: 'Purple crystals',
    body: 'They grow on the outer pillars. Hit one with ice and it blows up, hurting every enemy near it.',
    when: (f, b) => !f.first && !f.onBreak && f.crystalBlasts === b.crystalBlasts,
    done: (f, f0) => f.crystalBlasts > f0.crystalBlasts,
  },
  {
    id: 'runeHow', again: true, rank: TIP, time: 9, title: 'Floor runes',
    body: 'A rune tile lies in each gate lane. Shoot ice at one to wake it. The next enemy to step on it sets it off.',
    when: (f, b) => !f.first && !f.onBreak && f.runeArms === b.runeArms,
    done: (f, f0) => f.runeArms > f0.runeArms,
  },
  {
    id: 'rune', rank: TIP, time: 8, title: 'The rune is awake',
    body: 'The next enemy to step on it sets it off. Ice on a floor rune wakes it.',
    // Only while one is still awake (review 2026-12-18: a rune woken under an
    // enemy goes off at once, and the card then said it was awake).
    when: (f, b) => f.runeArms > b.runeArms && f.runesAwake > 0,
    done: (f) => f.runesAwake === 0,
  },
  // The dash (owner 2026-12-18), once the first fight is under way.
  {
    id: 'dash', again: true, rank: TIP, time: 12, title: 'Dash',
    body: { vr: 'Click the left stick in to dash the way you push it. The orange arc holds two dashes.', desk: 'Press Shift to dash the way you are walking. The orange bar holds two dashes.', touch: 'Tap Dash to dash the way you are walking. The orange bar holds two dashes.' },
    when: (f) => !f.before && !f.onBreak && f.kills > 0, done: (f, f0) => f.dashes > f0.dashes,
  },
  {
    id: 'dodge', again: true, rank: TIP, time: 10, title: 'Dodge with the dash',
    body: 'Dash just as an attack lands and it misses you. A dodge gives the dash back and powers up your next ice.',
    when: (f, b) => f.dashes > 0 && f.hurts > b.hurts, done: (f, f0) => f.dodges > f0.dodges,
  },
  {
    id: 'dodged', rank: TIP, time: 7, title: 'Dodged!',
    body: 'Your dash came back, and your next ice cast hits harder. Use it within a few seconds.',
    when: (f, b) => f.dodges > b.dodges,
  },
  // Owner 2026-12-18: the things nothing explained.
  {
    id: 'pillars', again: true, rank: GOAL, time: 12, title: 'Pillar ice unlocked',
    body: 'Charge all the way: the ice bursts out of the floor where the arrow points, not from your hand.',
    when: (f) => f.iceLevel >= PILLAR_LEVEL, done: (f, f0) => f.fullCasts > f0.fullCasts,
  },
  {
    id: 'fence', rank: GOAL, time: 12, title: 'Ice wall',
    body: 'Twist your wrist as you aim a full charge: the ice goes across as a wall that blocks enemies.',
    when: (f) => f.vr && f.iceLevel >= FENCE_LEVEL,
  },
  {
    id: 'deepFrostHow', rank: GOAL, time: 12, title: 'Deep Frost',
    body: 'Put out the four fires and place the ice core in one wave, then claim the crystal. Your ice hits harder.',
    when: (f) => f.iceLevel >= PILLAR_LEVEL && f.wave > 0 && f.onBreak && !f.deepFrost,
  },
  {
    id: 'boss', rank: GOAL, time: 9, title: 'The boss',
    body: 'One comes every third wave. Dodge its glowing attacks. Crystals and runes hurt it too.',
    when: (f) => f.boss,
  },
  {
    id: 'newBruiser', rank: TIP, time: 7, title: 'New enemy: bruiser',
    body: 'Big and slow, and it smashes through ice. Step back when its arms go up.',
    when: (f) => f.bruiser,
  },
  {
    id: 'newStalker', rank: TIP, time: 7, title: 'New enemy: stalker',
    body: 'Thin and fast, and it leaps at you. Step off its mark on the floor. Ice freezes it longest.',
    when: (f) => f.stalker,
  },
  {
    id: 'overcharge', rank: TIP, time: 9, title: 'Fully charged',
    body: 'Next time hold a moment longer. When the ring flashes red, let go for extra damage. Too long and it bursts.',
    when: (f, b) => f.fullCasts > b.fullCasts,
  },
  {
    id: 'chain', rank: TIP, time: 8, title: 'Chain!',
    body: 'A crystal blast wakes the rune beside it. Lure enemies onto the glowing rune to set it off too.',
    when: (f, b) => f.chains > b.chains,
  },
  {
    id: 'runeKinds', rank: TIP, time: 8, title: 'The rune went off',
    body: 'Blue runes freeze enemies, violet runes throw them back. It recharges, then ice wakes it again.',
    when: (f, b) => f.novas > b.novas,
  },
  {
    id: 'regrow', rank: TIP, time: 7, title: 'The crystal grew back',
    body: 'Crystals regrow after a blast, so you can use them again and again.',
    when: (f, b) => f.regrows > b.regrows,
  },
  {
    id: 'relight', rank: TIP, time: 8, title: 'A fire relit',
    body: 'Frozen fires thaw after a while. Stronger ice holds them longer. Freeze all four before one comes back.',
    when: (f, b) => f.altar === 'sealed' && f.thaws > b.thaws,
  },
  {
    id: 'numbers', rank: TIP, time: 9, title: 'Damage numbers',
    body: 'Damage you did. Blue is ice, purple a crystal blast, yellow a storm rune. Red is damage to you.',
    when: (f, b) => f.numbers && !f.first && f.kills > b.kills,
  },
  {
    id: 'waveHeal', rank: TIP, time: 6, title: 'Wave cleared',
    body: 'Clearing a wave gives some health back.',
    when: (f) => f.wave > 0 && !f.before && f.onBreak && f.health < 0.999,
  },
  {
    id: 'cooldown', rank: TIP, time: 6, title: 'Not ready yet',
    body: 'The blue arc on the right fills up when you can cast again.',
    when: (f, b) => f.notReady > b.notReady,
  },
  {
    id: 'range', rank: TIP, time: 6, title: 'Can\'t cast there',
    body: 'That spot is too close or too far. Aim a little nearer or further.',
    when: (f, b) => f.rejects > b.rejects + 1,
  },
].map((c) => Object.freeze(c)));

/** The text of a card for this way of playing. @param {'vr'|'desk'|'touch'} how */
export const bodyOf = (card, how) => (typeof card.body === 'string' ? card.body : card.body[how]);

export class Coach {
  /** @param {Iterable<string>} [seen] ids already shown on this device @param {boolean} [on] */
  constructor(seen = [], on = true) {
    this.seen = new Set(seen);
    /** Cards that ran out undone in this game: not shown again until the next one. */
    this.missed = new Set();
    this.on = on;
    /** The card up now, or null. @type {typeof CARDS[number] | null} */
    this.card = null;
    /** Seconds it has been up, and since it was done (-1 = not done). */
    this.t = 0;
    this.doneT = -1;
    this.gap = 0;
    this.f0 = newFacts();
    this.base = newFacts();
    this.castsAtAim = -1;
  }

  /** The first wave waits while you learn to walk, aim and cast. */
  get holding() {
    if (!this.on) return false;
    for (const c of CARDS) if (c.hold && !this.seen.has(c.id)) return true;
    return false;
  }

  /** Show everything again from the start. @param {ReturnType<typeof newFacts>} f now */
  replay(f) {
    this.seen.clear();
    this.missed.clear();
    this.on = true;
    this.begin(f);
  }

  /** A new game: no card, and nothing from the last game counts. @param {ReturnType<typeof newFacts>} f now */
  begin(f) {
    this.clear();
    this.missed.clear();
    Object.assign(this.base, f);
  }

  /** Take the card away without counting it as seen (a new game, a menu). */
  clear() {
    this.card = null;
    this.doneT = -1;
    this.gap = 0;
    this.castsAtAim = -1;
  }

  /**
   * @param {number} dt @param {ReturnType<typeof newFacts>} f
   * @returns {'show' | 'done' | 'seen' | null} a card came up, was done by you, or went away for good (save `seen`)
   */
  step(dt, f) {
    if (!this.on) { this.card = null; return null; }
    this.gap = Math.max(0, this.gap - dt);
    const c = this.card;
    let next = null;
    for (const k of CARDS) {
      if (k === c || this.seen.has(k.id) || this.missed.has(k.id) || (next && k.rank <= next.rank)) continue;
      if (k.when(f, this.base)) next = k;
    }
    if (c) {
      this.t += dt;
      // A warning can't wait for a calmer card to finish, or for a warning that is over.
      if (next && next.rank === WARN && (c.rank < WARN || (this.t >= WARN_TIME && !c.when(f, this.base)))) {
        if (this.doneT >= 0 || c.rank === WARN) this.seen.add(c.id);
        else if (this.t >= READ_TIME && !c.hold) (c.again ? this.missed : this.seen).add(c.id);
        return this.show(next, f);
      }
      if (this.doneT >= 0) {
        this.doneT += dt;
        return this.doneT >= DONE_TIME ? this.finish(c) : null;
      }
      if (c.done && this.t >= MIN_TIME && c.done(f, this.f0)) { this.doneT = 0; return 'done'; }
      if (c.only && !c.when(f, this.base) && !c.done(f, this.f0)) { this.clear(); return null; }
      if (this.t < c.time) return null;
      return c.again ? this.miss(c) : this.finish(c);
    }
    if (next && (this.gap <= 0 || next.rank === WARN)) return this.show(next, f);
    return null;
  }

  show(card, f) {
    // A quick release can fire while Aim is still visible or during the gap.
    // Only prompt for a release if the player still owes that first shot.
    if (card.id === 'aim') this.castsAtAim = f.casts;
    if (card.id === 'cast' && this.castsAtAim >= 0 && f.casts > this.castsAtAim) return this.finish(card);
    this.card = card;
    this.t = 0;
    this.doneT = -1;
    Object.assign(this.f0, f);
    return /** @type {const} */ ('show');
  }

  /** It ran out before you did it: gone for this game, back in the next. */
  miss(card) {
    this.missed.add(card.id);
    this.card = null;
    this.doneT = -1;
    this.gap = GAP;
    return null;
  }

  finish(card) {
    this.seen.add(card.id);
    this.card = null;
    this.doneT = -1;
    this.gap = GAP;
    return /** @type {const} */ ('seen');
  }
}
