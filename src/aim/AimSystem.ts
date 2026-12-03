/**
 * Phase 4 targeting, step 1: where is the right controller pointing on the floor?
 *
 * The floor is the plane y = 0, so the aim point is found directly from the
 * right controller's pointing ray (owner's choice: right hand aims). An earlier
 * version used an invisible `RayInteractable` floor collider and IWSDK pointer
 * events; in the emulator its hit point stuck at an old spot after a big
 * controller move until the ray left the floor (devlog/Phase_4_Aiming). The
 * plane maths can't go stale, works at any distance, isn't blocked by UI
 * panels, and costs a few multiplies. It is not a Raycaster: nothing in the
 * scene is tested.
 *
 * Each frame the hit becomes a heading, distance and validity through the
 * source's aim maths (`aimMath.js`), and is mirrored into the `AimState`
 * component so tools can read it with `ecs query`.
 *
 * No visuals and no firing yet: steps 2 and 3 of devlog/Phase_4_Aiming/Plan.md.
 */
import { createSystem, Entity, Vector3, VisibilityState } from '@iwsdk/core';
import { settings } from '../config/settings.js';
import { floorHit, resolveAim } from './aimMath.js';
import { AimState } from './AimState.js';

type RangeConfig = { minRange: number; range: number };

export class AimSystem extends createSystem({}) {
  /** The ability being aimed. Only ice exists until Phase 5. */
  public element = 'ice';

  /** Cast start: the player's feet (head position dropped to the floor). */
  public origin!: Vector3;
  /** Latest floor point the right controller points at. */
  public hit!: Vector3;
  /** True while the right controller points at the floor. */
  public hasHit = false;
  /** Resolved aim, updated every frame. */
  public aim = { dirX: 0, dirZ: 1, yaw: 0, distance: 0, valid: false };
  /** Unit heading on the floor, for `CastSystem.cast()`. */
  public direction!: Vector3;

  private rayOrigin!: Vector3;
  private rayDir!: Vector3;
  private stateEntity!: Entity;
  private stateHit!: Float32Array;
  private stateOrigin!: Float32Array;

  init(): void {
    this.origin = new Vector3();
    this.hit = new Vector3();
    this.direction = new Vector3(0, 0, 1);
    this.rayOrigin = new Vector3();
    this.rayDir = new Vector3();

    const entity = this.world.createTransformEntity();
    entity.object3D!.name = 'Aim state';
    entity.addComponent(AimState);
    this.stateEntity = entity;
    this.stateHit = entity.getVectorView(AimState, 'hit') as Float32Array;
    this.stateOrigin = entity.getVectorView(AimState, 'origin') as Float32Array;
  }

  update(): void {
    this.camera.getWorldPosition(this.origin);
    this.origin.y = 0;

    this.hasHit = false;
    if (this.world.visibilityState.peek() !== VisibilityState.NonImmersive) {
      const space = this.player.raySpaces.right;
      space.getWorldPosition(this.rayOrigin);
      // An XR ray space points down its local -Z; getWorldDirection gives +Z.
      space.getWorldDirection(this.rayDir).negate();
      this.hasHit = floorHit(this.rayOrigin, this.rayDir, this.hit);
    }

    const config = (settings as unknown as Record<string, RangeConfig>)[this.element];
    resolveAim(this.origin, this.hasHit ? this.hit : null, config, this.aim);
    this.direction.set(this.aim.dirX, 0, this.aim.dirZ);

    const e = this.stateEntity;
    e.setValue(AimState, 'hasHit', this.hasHit);
    e.setValue(AimState, 'valid', this.aim.valid);
    e.setValue(AimState, 'distance', this.aim.distance);
    e.setValue(AimState, 'yaw', this.aim.yaw);
    this.stateHit[0] = this.hit.x; this.stateHit[1] = this.hit.y; this.stateHit[2] = this.hit.z;
    this.stateOrigin[0] = this.origin.x; this.stateOrigin[1] = this.origin.y; this.stateOrigin[2] = this.origin.z;
  }
}
