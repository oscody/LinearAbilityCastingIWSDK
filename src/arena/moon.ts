/**
 * Phase 15: where the moon hangs, shared by the sky (`SkySystem`) and the
 * moonlight on the stone (`stoneLight.ts`) so the light comes from the moon
 * you see. A little right of north (straight ahead at spawn), 24 deg up.
 */
export const MOON = { azimuth: 0.42, elevation: 0.42, size: 0.036 } as const;

/** Unit vector toward the moon, [x, y, z]. */
export const MOON_DIR: readonly [number, number, number] = (() => {
  const c = Math.cos(MOON.elevation);
  const v = [Math.sin(MOON.azimuth) * c, Math.sin(MOON.elevation), -Math.cos(MOON.azimuth) * c];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
