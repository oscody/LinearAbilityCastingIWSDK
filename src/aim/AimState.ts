/**
 * The live aim, as ECS data, so tests and tools can read it with
 * `ecs query` (VR_BEST_PRACTICES 4.9). Written by `AimSystem` every frame on
 * the floor-collider entity. System-free on purpose: the editor imports it.
 */
import { createComponent, Types } from '@iwsdk/core';

export const AimState = createComponent('AimState', {
  armed: { type: Types.Boolean, default: false, help: 'Right trigger held: aiming, arrow shown' },
  reveal: { type: Types.Float32, default: 0, help: 'Arrow sweep-out, 0..1' },
  hasHit: { type: Types.Boolean, default: false, help: 'Right controller is pointing at the floor' },
  valid: { type: Types.Boolean, default: false, help: 'Aim is legal (outside minRange)' },
  distance: { type: Types.Float32, default: 0, help: 'Clamped cast distance, metres' },
  yaw: { type: Types.Float32, default: 0, help: 'Heading about +Y, radians' },
  hit: { type: Types.Vec3, default: [0, 0, 0], help: 'Latest floor hit, world metres' },
  origin: { type: Types.Vec3, default: [0, 0, 0], help: 'Cast start (player feet), world metres' },
});
