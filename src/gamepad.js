// Full 360° Dual-Stick Gamepad & Force-Feedback Rumble Controller for STARBLADE
// Supports Xbox, PlayStation DualSense/DualShock, Switch Pro, 8BitDo & Steam Deck via Standard Gamepad API.

const DEADZONE = 0.22;

export class GamepadController {
  constructor(game, onStatusChange = null) {
    this.game = game;
    this.onStatusChange = onStatusChange;
    this.activePadId = null;
    this.activePadIndex = -1;
    this.prevButtons = [];
    this.usingVirtualMove = false;
    this.usingGamepadAttack = false;
    this.rafId = 0;

    this._installRumbleHooks();
    this._bindEvents();
    this._loop();
  }

  _bindEvents() {
    window.addEventListener("gamepadconnected", ev => {
      this.activePadIndex = ev.gamepad.index;
      this.activePadId = ev.gamepad.id;
      this.onStatusChange?.(this.getStatus(), true);
      this.rumble(140, 0.25, 0.55);
    });
    window.addEventListener("gamepaddisconnected", ev => {
      if (ev.gamepad.index === this.activePadIndex) {
        this.activePadIndex = -1;
        this.activePadId = null;
        this._clearVirtualInputs();
        this.onStatusChange?.(this.getStatus(), false);
      }
    });
  }

  _installRumbleHooks() {
    const g = this.game;
    if (!g || g.__gamepadRumbleHooked) return;
    g.__gamepadRumbleHooked = true;

    const origParry = g.audio.playParry.bind(g.audio);
    g.audio.playParry = (...args) => {
      this.rumble(145, 0.55, 0.9);
      return origParry(...args);
    };

    const origHurt = g.audio.playPlayerHurt.bind(g.audio);
    g.audio.playPlayerHurt = (...args) => {
      this.rumble(210, 0.85, 0.65);
      return origHurt(...args);
    };

    const origUlt = g.audio.playUlt.bind(g.audio);
    g.audio.playUlt = (...args) => {
      this.rumble(320, 0.95, 0.85);
      return origUlt(...args);
    };

    const origHit = g.audio.playHit.bind(g.audio);
    g.audio.playHit = (crit, ...rest) => {
      this.rumble(crit ? 85 : 42, crit ? 0.38 : 0.14, crit ? 0.6 : 0.25);
      return origHit(crit, ...rest);
    };

    const origBoom = g.audio.playBarrelBoom?.bind(g.audio);
    if (origBoom) {
      g.audio.playBarrelBoom = (...args) => {
        this.rumble(240, 0.85, 0.7);
        return origBoom(...args);
      };
    }
  }

