/**
 * Phase 14 puzzle 1, "freeze the braziers" (devlog/Phase_14_EarnPower/concept/
 * ice-puzzles/): what you see, hear and feel. The rules are `firePuzzle.js`;
 * shards report their hits to it (`ShardSystem`).
 *
 * - **Braziers**: a frozen one has its fire out (`brazierFrozen`, read by the
 *   arena's flame and glow shaders) and an ice crust in its bowl, which
 *   shrinks as the thaw runs out. A charged shard freezes longer
 *   (`freezeSeconds`).
 * - **Frost lines** (owner 2026-12-14, "go" on the 10x list): a line of frost
 *   races along the floor from a newly frozen brazier to its gem at the
 *   altar, then shrinks back toward the brazier as it thaws. Four lines in =
 *   the altar opens. **Steam**: a fire put out sends a tall column of steam
 *   up with a hiss, visible from across the arena; it then stays as a plume
 *   that shrinks as the ice melts and flickers orange in the last seconds,
 *   so it is the countdown (it replaced a countdown ring, owner 2026-12-14). Both are made here, not
 *   with `BurstSphere` (its bursts are skipped on the Quest until the scene
 *   depth texture exists).
 * - **Altar**, in the centre of the spawn platform (owner 2026-12-14). While
 *   sealed, a fire ring lies on the platform with four gems round it, each
 *   toward its brazier: orange while it burns, ice-blue while frozen. All
 *   four frozen: the ring turns icy and a stone rises out of the platform
 *   with a small, dim crystal on top (open, not yet yours). Wave cleared: it
 *   grows bright and bobs (ready). Hold a hand at it and squeeze (grip) to
 *   crush it (10x item 1): the buzz builds, the crystal shrinks and shakes,
 *   the sound drops out, then frost blasts out from you and freezes every
 *   enemy within 7 m. The wrist chip shows "L1 > L2" (item 2); the hand
 *   glows for the rest of the round and flares on the first cast. The
 *   stone sinks back. Not solid: you spawn standing where it rises.
 * - **The core becomes the crystal** (puzzle 2, 10x item 1): set the ice
 *   core in and it drops into the slot on top of the stone with a heavy
 *   click, frost climbs the stone, then the core itself grows up into the
 *   altar's crystal. With pillar ice the fires raise the stone empty, its
 *   slot glowing, waiting for the core.
 * - **Chill** (item 3): enemies within 5 m of a frozen brazier walk slowed;
 *   a faint frost disc shows the zone. **Fire sounds** (item 4): each
 *   burning brazier crackles, louder near it; the last one out leaves the
 *   arena quiet, then a chime.
 *
 * Eleven draw calls: plinth, ring, gems (instanced), crystal, glow, crusts,
 * steam and chill discs (instanced), frost lines (merged), the blast ring
 * and the hand glow (the last two only after a claim).
 * Built in code, no files. Nothing allocates per frame.
 */
import {
  AdditiveBlending, Color, ConeGeometry, createSystem, CylinderGeometry, Group, InstancedBufferAttribute,
  InstancedMesh, Float32BufferAttribute, BufferGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry,
  Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, Vector4, InputComponent,
} from '@iwsdk/core';
import { browserPlay, inBrowserGame } from '../browser/browserPlay.js';
import { ALTAR, BRAZIER, floorHeightAt, groundHeightAt, PLATFORM } from '../arena/layout.js';
import { BRAZIER_SPOTS, brazierFrozen } from '../arena/braziers.js';
import { stoneMaterial } from '../arena/palette.js';
import { mergeIndexed } from '../arena/util.js';
import { AimSystem } from '../aim/AimSystem.js';
import { frame } from '../core/FrameUniforms.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';
import { ALTAR_STATE, FIRE_PUZZLE, firePuzzle, freezeSeconds } from './firePuzzle.js';
import { deepFrost } from './deepFrost.js';
import { CORE_LOOK, iceCore } from './iceCore.js';
import { hitCircle, impField } from '../imps/impField.js';
import { SpellDialSystem } from '../ui/SpellDialSystem.js';

/** Hold a controller this close (m) to the crystal and squeeze (grip) to crush it. */
const CLAIM_REACH = 0.4;
/** Phase 16, browser: how close (across the floor) you stand to claim with F. */
const BROWSER_CLAIM_REACH = 1.4;
/**
 * The claim (owner 2026-12-14, 10x item 1): squeeze for `time` s to crush
 * the crystal (let go and it recovers); the sound drops out for `hush` s,
 * then frost blasts out `radius` m from you and freezes enemies `freeze` s.
 */
const CRUSH = { time: 0.7, hush: 0.3, radius: 7, freeze: 3, ringTime: 0.7 } as const;
/** 10x item 3: an enemy within `radius` m of a frozen brazier walks slowed. */
const CHILL = { radius: 5, hold: 0.4 } as const;
/** 10x item 4: each burning brazier crackles; louder near it. Its pitch. */
const FIRE_SOUND = { loud: 1, near: 25, pitches: [0.86, 0.95, 1.05, 1.14], chimeDelay: 0.6 } as const;
const FIRE_KEYS = ['fire0', 'fire1', 'fire2', 'fire3'] as const;
const SHOCK_EFFECT = { damage: 0, freeze: CRUSH.freeze, ice: true };
const FIRE = new Color(1.0, 0.45, 0.12);
const ICE = new Color(0.62, 0.9, 1.0);
const DIM = new Color(0.25, 0.3, 0.38);
/** Deep Frost (both puzzles in one wave): the crystal and your hand glow a deeper, stronger blue. */
const DEEP = new Color(0.25, 0.45, 1.0);
const CRYSTAL_EMISSIVE = new Color(0x7fd0ff);
const CRYSTAL_COLOR = new Color(0xe8fbff);
const DEEP_CRYSTAL = new Color(0x6f9dff);

