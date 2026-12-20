/**
 * Phase 13 S7 (devlog/Phase_13_StartScreens/Plan.md): the spell dial and the
 * spell label, after Project Flowerbed's tool dial and tool chip (ideas only).
 *
 * - **Dial**: press B during play. Five round tiles open in front of the right
 *   controller (Ice on top, then clockwise Thunder, Meteor, Beam, Snare,
 *   Glacier), each with its level. Pick one by
 *   1. pointing the right ray at it and pulling the trigger,
 *   2. touching it with the right controller and pulling the trigger, or
 *   3. flicking the right stick toward it and letting the stick go, or
 *   4. holding B, pushing the stick toward it and letting go of B.
 *   A tap leaves it open; B again closes it without a change. Letting go of a
 *   held B with the stick in the middle closes it without a change. While it
 *   is open the aim is off and the right stick doesn't turn you; the game
 *   keeps running. The dial moves with you, so running doesn't leave it behind.
 * - **Spell chip** (S11): always on while you play, on top of the right
 *   controller like a watch: the spell's name, a level badge and the imps
 *   left. (S7 showed a label for 2 s after a change instead.)
 *
 * Owner 2026-12-14: the dial moved from A to B, and A jumps again (IWSDK's
 * default, `enableJumping: true` in iwsdk.config.json). B used to be
 * "next spell"; the dial replaces it.
 */
import {
  createSystem, type Entity, InputComponent, Object3D, RayInteractable, TurnSystem, type UIKitMLAsset, Vector3, VisibilityState,
} from '@iwsdk/core';
import { PanelKitSystem } from './PanelKitSystem.js';
import { TitleSystem } from './TitleSystem.js';
import { AimSystem } from '../aim/AimSystem.js';
import { PICKABLE_ELEMENTS } from '../abilities/AbilityManager.js';
import { ELEMENT_META } from '../config/settings.js';
import { GameState } from '../game/GameState.js';
import { GameSystem } from '../game/GameSystem.js';

type El = { setProperties(p: Record<string, unknown>): void; addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void };
type Pausable = { stop(): void; play(): void; isPaused: boolean };

/** Ring order, from the top, clockwise (matches spell-dial.uikitml). */
/** Owner 2026-12-13: no Glacier tile; ice levels 9-10 cast the Glacial Crown. Five tiles, an even pentagon. */
const RING = ['ice', 'thunder', 'meteor', 'beam', 'snare'] as const;
const NAMES: Record<string, string> = { ice: 'Ice', thunder: 'Thunder', meteor: 'Meteor', beam: 'Beam', snare: 'Snare' };
/** Tile top-left corners in the 44 cm dial (cm), as in the uikitml; tiles are 11 cm. */
const TILE_AT: ReadonlyArray<readonly [number, number]> = [[16.5, 1.5], [30.77, 11.86], [25.32, 28.64], [7.68, 28.64], [2.23, 11.86]];

/** Tile backgrounds: normal, and the tile in focus (as in spell-dial.uikitml). */
const TILE_DARK = 'rgba(3, 4, 8, 0.94)';
const TILE_LIT = 'rgba(40, 32, 14, 0.96)';
/** Dial: 44 cm authored, shown ~24 cm wide, this far ahead of the right controller and up (m). */
const DIAL_SCALE = 0.55;
const DIAL_AHEAD = 0.22;
const DIAL_UP = 0.05;
/** Touching: the controller this close (m) to a tile's centre. */
const TOUCH_R = 0.045;
/** Flick: the stick pushed this far picks a direction; back under REST it is let go. */
const FLICK = 0.6;
const REST = 0.25;
/** B held longer than this (s) is a hold: letting go picks. Shorter is a tap. */
const HOLD = 0.3;

/** Spell chip on the right controller: scale, place and tilt, like the left wrist panel (GameHud). */
const CHIP_SCALE = 0.22;
const CHIP_POS = new Vector3(0, 0.045, 0.05);
const CHIP_TILT = -0.95;
/** Phase 14: after an altar claim the chip shows "L1 > L2", grown, for this long (s). */
const EARNED_SHOW = 3;
const EARNED_GROW = 0.7;

const _v = new Vector3();
const _head = new Vector3();
const _fwd = new Vector3();
const _tip = new Vector3();

