/**
 * Phase 14 puzzle 2, "climb the broken pillar": the ice core's rules. Pure,
 * no three.js, so tests can drive it. `IceCoreSystem` draws it and feeds it
 * hands and positions; `stairsSpot.ts` says where the pillar is.
 *
 * An ice core floats over the broken pillar, too high to reach from the
 * floor. Raise the ice step at its foot, climb up, take the core (grip in VR,
 * F or the Claim button in the browser), carry it to the altar: touching the
 * altar with it opens the altar (owner's defaults, 2026-12-14: touch to
 * place; dying sends it back to the pillar).
 *
 *   pillar --take--> carried --at the sealed altar--> placed
 *     ^                 |                                |
 *     +----- a restart -+------ the altar seals again ---+
 */

export const ICE_CORE = Object.freeze({
  /** Floats this high (m) over the pillar's walkable top. */
  lift: 0.55,
  /** VR: a hand this close (m) to the core can take it (grip). */
  takeReach: 0.45,
  /** Browser: stand on the pillar top within this distance (m, across the floor). */
  browserReach: 1.0,
  /** Allow for locomotion contact error, but require the climb even with a long VR reach. */
  topSlack: 0.06,
  /** The carried core this close (m, across the floor) to the altar places it. */
  placeReach: 1.0,
});

/** The core's look (m): crystal radius, stretch, and its share when carried. AltarSystem grows it from here. */
export const CORE_LOOK = Object.freeze({ size: 0.13, stretch: 1.6, held: 0.6 });

/** While you carry the core the imps hurry toward you (speed x). */
export const CORE_HURRY = 1.35;

export const CORE_STATE = Object.freeze({ pillar: 'pillar', carried: 'carried', placed: 'placed' });

export class IceCore {
  constructor() {
    /** Counters for sounds and tests (only go up). */
    this.takes = 0;
    this.places = 0;
    /** @type {'left' | 'right'} The hand holding it. */
    this.hand = 'right';
    /** @type {string} pillar, carried or placed (`CORE_STATE`). */
    this.state = CORE_STATE.pillar;
    /** Where it was when it was set in (world, m): the altar's crystal starts there. */
    this.at = { x: 0, y: 0, z: 0 };
    this.reset();
  }

  /** A fresh game: back on the pillar. */
  reset() {
    this.state = CORE_STATE.pillar;
    this.hand = 'right';
  }

  /** @param {'left'|'right'} [hand] @returns {boolean} taken now */
  take(hand = 'right') {
    if (this.state !== CORE_STATE.pillar) return false;
    this.state = CORE_STATE.carried;
    this.hand = hand;
    this.takes++;
    return true;
  }

  /**
   * The carried core is at (x, z); the altar is at (ax, az).
   * Only a sealed or empty altar takes it (`altarSealed` = `firePuzzle.takesCore`;
   * an open one already has its crystal).
   * @returns {boolean} placed now
   */
  tryPlace(x, z, ax, az, altarSealed, y = 0) {
    if (this.state !== CORE_STATE.carried || !altarSealed) return false;
    if (Math.hypot(x - ax, z - az) > ICE_CORE.placeReach) return false;
    this.at.x = x; this.at.y = y; this.at.z = z;
    this.state = CORE_STATE.placed;
    this.places++;
    return true;
  }

  /** Carried, but the altar no longer takes it (opened another way): it goes back to the pillar. */
  /** @returns {boolean} it went back now */
  backToPillar() {
    if (this.state !== CORE_STATE.carried) return false;
    this.state = CORE_STATE.pillar;
    return true;
  }

  /** The altar sealed again (a new wave after a claim): a new core on the pillar. */
  altarSealed() {
    if (this.state === CORE_STATE.placed) this.state = CORE_STATE.pillar;
  }
}

/** The one core the game runs. */
export const iceCore = new IceCore();