const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();
const _hand = new Vector3();
const _cam = new Vector3();
const _upAxis = new Vector3(0, 1, 0);
/**
 * The core going in (s): it drops into the slot, frost climbs the stone, then
 * it grows into the crystal. `slot` is the slot's height above the stone top (m).
 */
const SEAT = { drop: 0.35, climb: 0.8, grow: 1.0, slot: 0.06 } as const;
/** The carried core's size as a share of the crystal's geometry (radius 0.16). */
const CORE_SCALE = (CORE_LOOK.size * CORE_LOOK.held) / 0.16;
const _from = new Vector3();
const _seatAt = new Vector3();
const HANDS = ['right', 'left'] as const;
const _toScale = new Vector3();

/** Frost lines: width (m), segments along each, seconds to race to the altar. */
const LINES = { width: 0.32, segments: 64, raceTime: 1.1, lift: 0.03 } as const;
/** Steam: column size (m) and how long it lasts (s). */
const STEAM = { width: 4, height: 9, life: 2.2, hold: 0.45, low: 0.2 } as const;
const frostReach = { value: new Vector4(0, 0, 0, 0) };
/** Per brazier: its chill zone shows (0..1, the frozen amount). */
const chillShown = { value: new Vector4(0, 0, 0, 0) };
const steamTime = { value: 0 };

/** The frost lines: lit from the brazier (aT 0) toward the altar (aT 1) up to `uReach`. */
const linesMaterial = new ShaderMaterial({
  name: 'frost-lines',
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uReach: frostReach, uTime: steamTime },
  vertexShader: /* glsl */ `
    attribute float aT;
    attribute float aSide;
    attribute float aStrip;
    uniform vec4 uReach;
    varying float vT;
    varying float vSide;
    varying float vReach;
    void main() {
      vT = aT; vSide = aSide;
      vReach = aStrip < 0.5 ? uReach.x : aStrip < 1.5 ? uReach.y : aStrip < 2.5 ? uReach.z : uReach.w;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying float vT;
    varying float vSide;
    varying float vReach;
    float hash(float n) { return fract(sin(n) * 43758.5453); }
    void main() {
      if (vT > vReach || vReach <= 0.0) discard;
      float core = 1.0 - vSide * vSide;
      // Crystals along the line: a cheap flicker by position.
      float grain = 0.75 + 0.25 * hash(floor(vT * 400.0) + floor(uTime * 6.0));
      // The leading tip glows brightest.
      float tip = smoothstep(vReach - 0.04, vReach, vT);
      vec3 c = vec3(0.55, 0.85, 1.0) * (0.45 * core * grain + tip * core * 1.2);
      gl_FragColor = vec4(c, 1.0);
    }`,
});

/** Steam columns: soft, rising, widening, fading; one per brazier, billboarded. */
const steamMaterial = new ShaderMaterial({
  name: 'brazier-steam',
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: steamTime },
  vertexShader: /* glsl */ `
    attribute float aAge;
    attribute float aHot;
    varying vec2 vUv;
    varying float vAge;
    varying float vHot;
    void main() {
      vUv = uv; vAge = aAge; vHot = aHot;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv;
    varying float vAge;
    varying float vHot;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
    }
    void main() {
      if (vAge < 0.0 || vAge >= 1.0) discard;
      float y = vUv.y;
      // The front rises fast, then the column hangs and fades.
      float front = smoothstep(0.0, 0.1, min(1.0, vAge * 2.2) - y + 0.05);
      float w = 0.16 + 0.26 * y + 0.12 * vAge; // wider as it climbs
      float x = (vUv.x - 0.5) / w;
      float shape = exp(-x * x * 2.5) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.75, 1.0, y));
      float n = noise(vec2(vUv.x * 5.0, y * 4.0 - uTime * 1.6)) * 0.6 + noise(vec2(vUv.x * 11.0, y * 9.0 - uTime * 2.7)) * 0.4;
      float a = shape * front * (0.35 + 0.65 * n) * pow(1.0 - vAge, 1.2) * 1.1;
      if (a < 0.01) discard;
      // The last seconds: the steam flickers orange, the fire is coming back.
      vec3 c = mix(vec3(0.9, 0.95, 1.0), vec3(1.0, 0.55, 0.2), vHot);
      gl_FragColor = vec4(c, a);
    }`,
});

/** The chill zone round a frozen brazier: a faint frosty disc with a brighter rim. */
const chillMaterial = new ShaderMaterial({
  name: 'brazier-chill',
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  uniforms: { uShown: chillShown, uTime: steamTime },
  vertexShader: /* glsl */ `
    attribute float aSpot;
    uniform vec4 uShown;
    varying vec2 vUv;
    varying float vShown;
    void main() {
      vUv = uv;
      vShown = aSpot < 0.5 ? uShown.x : aSpot < 1.5 ? uShown.y : aSpot < 2.5 ? uShown.z : uShown.w;
      gl_Position = vShown <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv;
    varying float vShown;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float rim = smoothstep(0.86, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
      float fill = 0.06 * (1.0 - r * 0.5);
      // A few glints that come and go.
      vec2 cell = floor(vUv * 40.0);
      float glint = step(0.97, hash(cell + floor(uTime * 2.0))) * 0.25;
      float a = (fill + rim * 0.35 + glint * (1.0 - r)) * vShown;
      gl_FragColor = vec4(vec3(0.55, 0.85, 1.0) * a, 1.0);
    }`,
});