export class SpellDialSystem extends createSystem({}) {
  /** Public for tests. */
  public open = false;
  /** Tile in focus (ring index), or -1. */
  public focus = -1;
  private dial: UIKitMLAsset | undefined;
  private dialHolder = new Object3D();
  private dialEntity: Entity | undefined;
  private label: UIKitMLAsset | undefined;
  private labelHolder = new Object3D();
  private el: Record<string, El | null> = {};
  /** Tile centres in the holder's own space (m, before its scale). */
  private tileLocal = TILE_AT.map(([x, y]) => new Vector3((x + 5.5 - 22) / 100, (22 - (y + 5.5)) / 100, 0));
  private flicked = -1;
  /** Dial position minus the player's position at open (m): it rides along. */
  private fromPlayer = new Vector3();
  /** B held since it opened the dial (s); -1 when this press didn't open it. */
  private bHeld = -1;
  private triggerWas = false;
  private chipShown = false;
  /** Seconds left showing a level just earned (0 = normal). */
  private earnedLeft = 0;
  private lastImps = -1;
  private lastElement = '';
  private lastLevel = -1;
  private shownCurrent = '';
  private kit: PanelKitSystem | undefined;
  private aim: AimSystem | undefined;
  private title: TitleSystem | undefined;
  private game: GameSystem | undefined;
  private turn: Pausable | undefined;

  init(): void {
    void this.build();
  }

  private async build(): Promise<void> {
    const [dial, label] = await Promise.all([
      this.world.assets.instantiate<UIKitMLAsset>('spell-dial'),
      this.world.assets.instantiate<UIKitMLAsset>('spell-label'),
    ]);
    this.kit = this.world.getSystem(PanelKitSystem);
    this.aim = this.world.getSystem(AimSystem);
    this.title = this.world.getSystem(TitleSystem);
    this.game = this.world.getSystem(GameSystem);
    this.turn = this.world.getSystem(TurnSystem) as unknown as Pausable | undefined;

    this.dial = dial;
    dial.name = 'Spell dial';
    this.dialHolder.name = 'Spell dial holder';
    this.dialHolder.add(dial);
    this.dialHolder.visible = false;
    this.dialEntity = this.world.createTransformEntity(this.dialHolder);
    this.kit?.register(dial);
    for (const id of ['hub-title', 'hub-hint']) this.el[id] = dial.getElementById(id) as El | null;
    RING.forEach((k, i) => {
      const tile = dial.getElementById(`tile-${k}`) as El | null;
      this.el[`tile-${k}`] = tile;
      this.el[`level-${k}`] = dial.getElementById(`level-${k}`) as El | null;
      if (!PICKABLE_ELEMENTS.includes(k)) { tile?.setProperties({ display: 'none' }); return; }
      const enter = () => this.setFocus(i);
      tile?.addEventListener('pointerenter', enter);
      this.cleanupFuncs.push(() => tile?.removeEventListener('pointerenter', enter));
      if (this.kit) this.cleanupFuncs.push(this.kit.button(tile, () => this.pick(i)));
      else tile?.addEventListener('click', () => this.pick(i));
    });

    this.label = label;
    label.name = 'Spell label';
    this.labelHolder.name = 'Spell label holder';
    this.labelHolder.add(label);
    this.labelHolder.visible = false;
    this.labelHolder.position.copy(CHIP_POS);
    this.labelHolder.rotation.x = CHIP_TILT;
    this.labelHolder.scale.setScalar(CHIP_SCALE);
    this.player.gripSpaces.right.add(this.labelHolder); // shown only, never clicked: no entity needed
    this.kit?.register(label);
    for (const id of ['label-dot', 'label-name', 'label-level', 'label-imps']) this.el[id] = label.getElementById(id) as El | null;

    this.cleanupFuncs.push(() => { this.dialEntity?.dispose(); this.labelHolder.removeFromParent(); });
  }

