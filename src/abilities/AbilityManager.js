import { IceAbility } from './IceAbility.js';
import { ThunderAbility } from './ThunderAbility.js';
import { BeamAbility } from './BeamAbility.js';
import { MeteorAbility } from './MeteorAbility.js';
import { SnareAbility } from './SnareAbility.js';
import { GlacierAbility } from './GlacierAbility.js';
import { ELEMENTS } from '../config/settings.js';
import { ObjectPool } from '../utils/ObjectPool.js';

/**
 * Registry: adding an ability means adding one line here.
 *
 * PORT NOTE: spells arrive one at a time (Phase 6: ice, then thunder, ...).
 * `ELEMENTS` still lists all six, and `cast()` no-ops on an unregistered id,
 * so nothing else has to know. The B button cycles through `PICKABLE_ELEMENTS`.
 */
const ABILITY_TYPES = {
  ice: IceAbility,
  thunder: ThunderAbility,
  beam: BeamAbility,
  meteor: MeteorAbility,
  snare: SnareAbility,
  glacier: GlacierAbility
};

/** The spells that exist so far, in `ELEMENTS` order (the source's slot order). */
export const PORTED_ELEMENTS = ELEMENTS.filter((element) => element in ABILITY_TYPES);
/** The spells you can pick (dial, B button). Owner 2026-12-13: not the glacier,
 *  which is cast only through ice levels 9-10 (`borrowedSpell`). */
/** Owner 2026-12-14 (Phase 14): only ice while we build earning power for it.
 *  Thunder, meteor, beam and snare stay built (and loaded), just not pickable.
 *  Put them back in this list to turn them on again. */
export const ENABLED_SPELLS = ['ice'];
export const PICKABLE_ELEMENTS = PORTED_ELEMENTS.filter((element) => element !== 'glacier' && ENABLED_SPELLS.includes(element));

/**
 * PORT NOTE: the source ships 4. Quest renders two views on an 11-14 ms budget
 * and the source measures ~186 draw calls at its ceiling, so VR starts at 2 and
 * earns its way up in Phase 8.
 */
const MAX_CONCURRENT = 2;

/**
 * Spawns, updates and recycles abilities.
 *
 * Instances are pooled per type: casting fifty times constructs at most a
 * handful of objects per ability, and every one of them keeps its meshes and
 * materials for the lifetime of the app. Nothing is built during a cast.
 *
 * `MAX_CONCURRENT` is shared across types, so mixing abilities retires the
 * oldest cast whichever element it was.
 */
export class AbilityManager {
  /**
   * @param {object} context shared systems handed to every ability:
   *   { scene, camera, environment, particles, lights, decals, bursts, shake, flash }
   */
  constructor(context) {
    this.ctx = context;
    this.active = [];
    /** Spells on screen at once (`MAX_CONCURRENT`; raised by `?debug=nocool`). */
    this.maxConcurrent = MAX_CONCURRENT;
    this.selected = ELEMENTS[0];

    this.pools = new Map();
    for (const [element, Type] of Object.entries(ABILITY_TYPES)) {
      this.pools.set(
        element,
        new ObjectPool(() => {
          const ability = new Type(this.ctx);
          // PORT NOTE: `ctx.scene` is a VFX root entity's Object3D, not the real
          // scene -- IWSDK owns scene graph membership via entities.
          this.ctx.scene.add(ability.group);
          ability.group.visible = false;
          return ability;
        })
      );
    }
  }

  /**
   * PORT NOTE: build one instance of a spell now and hand it back to the pool,
   * so its meshes and materials exist before the first cast (which would
   * otherwise build them, and compile their shaders, mid-game). Returns the
   * instance's group, shown, for the caller to compile; hide it afterwards.
   */
  warm(element, before) {
    const pool = this.pools.get(element);
    if (!pool) return null;
    const ability = pool.acquire();
    pool.release(ability);
    before?.(ability); // e.g. ice's V2 upgrade, so the shader compiled now is the one cast uses
    ability.prepareWarm?.(); // draw nothing visible while it compiles
    ability.group.visible = true;
    return ability.group;
  }

  select(element) {
    if (!ABILITY_TYPES[element]) return;
    this.selected = element;
  }

  /**
   * Cast the selected ability along a line.
   *
   * A far cast takes the same three arguments and simply works from the far end
   * of that line — which is why adding zone targeting needed nothing here.
   *
   * @param {THREE.Vector3} origin     on the floor
   * @param {THREE.Vector3} direction  unit, flat
   * @param {number} distance          metres
   * @param {string} [element]
   * @param {number} [level]           spell level; omitted = the top level
   * @param {{hand: THREE.Vector3, target: THREE.Vector3}|null} [pose]  fire from a
   *   real hand to a 3D point (thunder's Spark and Arc); copied, not kept
   * @returns {import('./Ability.js').Ability|null}
   */
  cast(origin, direction, distance, element = this.selected, level, pose = null) {
    if (!ABILITY_TYPES[element]) return null;

    // Retire the oldest cast rather than letting the scene grow without bound.
    if (this.active.length >= this.maxConcurrent) {
      const oldest = this.active.shift();
      oldest.destroy();
      this.pools.get(oldest.element).release(oldest);
    }

    const ability = this.pools.get(element).acquire();
    ability.level = level; // undefined = the top level (the plain settings block)
    ability.power = 1; // Phase 14: an overcharged cast sets its own after spawn
    ability.setPose?.(pose);
    ability.spawn(origin, direction, distance);
    this.active.push(ability);
    return ability;
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const ability = this.active[i];
      ability.update(dt);
      if (ability.isFinished) {
        this.active.splice(i, 1);
        ability.destroy();
        this.pools.get(ability.element).release(ability);
      }
    }
  }

  /** Cancel everything currently in flight. */
  clear() {
    for (const ability of this.active) {
      ability.destroy();
      this.pools.get(ability.element).release(ability);
    }
    this.active.length = 0;
  }

  /** The most recent still-running cast — used to frame the camera. */
  get focus() {
    for (let i = this.active.length - 1; i >= 0; i--) {
      if (this.active[i].isActive) return this.active[i];
    }
    return null;
  }

  dispose() {
    this.clear();
    for (const pool of this.pools.values()) pool.dispose((ability) => ability.dispose());
    this.pools.clear();
  }
}