export class AltarSystem extends createSystem({}) {
  private crusts!: InstancedMesh;
  private steam!: InstancedMesh;
  private steamAge!: InstancedBufferAttribute;
  private steamHot!: InstancedBufferAttribute;
  /** Per brazier: how far its frost line has raced (0..1), and the last frame's frozen time. */
  private race = new Float32Array(BRAZIER_SPOTS.length);
  private leftWas = new Float32Array(BRAZIER_SPOTS.length);
  /** Per brazier: the steam's height (0..1), kept while it fades so it never jumps up. */
  private tall = new Float32Array(BRAZIER_SPOTS.length).fill(1);
  private gems!: InstancedMesh;
  private ring!: Mesh;
  private ringMaterial!: MeshBasicMaterial;
  private crystal!: Mesh;
  private crystalMaterial!: MeshStandardMaterial;
  private glow!: Mesh;
  private glowMaterial!: MeshBasicMaterial;
  private crystalAt = new Vector3();
  /** The rising stone and crystal (0 = under the platform .. 1 = up). */
  private riser!: Group;
  private rise = 0;
  /** The core going in: seconds since it was set in (-1 = not now), from where (riser space). */
  private seatAge = -1;
  /** Where the core was let go (world): the stone may still be rising, so it is converted each frame. */
  private seatFrom = new Vector3();
  private seatClicked = false;
  private places0 = 0;
  private slot!: Mesh;
  private slotMaterial!: MeshBasicMaterial;
  private frostClimb!: Mesh;
  private frostClimbMaterial!: MeshBasicMaterial;
  private clock = 0;
  /** Counters already heard (firePuzzle's only go up). */
  private freezes0 = 0;
  private opens0 = 0;
  private wasReady = false;
  private game?: GameSystem;
  private aim?: AimSystem;
  private dial?: SpellDialSystem;
  /** The claim: how far the crush is (0..1), with which hand, and the hand near the crystal. */
  private crush = 0;
  private crushHand: 'left' | 'right' = 'right';
  private near = false;
  private crushStep = 0;
  /** Seconds until the frost blast after a crush (-1 = none); the blast ring's age (-1 = none). */
  private blastIn = -1;
  private shockAge = -1;
  private shock!: Mesh;
  private shockMaterial!: MeshBasicMaterial;
  /** The claiming hand glows for the rest of the round; it flares on the first cast after. */
  private handGlow!: Mesh;
  private handGlowMaterial!: MeshBasicMaterial;
  private glowHand: 'left' | 'right' = 'right';
  private castsAtClaim = -1;
  private flarePending = false;
  private flare = 0;
  /** Seconds until the chime once all four fires are out (-1 = none). */
  private chimeIn = -1;