  update(delta: number): void {
    const aim = this.aim;
    if (!this.dial || !aim) return;
    const playing = this.title?.mode === 'playing'
      && !this.game?.state?.getValue(GameState, 'over')
      && this.world.visibilityState.peek() !== VisibilityState.NonImmersive;
    const right = this.input.xr.gamepads.right;

    // The dial.
    if (this.open && !playing) this.close();
    if (playing && right?.getButtonDown(InputComponent.B_Button)) {
      if (this.open) { this.bHeld = -1; this.close(); } else { this.openDial(); this.bHeld = 0; }
    }
    if (this.open && right) {
      this.followPlayer();
      aim.setDisabled(true);
      this.handleFlick(right.getAxesValues(InputComponent.Thumbstick));
      if (this.open) this.handleTouch(right.getButtonPressed(InputComponent.Trigger));
      if (this.open) this.handleHold(right.getButtonPressed(InputComponent.B_Button), delta);
    }
    if (!this.open) this.bHeld = -1;

    // The spell chip: on while you play; text only when it changes.
    if (playing !== this.chipShown) {
      this.chipShown = playing;
      if (this.kit) this.kit.pop(this.labelHolder, CHIP_SCALE, playing); else this.labelHolder.visible = playing;
    }
    // Phase 14: a level just earned at the altar: the chip grows and says so.
    if (this.earnedLeft > 0) {
      this.earnedLeft = Math.max(0, this.earnedLeft - delta);
      const t = 1 - this.earnedLeft / EARNED_SHOW;
      const grow = Math.min(1, t * 8) * Math.min(1, (1 - t) * 5);
      if (this.chipShown) this.labelHolder.scale.setScalar(CHIP_SCALE * (1 + EARNED_GROW * grow));
      if (this.earnedLeft === 0) this.lastLevel = -1; // back to the plain label below
    }
    const element = aim.element, level = aim.level;
    if (this.earnedLeft === 0 && (element !== this.lastElement || level !== this.lastLevel)) {
      this.lastElement = element; this.lastLevel = level;
      this.setLabel(element, level);
    }
    const imps = this.game?.state?.getValue(GameState, 'left') ?? 0;
    if (imps !== this.lastImps) {
      this.lastImps = imps;
      this.el['label-imps']?.setProperties({ text: `${imps}` });
    }
  }

  /** Phase 14: show "L<from> > L<to>" on the chip, grown for a moment. */
  showEarned(from: number, to: number): void {
    this.earnedLeft = EARNED_SHOW;
    this.el['label-level']?.setProperties({ text: `L${from} > L${to}` });
  }