  _getPad() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (this.activePadIndex >= 0 && pads[this.activePadIndex]) return pads[this.activePadIndex];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) {
        this.activePadIndex = i;
        this.activePadId = pads[i].id;
        return pads[i];
      }
    }
    return null;
  }

  getStatus() {
    const pad = this._getPad();
    return {
      connected: !!pad,
      name: pad ? pad.id : "未连接手柄",
      hasRumble: !!(pad && pad.vibrationActuator && typeof pad.vibrationActuator.playEffect === "function"),
    };
  }

  rumble(duration = 120, strong = 0.4, weak = 0.6) {
    const pad = this._getPad();
    if (!pad || !pad.vibrationActuator || typeof pad.vibrationActuator.playEffect !== "function") return false;
    pad.vibrationActuator.playEffect("dual-rumble", {
      startDelay: 0,
      duration,
      weakMagnitude: Math.max(0, Math.min(1, weak)),
      strongMagnitude: Math.max(0, Math.min(1, strong)),
    }).catch(() => {});
    return true;
  }

  _clearVirtualInputs() {
    const g = this.game;
    if (!g) return;
    if (this.usingVirtualMove) {
      g.keys.delete("KeyW");
      g.keys.delete("KeyA");
      g.keys.delete("KeyS");
      g.keys.delete("KeyD");
      this.usingVirtualMove = false;
    }
    if (this.usingGamepadAttack) {
      g.lmbDown = false;
      this.usingGamepadAttack = false;
    }
    if (this.wasRunning) g.keys.delete("ShiftLeft");
    this.running = this.wasRunning = false;
  }

  _pressed(pad, idx) {
    const cur = !!(pad.buttons[idx] && (pad.buttons[idx].pressed || pad.buttons[idx].value > 0.45));
    const prev = !!this.prevButtons[idx];
    return cur && !prev;
  }

  _held(pad, idx) {
    return !!(pad.buttons[idx] && (pad.buttons[idx].pressed || pad.buttons[idx].value > 0.45));
  }

  _loop() {
    this.rafId = requestAnimationFrame(() => this._loop());
    const pad = this._getPad();
    if (!pad) return;
    const g = this.game;
    if (!g) return;

    if (g.mode === "playing" && g.world?.blocksCombatInput) {
      this._clearVirtualInputs();
      this.prevButtons = pad.buttons.map(b => b.pressed || b.value > 0.45);
      return;
    }

    // Start / Options -> Pause toggle
    if (this._pressed(pad, 9)) {
      if (g.mode === "playing" || g.mode === "paused") g.togglePause();
      else if (g.mode === "title") g.startRun(false);
    }

    // Upgrade Draft Navigation via Gamepad! (X=1, Y=2, B=3, LB/Reroll)
    if (g.mode === "upgrade") {
      this._clearVirtualInputs();
      if (this._pressed(pad, 2) || this._pressed(pad, 14)) g.pickUpgrade(0);
      else if (this._pressed(pad, 0) || this._pressed(pad, 12)) g.pickUpgrade(1);
      else if (this._pressed(pad, 1) || this._pressed(pad, 15)) g.pickUpgrade(2);
      else if (this._pressed(pad, 3) || this._pressed(pad, 4)) g.rerollDraft?.();
      this.prevButtons = pad.buttons.map(b => b.pressed || b.value > 0.45);
      return;
    }

    // End Screen quick restart with A (uses restartRun so Daily Trial replays Daily Trial!)
    if ((g.mode === "gameover" || g.mode === "victory") && this._pressed(pad, 0)) {
      if (typeof g.restartRun === "function") g.restartRun();
      else g.startRun(false);
      this.prevButtons = pad.buttons.map(b => b.pressed || b.value > 0.45);
      return;
    }

    if (g.mode !== "playing") {
      this._clearVirtualInputs();
      this.prevButtons = pad.buttons.map(b => b.pressed || b.value > 0.45);
      return;
    }

    // 1. Left Stick + D-Pad Movement
    const lx = pad.axes[0] || 0;
    const ly = pad.axes[1] || 0;
    const up = ly < -DEADZONE || this._held(pad, 12);
    const down = ly > DEADZONE || this._held(pad, 13);
    const left = lx < -DEADZONE || this._held(pad, 14);
    const right = lx > DEADZONE || this._held(pad, 15);

    if (up || down || left || right) {
      this.usingVirtualMove = true;
      up ? g.keys.add("KeyW") : g.keys.delete("KeyW");
      down ? g.keys.add("KeyS") : g.keys.delete("KeyS");
      left ? g.keys.add("KeyA") : g.keys.delete("KeyA");
      right ? g.keys.add("KeyD") : g.keys.delete("KeyD");
    } else if (this.usingVirtualMove) {
      g.keys.delete("KeyW"); g.keys.delete("KeyA"); g.keys.delete("KeyS"); g.keys.delete("KeyD");
      this.usingVirtualMove = false;
    }

    // 2. Right Stick 360° Twin-Stick Aim (falls back to Left Stick direction if right stick idle)
    const rx = pad.axes[2] || 0;
    const ry = pad.axes[3] || 0;
    const aimMag = Math.hypot(rx, ry);
    const moveMag = Math.hypot(lx, ly);
    if (aimMag > DEADZONE || (moveMag > 0.35 && this.usingVirtualMove)) {
      const ax = aimMag > DEADZONE ? rx : lx;
      const ay = aimMag > DEADZONE ? ry : ly;
      const ang = Math.atan2(ay, ax);
      const heroScreenX = (g.player.x - g.camX) * g.camScale + g.viewW * 0.5;
      const heroScreenY = (g.player.y - g.camY) * g.camScale + g.viewH * 0.5;
      g.mouseX = heroScreenX + Math.cos(ang) * 180;
      g.mouseY = heroScreenY + Math.sin(ang) * 180;
    }

    // 3. Combat Buttons
    const atkHeld = this._held(pad, 7) || this._held(pad, 2); // RT / X(Square)
    if (atkHeld) {
      g.audio.unlock();
      g.lmbDown = true;
      this.usingGamepadAttack = true;
      if (this._pressed(pad, 7) || this._pressed(pad, 2)) g.buffers.slash = 0.14;
    } else if (this.usingGamepadAttack) {
      g.lmbDown = false;
      this.usingGamepadAttack = false;
    }

    if (this._pressed(pad, 6) || this._pressed(pad, 1)) {
      g.audio.unlock();
      g.buffers.parry = 0.16; // LT / B(Circle)
    }
    if (this._pressed(pad, 4)) window.__STARBLADE_HOTSWAP__?.(1); // LB：换背后那把
    const guardHeld = this._held(pad, 6) || this._held(pad, 1);
    if (guardHeld) g.rmbDown = true;
    else if (this.wasGuarding) g.rmbDown = false;
    this.wasGuarding = guardHeld;
    if (g.tutorial?.active && this._pressed(pad, g.tutorial.completed ? 0 : 3)) { g.tutorial.confirm(); return; } // 练完按 A 进城，卡久了按 Y 跳过一步
    if (this._pressed(pad, 0) || this._pressed(pad, 5)) {
      g.audio.unlock();
      g.buffers.dash = 0.14; // A(Cross) / RB
    }
    if (this._pressed(pad, 3)) {
      g.audio.unlock();
      g.buffers.ult = 0.16; // Y(Triangle)，按住是瞄准
    }
    if (this._held(pad, 3)) g.keys.add("KeyQ");
    else if (this.wasAimingUlt) g.keys.delete("KeyQ");
    this.wasAimingUlt = this._held(pad, 3);
    // L3：按一下开始加速跑，停下来就结束
    if (this._pressed(pad, 10)) this.running = !this.running;
    if (!this.usingVirtualMove) this.running = false;
    if (this.running) g.keys.add("ShiftLeft");
    else if (this.wasRunning) g.keys.delete("ShiftLeft");
    this.wasRunning = this.running;
    if (this._pressed(pad, 11)) {
      // R3 -> Finisher (X)
      if ("finisher" in g.buffers) g.buffers.finisher = 0.16;
      else window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyX" }));
    }

    this.prevButtons = pad.buttons.map(b => b.pressed || b.value > 0.45);
  }
}