  init(): void {
    firePuzzle.setSpots(BRAZIER_SPOTS);
    this.game = this.world.getSystem(GameSystem);
    this.aim = this.world.getSystem(AimSystem);

    // Ice crusts: a cluster of spikes in each bowl, one instanced mesh.
    const spike = new ConeGeometry(0.11, 0.55, 5);
    spike.translate(0, 0.27, 0);
    const parts = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, r = k === 0 ? 0 : 0.28, tilt = k === 0 ? 0 : 0.45;
      _q.setFromAxisAngle(_p.set(Math.cos(a), 0, -Math.sin(a)), tilt);
      const h = k === 0 ? 1.4 : 0.8 + 0.3 * ((k * 37) % 5) / 5;
      parts.push({ geometry: spike, matrix: new Matrix4().compose(new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r), _q.clone(), new Vector3(1, h, 1)) });
    }
    const crustMaterial = new MeshStandardMaterial({
      color: 0xcfefff, emissive: 0x4fa8d8, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0, flatShading: true,
      transparent: true, opacity: 0.9,
    });
    this.crusts = new InstancedMesh(mergeIndexed(parts), crustMaterial, BRAZIER_SPOTS.length);
    this.crusts.name = 'Brazier ice';
    this.crusts.frustumCulled = false;

    const n = BRAZIER_SPOTS.length;
    // Steam columns, one instanced mesh.
    const column = new PlaneGeometry(STEAM.width, STEAM.height);
    column.translate(0, STEAM.height / 2, 0);
    this.steamAge = new InstancedBufferAttribute(new Float32Array(n).fill(-1), 1);
    column.setAttribute('aAge', this.steamAge);
    this.steamHot = new InstancedBufferAttribute(new Float32Array(n), 1);
    column.setAttribute('aHot', this.steamHot);
    this.steam = new InstancedMesh(column, steamMaterial, n);
    this.steam.name = 'Brazier steam';
    this.steam.frustumCulled = false;
    this.steam.renderOrder = 4;

    // Chill zones round the braziers, one instanced mesh.
    const disc = new PlaneGeometry(CHILL.radius * 2, CHILL.radius * 2);
    disc.rotateX(-Math.PI / 2);
    disc.setAttribute('aSpot', new InstancedBufferAttribute(new Float32Array([0, 1, 2, 3].slice(0, n)), 1));
    const chill = new InstancedMesh(disc, chillMaterial, n);
    chill.name = 'Brazier chill';
    chill.frustumCulled = false;
    chill.renderOrder = 1;
    for (let i = 0; i < n; i++) {
      const b = BRAZIER_SPOTS[i];
      _m.compose(_p.set(b.x, groundHeightAt(b.x, b.z) + 0.025, b.z), _q.identity(), _s.set(1, 1, 1));
      chill.setMatrixAt(i, _m);
    }

    // The claim's frost blast (a ring racing out over the floor) and the glowing hand.
    this.shockMaterial = new MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    this.shock = new Mesh(new RingGeometry(0.86, 1, 64), this.shockMaterial);
    this.shock.rotation.x = -Math.PI / 2;
    this.shock.visible = false;
    this.shock.frustumCulled = false;
    this.handGlowMaterial = new MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    this.handGlow = new Mesh(new SphereGeometry(0.06, 12, 8), this.handGlowMaterial);
    this.handGlow.visible = false;

    // The altar: the seal lies on the platform; the stone and crystal rise.
    const altar = new Group();
    altar.name = 'Ice altar';
    altar.position.set(0, PLATFORM.height, 0);
    this.ringMaterial = new MeshBasicMaterial({ color: FIRE, toneMapped: false });
    this.ring = new Mesh(new TorusGeometry(ALTAR.ringRadius, 0.03, 6, 48), this.ringMaterial);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.02;
    altar.add(this.ring);
    this.gems = new InstancedMesh(new OctahedronGeometry(0.07), new MeshBasicMaterial({ toneMapped: false }), BRAZIER_SPOTS.length);
    for (let i = 0; i < BRAZIER_SPOTS.length; i++) {
      // Each gem lies toward its brazier, so you can tell which one is still burning.
      const b = BRAZIER_SPOTS[i], len = Math.hypot(b.x, b.z) || 1;
      _m.compose(_p.set((b.x / len) * ALTAR.gemRadius, 0.09, (b.z / len) * ALTAR.gemRadius), _q.identity(), _s.set(1, 1.6, 1));
      this.gems.setMatrixAt(i, _m);
      this.gems.setColorAt(i, FIRE);
    }
    altar.add(this.gems);
    this.riser = new Group();
    this.riser.visible = false;
    altar.add(this.riser);
    const plinth = new Mesh(new CylinderGeometry(ALTAR.topHalf * Math.SQRT2, ALTAR.footHalf * Math.SQRT2, ALTAR.height, 4), stoneMaterial);
    plinth.geometry.translate(0, ALTAR.height / 2, 0);
    plinth.rotation.y = Math.PI / 4;
    this.riser.add(plinth);
    this.crystalMaterial = new MeshStandardMaterial({
      color: 0xe8fbff, emissive: 0x7fd0ff, emissiveIntensity: 0.4, roughness: 0.1, metalness: 0, flatShading: true,
      transparent: true, opacity: 0.9,
    });
    // The slot the ice core drops into, and the frost that climbs the stone when it does.
    this.slotMaterial = new MeshBasicMaterial({ color: DIM, toneMapped: false });
    this.slot = new Mesh(new TorusGeometry(0.1, 0.022, 6, 20), this.slotMaterial);
    this.slot.rotation.x = Math.PI / 2;
    this.slot.position.y = ALTAR.height + 0.01;
    this.riser.add(this.slot);
    this.frostClimbMaterial = new MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    const climb = new CylinderGeometry(ALTAR.topHalf * Math.SQRT2 * 1.04, ALTAR.footHalf * Math.SQRT2 * 1.04, ALTAR.height, 4, 1, true);
    climb.translate(0, ALTAR.height / 2, 0);
    this.frostClimb = new Mesh(climb, this.frostClimbMaterial);
    this.frostClimb.rotation.y = Math.PI / 4;
    this.frostClimb.visible = false;
    this.riser.add(this.frostClimb);
    this.crystal = new Mesh(new OctahedronGeometry(0.16), this.crystalMaterial);
    this.crystal.scale.set(1, 1.6, 1);
    this.crystal.position.y = ALTAR.height + ALTAR.crystalLift;
    this.riser.add(this.crystal);
    this.glowMaterial = new MeshBasicMaterial({ color: ICE, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    this.glow = new Mesh(new SphereGeometry(0.5, 16, 12), this.glowMaterial);
    this.glow.position.y = this.crystal.position.y;
    this.riser.add(this.glow);

    const root = new Object3D();
    root.name = 'Puzzles';
    root.add(chill, this.crusts, this.steam, this.buildLines(), altar, this.shock, this.handGlow);
    const entity = this.world.createTransformEntity(root);
    this.cleanupFuncs.push(() => entity.dispose());
    this.freezes0 = firePuzzle.freezes;
    this.opens0 = firePuzzle.opens;
    this.places0 = iceCore.places;
  }

  update(): void {
    const dt = Math.min(frame.uDelta.value, 0.05); // the game clock: stops when paused
    this.clock += dt;
    const state = this.game?.state;
    const over = !!state?.getValue(GameState, 'over');
    const earnTo = state?.getValue(GameState, 'iceEarned') ?? 0;
    if (earnTo > 0) {
      // Test hook (the emulator can't play four waves to get there): earn ice up to that level.
      state!.setValue(GameState, 'iceEarned', 0);
      while (this.aim && this.aim.earnedOf('ice') < earnTo && this.aim.earn('ice') > 0) { /* next level */ }
    }
    // With pillar ice the fires only open an empty altar: the ice core completes it.
    firePuzzle.needsCore = (this.aim?.earnedOf('ice') ?? 1) >= FIRE_PUZZLE.pillarLevel;
    if (state?.getValue(GameState, 'freezeAll')) {
      state.setValue(GameState, 'freezeAll', false);
      for (let i = 0; i < BRAZIER_SPOTS.length; i++) firePuzzle.freeze(i, freezeSeconds(1));
    }
    if (state?.getValue(GameState, 'altarReady')) {
      state.setValue(GameState, 'altarReady', false);
      firePuzzle.waveCleared();
    }
    if (!over) firePuzzle.step(dt);
    this.feedback(dt);
    this.drawBraziers();
    this.drawAltar(dt);
    if (!over && firePuzzle.state === ALTAR_STATE.ready) this.updateClaim(dt); else { this.crush = 0; this.near = false; browserPlay.nearAltar = false; }
    this.updateBlast(dt);
    this.drawHand(dt);
    if (!over) this.chillImps();
    this.fireSounds();
    state?.setValue(GameState, 'fireFrozen', firePuzzle.frozenCount);
    state?.setValue(GameState, 'altar', firePuzzle.state as string);
    state?.setValue(GameState, 'deepFrost', deepFrost.active);
  }

  /** Sounds and buzzes for what changed. */
  private feedback(dt: number): void {
    const audio = this.game?.audio;
    if (firePuzzle.freezes !== this.freezes0) {
      this.freezes0 = firePuzzle.freezes;
      audio?.play('iceFreeze', 1.6, 0.8);
      audio?.play('stalkerHiss', 1.4, 1.5); // the steam
      audio?.play('iceSmash', 0.6, 1.3);
      this.buzz(0.5, 90);
    }
    if (firePuzzle.opens !== this.opens0) {
      this.opens0 = firePuzzle.opens;
      // 10x item 4: the last fire dies and the arena goes quiet; the stone
      // grinds up, then a clear chime rings out.
      // The core filling an empty stone: the stone is already up (no second grind);
      // the core's own clunk is in drawSeat, plus a high ring for the deeper crystal.
      if (firePuzzle.both) audio?.play('iceShatter', 0.8, 1.9);
      else { audio?.play('heavyStep', 1.5, 0.55); this.buzz(0.7, 400); }
      this.chimeIn = FIRE_SOUND.chimeDelay;
    }
    if (this.chimeIn >= 0) {
      this.chimeIn -= dt;
      if (this.chimeIn < 0) {
        audio?.play('uiConfirm', 2, 0.8);
        audio?.play('chargeStep', 1.4, 1.2);
        audio?.play('chargeStep', 1.2, 1.8);
      }
    }
    const ready = firePuzzle.state === ALTAR_STATE.ready;
    if (ready && !this.wasReady) {
      audio?.play('chargeStep', 1, 1.7);
      this.buzz(0.5, 120);
    }
    this.wasReady = ready;
  }

  private drawBraziers(): void {
    const v = brazierFrozen.value;
    const n = BRAZIER_SPOTS.length;
    for (let i = 0; i < n; i++) {
      const f = firePuzzle.firesBurn ? firePuzzle.frozenAmount(i) : 1;
      if (i === 0) v.x = f; else if (i === 1) v.y = f; else if (i === 2) v.z = f; else v.w = f;
      const b = BRAZIER_SPOTS[i];
      // The crust grows in fast and shrinks over the last seconds of the thaw.
      const scale = f <= 0 ? 0.0001 : 0.35 + 0.65 * f;
      _m.compose(_p.set(b.x, BRAZIER.height - 0.12, b.z), _q.identity(), _s.set(scale, scale, scale));
      this.crusts.setMatrixAt(i, _m);
      this.gems.setColorAt(i, f > 0 ? ICE : FIRE);
    }
    this.crusts.instanceMatrix.needsUpdate = true;
    this.drawLinesAndSteam();
    if (this.gems.instanceColor) this.gems.instanceColor.needsUpdate = true;
  }

  /** One strip per brazier along the floor (and up the platform ramp) to its gem. */
  private buildLines(): Mesh {
    const pos: number[] = [], t: number[] = [], side: number[] = [], strip: number[] = [], index: number[] = [];
    const start = BRAZIER.radius - 1.4, end = ALTAR.gemRadius + 0.12, half = LINES.width / 2;
    BRAZIER_SPOTS.forEach((b, i) => {
      const len = Math.hypot(b.x, b.z), ux = b.x / len, uz = b.z / len, px = -uz, pz = ux;
      const base = pos.length / 3;
      for (let k = 0; k <= LINES.segments; k++) {
        const f = k / LINES.segments, r = start + (end - start) * f;
        const cx = ux * r, cz = uz * r, y = floorHeightAt(cx, cz) + LINES.lift;
        for (const sd of [-1, 1]) {
          pos.push(cx + px * half * sd, y, cz + pz * half * sd);
          t.push(f); side.push(sd); strip.push(i);
        }
        if (k > 0) {
          const a = base + (k - 1) * 2;
          index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new Float32BufferAttribute(t, 1));
    g.setAttribute('aSide', new Float32BufferAttribute(side, 1));
    g.setAttribute('aStrip', new Float32BufferAttribute(strip, 1));
    g.setIndex(index);
    const mesh = new Mesh(g, linesMaterial);
    mesh.name = 'Frost lines';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  /** Frost lines race out on a new freeze and shrink back as it thaws; the steam shows the time left. */
  private drawLinesAndSteam(): void {
    const dt = Math.min(frame.uDelta.value, 0.05);
    steamTime.value = this.clock;
    const st = firePuzzle.state;
    const ages = this.steamAge.array as Float32Array;
    const hot = this.steamHot.array as Float32Array;
    const r = frostReach.value;
    this.camera.getWorldPosition(_cam);
    for (let i = 0; i < BRAZIER_SPOTS.length; i++) {
      const left = firePuzzle.left?.[i] ?? 0;
      if (left > 0 && this.leftWas[i] <= 0) { this.race[i] = 0; ages[i] = 0; this.tall[i] = 1; } // a fire just went out
      this.leftWas[i] = left;
      this.race[i] = Math.min(1, this.race[i] + dt / LINES.raceTime);
      let reach = 0;
      // (Opened by the core alone, the fires still burn: their lines behave as if sealed.)
      if (firePuzzle.firesBurn) reach = left > 0 ? Math.min(this.race[i], firePuzzle.timeLeft(i)) : 0;
      else if (st === ALTAR_STATE.empty || st === ALTAR_STATE.open || st === ALTAR_STATE.ready) reach = Math.max(this.race[i], 1);
      if (i === 0) r.x = reach; else if (i === 1) r.y = reach; else if (i === 2) r.z = reach; else r.w = reach;
      // Steam is the timer (owner 2026-12-14: "instead of the ring use the
      // steam"): a burst when the fire goes out, then it holds as a plume
      // that gets shorter as the ice melts, orange and flickering at the end.
      const frozen = firePuzzle.firesBurn && left > 0;
      // (ages is a Float32Array: 0.45 is stored as 0.4499999, so allow a little.)
      if (ages[i] >= 0) {
        const next = ages[i] + dt / STEAM.life;
        ages[i] = frozen && next >= STEAM.hold ? STEAM.hold : next >= 1 ? -1 : next;
      }
      const holding = frozen && ages[i] >= STEAM.hold - 1e-4;
      const warn = frozen && left < FIRE_PUZZLE.warn ? 1 - left / FIRE_PUZZLE.warn : 0;
      hot[i] = warn > 0 ? Math.min(1, 0.5 + 0.5 * Math.sin(this.clock * (8 + 10 * warn))) : 0;
      const b = BRAZIER_SPOTS[i];
      _q.setFromAxisAngle(_upAxis, Math.atan2(_cam.x - b.x, _cam.z - b.z));
      const on = ages[i] >= 0 ? 1 : 0.0001;
      // Holding: the height is the time left. Fading (thawed, or the altar
      // opened): keep the last height, so a short plume doesn't jump up.
      if (holding) this.tall[i] = STEAM.low + (1 - STEAM.low) * firePuzzle.timeLeft(i);
      _m.compose(_p.set(b.x, BRAZIER.height - 0.2, b.z), _q, _s.set(on, on * this.tall[i], on));
      this.steam.setMatrixAt(i, _m);
    }
    this.steam.instanceMatrix.needsUpdate = true;
    this.steamAge.needsUpdate = true;
    this.steamHot.needsUpdate = true;
  }

  private drawAltar(dt: number): void {
    const s = firePuzzle.state;
    const t = this.clock;
    if (iceCore.places !== this.places0) {
      // The ice core was set in: it starts from where it was let go.
      this.places0 = iceCore.places;
      this.seatAge = 0;
      this.seatClicked = false;
      this.seatFrom.set(iceCore.at.x, iceCore.at.y, iceCore.at.z);
    }
    // A restart (or anything that seals the altar) ends the core going in.
    if (s !== ALTAR_STATE.open && s !== ALTAR_STATE.ready) this.seatAge = -1;
    if (this.seatAge >= 0) {
      this.seatAge += dt;
      if (this.seatAge > SEAT.drop + SEAT.climb + SEAT.grow) this.seatAge = -1;
    }
    // The slot: glows and pulses while the stone stands empty, waiting for the core.
    if (s === ALTAR_STATE.empty) this.slotMaterial.color.copy(ICE).multiplyScalar(0.55 + 0.45 * Math.sin(t * 3));
    else this.slotMaterial.color.copy(DIM);
    // The fire ring: flickers while sealed; icy once open; dim once spent.
    if (s === ALTAR_STATE.sealed) this.ringMaterial.color.copy(FIRE).multiplyScalar(0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3));
    else if (s === ALTAR_STATE.spent) this.ringMaterial.color.copy(DIM);
    else this.ringMaterial.color.copy(ICE);
    // The stone rises out of the platform when open, and sinks back after a claim.
    const up = s === ALTAR_STATE.empty || s === ALTAR_STATE.open || s === ALTAR_STATE.ready;
    this.rise = Math.min(1, Math.max(0, this.rise + (up ? dt : -dt) / ALTAR.riseTime));
    this.riser.visible = this.rise > 0;
    if (!this.riser.visible) return;
    const eased = this.rise * this.rise * (3 - 2 * this.rise);
    this.riser.position.y = -(ALTAR.height + ALTAR.crystalLift + 0.3) * (1 - eased);
    this.crystal.rotation.y = t * (s === ALTAR_STATE.ready ? 1.6 : 0.5);
    this.crystalMaterial.emissive.copy(firePuzzle.both ? DEEP : CRYSTAL_EMISSIVE);
    this.crystalMaterial.color.copy(firePuzzle.both ? DEEP_CRYSTAL : CRYSTAL_COLOR);
    this.glowMaterial.color.copy(firePuzzle.both ? DEEP : ICE);
    if (s === ALTAR_STATE.ready) {
      // Ready: full size, bright, bobbing, a pulsing glow that says "take me".
      this.crystal.scale.set(1, 1.6, 1);
      this.crystal.position.y = ALTAR.height + ALTAR.crystalLift + 0.05 * Math.sin(t * 2.4);
      // Deep Frost's blue washes out to white at full shine, so it shines less.
      this.crystalMaterial.emissiveIntensity = (1.2 + 0.4 * Math.sin(t * 4)) * (firePuzzle.both ? 0.5 : 1);
      this.glowMaterial.opacity = 0.16 + 0.08 * Math.sin(t * 4);
      this.glow.scale.setScalar(1 + 0.15 * Math.sin(t * 4));
    } else {
      // Open (yours, but not yet), or sinking after a claim: small, dim, still.
      this.crystal.scale.set(0.7, 1.1, 0.7);
      this.crystal.position.y = ALTAR.height + ALTAR.crystalLift;
      this.crystalMaterial.emissiveIntensity = 0.35 + 0.1 * Math.sin(t * 2);
      this.glowMaterial.opacity = s === ALTAR_STATE.open ? 0.06 : 0;
      this.glow.scale.setScalar(0.8);
    }
    if (this.seatAge >= 0) this.drawSeat(t);
    else this.frostClimb.visible = false;
    // Squeezing: the crystal shrinks, shakes and blazes; your hand near it lifts the glow.
    const c = this.crush;
    this.crystal.visible = s !== ALTAR_STATE.spent && s !== ALTAR_STATE.empty; // crushed, or waiting for the ice core
    // (While the core seats, its glow waits for the grow.)
    this.glow.visible = this.crystal.visible && !(this.seatAge >= 0 && this.seatAge < SEAT.drop + SEAT.climb);
    if (c > 0) {
      this.crystal.scale.multiplyScalar(1 - 0.45 * c);
      this.crystal.position.x = 0.02 * c * Math.sin(t * 61);
      this.crystal.position.z = 0.02 * c * Math.sin(t * 47);
      this.crystalMaterial.emissiveIntensity += 2.5 * c;
    } else {
      this.crystal.position.x = 0;
      this.crystal.position.z = 0;
    }
    if (this.near && s === ALTAR_STATE.ready) this.glowMaterial.opacity += 0.12 + 0.3 * c;
    this.glow.position.y = this.crystal.position.y;
    this.crystalAt.set(0, PLATFORM.height + this.riser.position.y + this.crystal.position.y, 0);
  }

  /**
   * The claim (10x item 1): hold a hand at the crystal and squeeze. The
   * buzz builds and the crystal shrinks and shakes; let go and it recovers.
   * Fully crushed: the claim, a moment of silence, then the frost blast.
   */
  private updateClaim(dt: number): void {
    let near = false, squeezing = false;
    // Phase 16, browser: no hands. Stand at the crystal and hold F (or the
    // Claim button); the "hand" is the right side, for the buzz that won't play.
    if (inBrowserGame(this.world)) {
      this.camera.getWorldPosition(_hand);
      near = Math.hypot(_hand.x - this.crystalAt.x, _hand.z - this.crystalAt.z) < BROWSER_CLAIM_REACH;
      squeezing = near && browserPlay.claim;
      this.crushHand = 'right';
    } else for (const side of HANDS) {
      this.player.gripSpaces[side].getWorldPosition(_hand);
      if (_hand.distanceTo(this.crystalAt) > CLAIM_REACH) continue;
      near = true;
      if (this.input.xr.gamepads[side]?.getButtonPressed(InputComponent.Squeeze)) {
        squeezing = true;
        this.crushHand = side;
        break;
      }
      this.crushHand = side;
    }
    if (near && !this.near) this.buzzSide(this.crushHand, 0.3, 40); // "you can grab this"
    this.near = near;
    browserPlay.nearAltar = near;
    if (squeezing) {
      this.crush = Math.min(1, this.crush + dt / CRUSH.time);
      this.buzzSide(this.crushHand, 0.15 + 0.85 * this.crush, 40);
      const step = Math.floor(this.crush * 3);
      if (step > this.crushStep && step < 3) this.game?.audio.play('chargeStep', 1, 1.1 + 0.35 * step);
      this.crushStep = step;
    } else {
      this.crush = Math.max(0, this.crush - dt * 2);
      this.crushStep = Math.floor(this.crush * 3);
    }
    if (this.crush < 1 || !firePuzzle.claim()) return;

    // Crushed. The level is yours now; the blast follows the silence.
    const from = this.aim?.earnedOf('ice') ?? 1;
    const level = this.aim?.earn('ice') ?? -1;
    // Looked up here: SpellDialSystem is registered after this system, so not in init.
    this.dial ??= this.world.getSystem(SpellDialSystem);
    if (level > 0) this.dial?.showEarned(from, level);
    this.game?.audio.play('iceShatter', 1.2, 1.6);
    this.game?.audio.duck(0.06, CRUSH.hush);
    this.buzzSide(this.crushHand, 1, 120);
    this.blastIn = CRUSH.hush;
    this.glowHand = this.crushHand;
    this.castsAtClaim = this.aim?.casts ?? -1;
    this.flarePending = true;
    if (firePuzzle.both) {
      // Both puzzles this wave: Deep Frost until the end of the next wave.
      deepFrost.start();
      this.game?.audio.play('chargeStep', 1.2, 0.7);
      console.log('[altar] Deep Frost: ice does more damage and freezes longer until the next wave is cleared');
    }
    this.crush = 0;
    this.crushStep = 0;
    console.log(`[altar] claimed: ice level ${level < 0 ? 'already at the top' : level}`);
  }

  /** After the silence: frost blasts out from you and freezes the enemies it reaches. */
  private updateBlast(dt: number): void {
    if (this.blastIn >= 0) {
      this.blastIn -= dt;
      if (this.blastIn < 0) {
        this.camera.getWorldPosition(_cam);
        const pool = impField.pool;
        const frozen = pool ? hitCircle(pool, _cam.x, _cam.z, CRUSH.radius, SHOCK_EFFECT) : 0;
        const audio = this.game?.audio;
        audio?.play('bossSlam', 0.7, 1.4);
        audio?.play('iceFreeze', 1.6, 0.7);
        audio?.play('chargeStep', 1, 2);
        this.buzz(1, 300);
        this.shock.position.set(_cam.x, groundHeightAt(_cam.x, _cam.z) + 0.05, _cam.z);
        this.shockAge = 0;
        console.log(`[altar] frost blast: ${frozen} frozen`);
      }
    }
    if (this.shockAge < 0) return;
    this.shockAge += dt;
    const f = Math.min(1, this.shockAge / CRUSH.ringTime);
    const out = 1 - (1 - f) * (1 - f) * (1 - f);
    this.shock.visible = f < 1;
    this.shock.scale.setScalar(0.3 + CRUSH.radius * out);
    this.shockMaterial.opacity = 0.9 * (1 - f);
    if (f >= 1) this.shockAge = -1;
  }

  /** 10x item 2: the claiming hand glows for the rest of the round, and flares on the first cast after. */
  private drawHand(dt: number): void {
    // Deep Frost keeps it glowing (deeper blue) until the power-up ends.
    const on = (firePuzzle.state === ALTAR_STATE.spent || deepFrost.active) && this.castsAtClaim >= 0;
    this.handGlowMaterial.color.copy(deepFrost.active ? DEEP : ICE);
    if (!on) { this.handGlow.visible = false; this.castsAtClaim = -1; this.flarePending = false; return; }
    if (this.flarePending && (this.aim?.casts ?? 0) > this.castsAtClaim) {
      // The first cast at the new level (only that one): a flare, a bright sound, a strong buzz.
      this.flarePending = false;
      this.flare = 1;
      this.game?.audio.play('chargeStep', 1.2, 2.2);
      this.game?.audio.play('iceShatter', 0.6, 1.5);
      this.buzzSide(this.glowHand, 1, 150);
    }
    this.flare = Math.max(0, this.flare - dt * 2);
    this.player.gripSpaces[this.glowHand].getWorldPosition(_hand);
    this.handGlow.position.copy(_hand);
    this.handGlow.visible = true;
    this.handGlow.scale.setScalar((deepFrost.active ? 1.4 : 1) + 0.15 * Math.sin(this.clock * 5) + 2 * this.flare); // small: a hand is often near your face
    this.handGlowMaterial.opacity = 0.35 + 0.5 * this.flare;
  }

  /**
   * The ice core going in, over the crystal's normal look: it drops into the
   * slot (a heavy click), frost climbs the stone, then it grows up into the crystal.
   */
  private drawSeat(t: number): void {
    const a = this.seatAge;
    const slotY = ALTAR.height + SEAT.slot;
    // Where the normal look wants the crystal: the grow ends there.
    const toY = this.crystal.position.y;
    _toScale.copy(this.crystal.scale);
    this.crystal.visible = true;
    if (a < SEAT.drop) {
      const f = a / SEAT.drop;
      // From where it was let go (in the stone's space now: it may still be rising) into the slot.
      this.riser.updateWorldMatrix(true, false);
      this.riser.worldToLocal(_seatAt.copy(this.seatFrom));
      this.crystal.position.lerpVectors(_seatAt, _from.set(0, slotY, 0), f * f); // falls, faster and faster
      this.crystal.scale.set(CORE_SCALE, CORE_SCALE * CORE_LOOK.stretch, CORE_SCALE);
      this.glow.visible = false;
      this.frostClimb.visible = false;
      return;
    }
    if (!this.seatClicked) {
      this.seatClicked = true;
      const audio = this.game?.audio;
      audio?.play('heavyStep', 1.6, 0.7); // the clunk of it seating
      audio?.play('iceSmash', 1.1, 0.75);
      this.buzz(0.9, 140);
    }
    const climb = Math.min(1, (a - SEAT.drop) / SEAT.climb);
    const grow = Math.max(0, (a - SEAT.drop - SEAT.climb) / SEAT.grow);
    const g = grow * grow * (3 - 2 * grow);
    this.crystal.position.set(0, slotY + (toY - slotY) * g, 0);
    this.crystal.scale.set(
      CORE_SCALE + (_toScale.x - CORE_SCALE) * g,
      CORE_SCALE * CORE_LOOK.stretch + (_toScale.y - CORE_SCALE * CORE_LOOK.stretch) * g,
      CORE_SCALE + (_toScale.z - CORE_SCALE) * g,
    );
    this.glow.visible = grow > 0;
    this.glowMaterial.opacity *= g;
    // Frost climbs the stone from the foot to the top, then fades as the crystal grows.
    this.frostClimb.visible = true;
    this.frostClimb.scale.set(1, Math.max(0.001, climb * climb * (3 - 2 * climb)), 1);
    this.frostClimbMaterial.opacity = 0.35 * (1 - g) * (0.85 + 0.15 * Math.sin(t * 9));
  }

  /** 10x item 3: enemies near a frozen brazier walk slowed (the cold reaches them). */
  private chillImps(): void {
    const p = impField.pool;
    const shown = chillShown.value;
    const sealed = firePuzzle.firesBurn;
    const r2 = CHILL.radius * CHILL.radius;
    for (let k = 0; k < BRAZIER_SPOTS.length; k++) {
      const cold = sealed ? firePuzzle.frozenAmount(k) : 1;
      if (k === 0) shown.x = cold; else if (k === 1) shown.y = cold; else if (k === 2) shown.z = cold; else shown.w = cold;
      if (!p || cold <= 0) continue;
      const bx = BRAZIER_SPOTS[k].x, bz = BRAZIER_SPOTS[k].z;
      for (let i = 0; i < p.max; i++) {
        if (!p.alive[i] || p.dying[i] > 0) continue;
        const dx = p.x[i] - bx, dz = p.z[i] - bz;
        if (dx * dx + dz * dz < r2 && p.slow[i] < CHILL.hold) p.slow[i] = CHILL.hold;
      }
    }
  }

  /** 10x item 4: each burning brazier crackles, louder the nearer you are; a frozen one goes quiet. */
  private fireSounds(): void {
    const audio = this.game?.audio;
    if (!audio) return;
    this.camera.getWorldPosition(_cam);
    const sealed = firePuzzle.firesBurn;
    for (let i = 0; i < BRAZIER_SPOTS.length; i++) {
      const burning = sealed ? 1 - firePuzzle.frozenAmount(i) : 0;
      const b = BRAZIER_SPOTS[i];
      const d = Math.hypot(_cam.x - b.x, _cam.z - b.z);
      const near = 0.35 + 0.65 * Math.max(0, 1 - d / FIRE_SOUND.near);
      audio.setLoop(FIRE_KEYS[i], 'fireLoop', burning * near * FIRE_SOUND.loud, FIRE_SOUND.pitches[i]);
    }
  }

  private buzzSide(side: 'left' | 'right', strength: number, ms: number): void {
    const actuator = this.input.xr.gamepads[side]?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(strength, ms).catch(() => {});
  }

  private buzz(strength: number, ms: number): void {
    for (const side of ['left', 'right'] as const) {
      const actuator = this.input.xr.gamepads[side]?.gamepad?.hapticActuators?.[0] as
        { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
      actuator?.pulse?.(strength, ms).catch(() => {});
    }
  }
}