  /** Open in front of the right controller, facing your eyes. */
  private openDial(): void {
    const e = this.dialEntity, aim = this.aim;
    if (!e || !aim) return;
    this.open = true;
    this.flicked = -1;
    this.triggerWas = true; // a trigger already held doesn't pick
    aim.setDisabled(true);
    if (this.turn && !this.turn.isPaused) this.turn.stop();
    // Levels and the ring on the current spell.
    RING.forEach((k) => {
      this.el[`level-${k}`]?.setProperties({ text: `L${aim.ceilingOf(k)}` });
    });
    this.el[`level-${aim.element}`]?.setProperties({ text: `L${aim.level}` });
    this.markCurrent(aim.element);
    // Every tile dark, then light the current spell: nothing left over from last time.
    this.focus = -1;
    RING.forEach((k) => this.el[`tile-${k}`]?.setProperties({ backgroundColor: TILE_DARK }));
    this.setFocus(RING.indexOf(aim.element as (typeof RING)[number]));
    const grip = this.player.gripSpaces.right;
    grip.getWorldPosition(_v);
    this.camera.getWorldPosition(_head);
    _fwd.subVectors(_v, _head).setY(0);
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1);
    _fwd.normalize();
    this.dialHolder.position.copy(_v).addScaledVector(_fwd, DIAL_AHEAD);
    this.dialHolder.position.y += DIAL_UP;
    this.dialHolder.lookAt(_head); // panels face +Z; Object3D.lookAt turns +Z toward the target
    this.dialHolder.updateMatrixWorld();
    this.player.getWorldPosition(_v);
    this.fromPlayer.subVectors(this.dialHolder.position, _v);
    if (this.kit) this.kit.pop(this.dialHolder, DIAL_SCALE, true); else { this.dialHolder.visible = true; this.dialHolder.scale.setScalar(DIAL_SCALE); }
    if (!e.hasComponent(RayInteractable)) e.addComponent(RayInteractable);
  }

  private close(): void {
    if (!this.open) return;
    this.open = false;
    const e = this.dialEntity;
    if (e?.hasComponent(RayInteractable)) e.removeComponent(RayInteractable);
    if (this.kit) this.kit.pop(this.dialHolder, DIAL_SCALE, false); else this.dialHolder.visible = false;
    if (this.turn?.isPaused) this.turn.play();
    // The aim comes back on, but waits for the trigger to be let go (AimSystem).
    // Not at game over: dying with the dial open used to re-arm the aim there.
    if (this.title?.mode === 'playing' && !this.game?.state?.getValue(GameState, 'over')) this.aim?.setDisabled(false);
  }

  /** Choose ring tile `i`: that spell is aimed now; the dial closes. */
  private pick(i: number): void {
    if (!this.open || i < 0) return;
    const k = RING[i];
    if (this.aim && PICKABLE_ELEMENTS.includes(k) && this.aim.element !== k) this.aim.element = k;
    this.close();
  }

  /** Running moves the player; the dial keeps its place in front of you. */
  private followPlayer(): void {
    this.player.getWorldPosition(_v);
    this.dialHolder.position.copy(_v).add(this.fromPlayer);
    this.dialHolder.updateMatrixWorld();
  }

  /** Hold B, aim with the stick, let go of B: picks the stick's tile. A tap keeps it open. */
  private handleHold(bDown: boolean, delta: number): void {
    if (this.bHeld < 0) return;
    if (bDown) { this.bHeld += delta; return; }
    const held = this.bHeld;
    this.bHeld = -1;
    if (held < HOLD) return; // a tap: stays open
    if (this.flicked >= 0) { const i = this.flicked; this.flicked = -1; this.pickWithFeel(i); } else this.close();
  }

  /** Stick pushed toward a tile focuses it; let go and it is picked. */
  private handleFlick(axes: { x: number; y: number } | undefined): void {
    if (!axes) return;
    const mag = Math.hypot(axes.x, axes.y);
    if (mag >= FLICK) {
      // Up on the stick is -y; angle from the top, clockwise.
      const a = Math.atan2(axes.x, -axes.y);
      const n = RING.length;
      const i = ((Math.round(a / ((2 * Math.PI) / n)) % n) + n) % n;
      if (PICKABLE_ELEMENTS.includes(RING[i])) { this.flicked = i; this.setFocus(i); }
    } else if (mag < REST && this.flicked >= 0) {
      const i = this.flicked;
      this.flicked = -1;
      this.pickWithFeel(i);
    }
  }

  /** The right controller touching a tile focuses it; the trigger picks it. */
  private handleTouch(trigger: boolean): void {
    const press = trigger && !this.triggerWas;
    this.triggerWas = trigger;
    this.player.gripSpaces.right.getWorldPosition(_tip);
    let near = -1, best = TOUCH_R;
    for (let i = 0; i < RING.length; i++) {
      if (!PICKABLE_ELEMENTS.includes(RING[i])) continue;
      _v.copy(this.tileLocal[i]);
      this.dialHolder.localToWorld(_v);
      const d = _v.distanceTo(_tip);
      if (d < best) { best = d; near = i; }
    }
    if (near >= 0) {
      if (near !== this.focus) this.setFocus(near);
      if (press) this.pickWithFeel(near);
    }
  }

  /** A pick that didn't come through a UIKit click: same chime and buzz. */
  private pickWithFeel(i: number): void {
    this.game?.audio?.play('uiConfirm');
    const actuator = this.input.xr.gamepads.right?.gamepad?.hapticActuators?.[0] as
      { pulse?: (value: number, duration: number) => Promise<boolean> } | undefined;
    actuator?.pulse?.(0.35, 25).catch(() => {});
    this.pick(i);
  }

  private setFocus(i: number): void {
    if (i === this.focus) return;
    const prev = this.focus;
    this.focus = i;
    if (prev >= 0) this.el[`tile-${RING[prev]}`]?.setProperties({ backgroundColor: TILE_DARK });
    if (i < 0) return;
    const k = RING[i];
    this.el[`tile-${k}`]?.setProperties({ backgroundColor: TILE_LIT });
    this.el['hub-title']?.setProperties({ text: NAMES[k] });
    this.el['hub-hint']?.setProperties({ text: (ELEMENT_META as Record<string, { label: string }>)[k]?.label ?? '' });
    if (prev >= 0) this.game?.audio?.play('uiTick');
  }

  /** Gold ring on the spell you have now. */
  private markCurrent(k: string): void {
    if (this.shownCurrent) this.el[`tile-${this.shownCurrent}`]?.setProperties({ borderColor: 'rgba(226, 187, 112, 0.35)', borderWidth: 0.35 });
    this.shownCurrent = k;
    this.el[`tile-${k}`]?.setProperties({ borderColor: '#ffe299', borderWidth: 0.7 });
  }

  private setLabel(element: string, level: number): void {
    const meta = (ELEMENT_META as Record<string, { accent: string }>)[element];
    this.el['label-name']?.setProperties({ text: NAMES[element] ?? element });
    this.el['label-level']?.setProperties({ text: `L${level}` });
    if (meta) this.el['label-dot']?.setProperties({ backgroundColor: meta.accent });
  }
}
