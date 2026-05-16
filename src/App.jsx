import React, { useEffect, useMemo, useRef, useState } from "react";

const WIDTH = 960;
const HEIGHT = 600;
const FLOOR_Y = 540;
const PLAYER_W = 34;
const PLAYER_H = 50;
const ENEMY_W = 32;
const ENEMY_H = 46;
const BASE_MOVE = 4.4;
const BASE_JUMP = -11.5;
const GRAVITY = 0.66;
const FRICTION = 0.82;
const ROUND_TIME = 75;
const WIN_SCORE = 6;
const WAVE_CLEAR_DELAY = 120;
const PICKUP_RESPAWN_MIN = 5 * 60;
const PICKUP_RESPAWN_MAX = 8 * 60;

const MODE_VS = "versus";
const MODE_COOP = "coop";

const keysDown = new Set();

const controls = {
  p1: {
    left: ["a", "A"],
    right: ["d", "D"],
    jump: ["w", "W"],
    attack: ["f", "F", " "],
    dash: ["g", "G"],
  },
  p2: {
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    jump: ["ArrowUp"],
    attack: ["Enter", "m", "M", "0"],
    dash: ["Shift", "ShiftLeft", "ShiftRight"],
  },
};

const levelConfigs = [
  {
    id: 1,
    name: "Neon Ruins",
    subtitle: "Kaltes Blau, leichte erste Wellen und saubere Sicht.",
    gradientTop: "#143b7a",
    gradientBottom: "#040912",
    floorColor: "#1e293b",
    stripeA: "rgba(96,165,250,0.18)",
    stripeB: "rgba(255,255,255,0.04)",
    enemyTint: "#93c5fd",
    wavesToAdvance: 3,
    baseEnemyCount: 2,
  },
  {
    id: 2,
    name: "Inferno Yard",
    subtitle: "Glutrot, dichter, aggressiver und voller Druck.",
    gradientTop: "#571c00",
    gradientBottom: "#14050a",
    floorColor: "#3b1d12",
    stripeA: "rgba(251,146,60,0.20)",
    stripeB: "rgba(127,29,29,0.15)",
    enemyTint: "#fdba74",
    wavesToAdvance: 3,
    baseEnemyCount: 3,
  },
  {
    id: 3,
    name: "Void Reactor",
    subtitle: "Schwarzer Himmel, mehr Chaos und die dicksten Waves.",
    gradientTop: "#2a1557",
    gradientBottom: "#030712",
    floorColor: "#1e1b4b",
    stripeA: "rgba(167,139,250,0.22)",
    stripeB: "rgba(59,130,246,0.08)",
    enemyTint: "#c4b5fd",
    wavesToAdvance: 999,
    baseEnemyCount: 4,
  },
];

const weaponPresets = {
  pistol: {
    label: "Pistole",
    ammo: 14,
    color: "#cbd5e1",
    accent: "#f8fafc",
  },
  laser: {
    label: "Laser",
    ammo: 8,
    color: "#22d3ee",
    accent: "#a5f3fc",
  },
  lightsaber: {
    label: "Lichtschwert",
    ammo: 18,
    color: "#34d399",
    accent: "#a7f3d0",
  },
  flamethrower: {
    label: "Flammenwerfer",
    ammo: 24,
    color: "#f97316",
    accent: "#fdba74",
  },
  chainsaw: {
    label: "Motorsaege",
    ammo: 20,
    color: "#ef4444",
    accent: "#fecaca",
  },
  bazooka: {
    label: "Super Bazooka",
    ammo: 3,
    color: "#fb923c",
    accent: "#fde68a",
  },
};

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function isPressed(binding) {
  return binding.some((key) => keysDown.has(key));
}

function overlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function rect(entity) {
  return { x: entity.x, y: entity.y, width: entity.width, height: entity.height };
}

function center(entity) {
  return { x: entity.x + entity.width / 2, y: entity.y + entity.height / 2 };
}

function createStar() {
  return {
    x: rand(0, WIDTH),
    y: rand(0, HEIGHT * 0.45),
    r: rand(1, 2.5),
    a: rand(0.2, 0.9),
  };
}

function createPlayer(id, x, color) {
  return {
    id,
    x,
    y: FLOOR_Y - PLAYER_H,
    vx: 0,
    vy: 0,
    width: PLAYER_W,
    height: PLAYER_H,
    color,
    hp: 100,
    grounded: true,
    direction: id === 1 ? 1 : -1,
    attackTimer: 0,
    hitFlash: 0,
    stun: 0,
    dashCooldown: 0,
    combo: 0,
    weapon: null,
    alive: true,
  };
}

function createEnemy(id, levelIndex, waveNumber) {
  const level = levelConfigs[levelIndex];
  const side = id % 2 === 0 ? 1 : -1;
  return {
    id: `enemy-${id}-${waveNumber}`,
    x: side === 1 ? 90 + (id % 3) * 80 : WIDTH - 170 - (id % 3) * 80,
    y: FLOOR_Y - ENEMY_H,
    vx: 0,
    vy: 0,
    width: ENEMY_W,
    height: ENEMY_H,
    hp: 38 + levelIndex * 10 + waveNumber * 2,
    maxHp: 38 + levelIndex * 10 + waveNumber * 2,
    grounded: true,
    direction: side,
    color: level.enemyTint,
    hitFlash: 0,
    stun: 0,
    attackCooldown: 24,
    alive: true,
  };
}

function createPickup() {
  const types = Object.keys(weaponPresets);
  const type = types[Math.floor(rand(0, types.length))];
  return {
    type,
    x: rand(120, WIDTH - 180),
    y: FLOOR_Y - 28,
    width: 58,
    height: 18,
  };
}

function createPickupTimer() {
  return Math.floor(rand(PICKUP_RESPAWN_MIN, PICKUP_RESPAWN_MAX));
}

function createInitialState(mode) {
  return {
    mode,
    players: [
      createPlayer(1, 160, "#60a5fa"),
      createPlayer(2, mode === MODE_VS ? 760 : 240, "#f43f5e"),
    ],
    enemies: [],
    projectiles: [],
    effects: [],
    particles: [],
    pickup: null,
    pickupTimer: 2 * 60,
    wave: 1,
    waveCooldown: 0,
    levelIndex: 0,
    levelWaveProgress: 0,
    roundTimer: ROUND_TIME * 60,
    roundOver: false,
    resetHandle: null,
  };
}

function readInput(playerIndex, gamepads) {
  const kb = playerIndex === 0 ? controls.p1 : controls.p2;
  const gp = gamepads[playerIndex];
  const axisX = gp?.axes?.[0] ?? 0;

  return {
    left: isPressed(kb.left) || axisX < -0.35,
    right: isPressed(kb.right) || axisX > 0.35,
    jump: isPressed(kb.jump) || !!gp?.buttons?.[0]?.pressed,
    attack: isPressed(kb.attack) || !!gp?.buttons?.[2]?.pressed || !!gp?.buttons?.[5]?.pressed,
    dash: isPressed(kb.dash) || !!gp?.buttons?.[1]?.pressed || !!gp?.buttons?.[4]?.pressed,
  };
}

function weaponDisplay(player) {
  if (!player.weapon) return "Faeuste";
  return `${weaponPresets[player.weapon.type].label} ${player.weapon.ammo}`;
}

function Button({ children, onClick, secondary = false }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "12px 16px",
        borderRadius: 16,
        border: "1px solid rgba(255,255,255,0.12)",
        background: secondary ? "rgba(255,255,255,0.08)" : "#ffffff",
        color: secondary ? "#ffffff" : "#0f172a",
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}

function Card({ title, children }) {
  return (
    <div
      style={{
        borderRadius: 24,
        border: "1px solid rgba(255,255,255,0.10)",
        background: "rgba(255,255,255,0.05)",
        padding: 18,
      }}
    >
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 12 }}>{title}</div>
      <div style={{ color: "rgba(255,255,255,0.82)", lineHeight: 1.55 }}>{children}</div>
    </div>
  );
}

export default function App() {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const attackLatch = useRef([false, false]);
  const dashLatch = useRef([false, false]);
  const scoreboardRef = useRef({ p1: 0, p2: 0 });

  const [stars] = useState(() => Array.from({ length: 70 }, createStar));
  const [mode, setMode] = useState(MODE_VS);
  const [scores, setScores] = useState({ p1: 0, p2: 0 });
  const [winner, setWinner] = useState("");
  const [timeLeft, setTimeLeft] = useState(ROUND_TIME);
  const [status, setStatus] = useState("Waehle unten einen Modus und starte das Chaos.");
  const [gamepadsConnected, setGamepadsConnected] = useState(0);
  const [levelLabel, setLevelLabel] = useState(levelConfigs[0].name);
  const [waveLabel, setWaveLabel] = useState("Wave 1");
  const [playerLoadout, setPlayerLoadout] = useState(["Faeuste", "Faeuste"]);

  const stateRef = useRef(createInitialState(MODE_VS));

  useEffect(() => {
    scoreboardRef.current = scores;
  }, [scores]);

  const clearPendingReset = () => {
    const handle = stateRef.current.resetHandle;
    if (handle) {
      clearTimeout(handle);
      stateRef.current.resetHandle = null;
    }
  };

  const resetGame = (nextMode = mode, keepScore = false) => {
    clearPendingReset();
    const nextScores = keepScore ? { ...scoreboardRef.current } : { p1: 0, p2: 0 };
    stateRef.current = createInitialState(nextMode);
    scoreboardRef.current = nextScores;
    setScores(nextScores);
    setMode(nextMode);
    setWinner("");
    setTimeLeft(ROUND_TIME);
    setLevelLabel(levelConfigs[0].name);
    setWaveLabel(nextMode === MODE_COOP ? "Wave 1" : "Duel");
    setPlayerLoadout(["Faeuste", "Faeuste"]);
    attackLatch.current = [false, false];
    dashLatch.current = [false, false];
    setStatus(
      nextMode === MODE_COOP
        ? "2 vs KI gestartet. Cleart die erste Wave."
        : "1v1 gestartet. Erster bis 6 gewinnt."
    );
  };

  useEffect(() => {
    const blockedKeys = new Set([
      " ",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Enter",
      "Shift",
    ]);

    const onKeyDown = (event) => {
      if (blockedKeys.has(event.key)) {
        event.preventDefault();
      }
      keysDown.add(event.key);
    };

    const onKeyUp = (event) => {
      if (blockedKeys.has(event.key)) {
        event.preventDefault();
      }
      keysDown.delete(event.key);
    };

    const syncPads = () => setGamepadsConnected((navigator.getGamepads?.() || []).filter(Boolean).length);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("gamepadconnected", syncPads);
    window.addEventListener("gamepaddisconnected", syncPads);
    syncPads();

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("gamepadconnected", syncPads);
      window.removeEventListener("gamepaddisconnected", syncPads);
      clearPendingReset();
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;

    const spawnBurst = (x, y, color, amount = 8, spread = 3.6) => {
      const particles = stateRef.current.particles;
      for (let i = 0; i < amount; i += 1) {
        particles.push({
          x,
          y,
          vx: rand(-spread, spread),
          vy: rand(-4.2, 1.4),
          life: rand(14, 30),
          size: rand(2, 6),
          color,
        });
      }
    };

    const damageTarget = (target, amount, knockbackX, knockbackY, flash = "#f59e0b") => {
      target.hp = Math.max(0, target.hp - amount);
      target.vx += knockbackX;
      target.vy = knockbackY;
      target.hitFlash = 8;
      target.stun = Math.max(target.stun, 8);
      spawnBurst(target.x + target.width / 2, target.y + 16, flash, 10);
    };

    const scheduleVersusReset = () => {
      clearPendingReset();
      stateRef.current.resetHandle = setTimeout(() => resetGame(MODE_VS, true), 1300);
    };

    const spawnWave = () => {
      const s = stateRef.current;
      const level = levelConfigs[s.levelIndex];
      const enemyCount = level.baseEnemyCount + Math.min(5, s.wave - 1);
      s.enemies = Array.from({ length: enemyCount }, (_, index) => createEnemy(index, s.levelIndex, s.wave));
      s.waveCooldown = 0;
      setStatus(`${level.name}: Wave ${s.wave} startet mit ${enemyCount} Gegnern.`);
    };

    const maybeAdvanceLevel = () => {
      const s = stateRef.current;
      const level = levelConfigs[s.levelIndex];
      s.levelWaveProgress += 1;
      if (s.levelWaveProgress >= level.wavesToAdvance && s.levelIndex < levelConfigs.length - 1) {
        s.levelIndex += 1;
        s.levelWaveProgress = 0;
        setStatus(`Level Up: ${levelConfigs[s.levelIndex].name} freigeschaltet.`);
      }
    };

    const fireWeapon = (owner, targetList) => {
      const s = stateRef.current;
      const playerCenterY = owner.y + 22;

      if (!owner.weapon) {
        owner.attackTimer = 13;
        const hitbox = {
          x: owner.direction === 1 ? owner.x + owner.width : owner.x - 58,
          y: owner.y + 4,
          width: 58,
          height: owner.height - 8,
        };

        targetList.forEach((target) => {
          if (target.alive && overlap(hitbox, rect(target))) {
            damageTarget(target, 16, owner.direction * 7.2, -4.6);
          }
        });
        return;
      }

      const weapon = owner.weapon;
      const muzzleX = owner.direction === 1 ? owner.x + owner.width + 8 : owner.x - 8;
      const preset = weaponPresets[weapon.type];

      if (weapon.type === "pistol") {
        owner.attackTimer = 8;
        s.projectiles.push({
          ownerId: owner.id,
          kind: "bullet",
          x: muzzleX,
          y: playerCenterY,
          vx: owner.direction * 13,
          vy: 0,
          direction: owner.direction,
          radius: 3,
          color: preset.color,
          damage: 10,
        });
        spawnBurst(muzzleX, playerCenterY, "#f8fafc", 4, 1.8);
      } else if (weapon.type === "laser") {
        owner.attackTimer = 14;
        const beamLength = 240;
        const beamStart = owner.direction === 1 ? owner.x + owner.width : owner.x - beamLength;
        const beamRect = { x: beamStart, y: owner.y + 16, width: beamLength, height: 10 };
        s.effects.push({
          kind: "laser",
          x: beamRect.x,
          y: beamRect.y,
          width: beamRect.width,
          height: beamRect.height,
          life: 8,
          color: preset.color,
        });
        targetList.forEach((target) => {
          if (target.alive && overlap(beamRect, rect(target))) {
            damageTarget(target, 18, owner.direction * 6.5, -3.5, "#22d3ee");
          }
        });
      } else if (weapon.type === "lightsaber") {
        owner.attackTimer = 10;
        const bladeRect = {
          x: owner.direction === 1 ? owner.x + owner.width - 4 : owner.x - 86,
          y: owner.y + 2,
          width: 86,
          height: owner.height - 4,
        };
        s.effects.push({
          kind: "blade",
          x: bladeRect.x,
          y: bladeRect.y,
          width: bladeRect.width,
          height: bladeRect.height,
          life: 7,
          color: preset.color,
          direction: owner.direction,
        });
        targetList.forEach((target) => {
          if (target.alive && overlap(bladeRect, rect(target))) {
            damageTarget(target, 15, owner.direction * 7.4, -4.2, "#34d399");
          }
        });
      } else if (weapon.type === "flamethrower") {
        owner.attackTimer = 4;
        const flameRect = {
          x: owner.direction === 1 ? owner.x + owner.width : owner.x - 110,
          y: owner.y - 6,
          width: 110,
          height: owner.height + 8,
        };
        s.effects.push({
          kind: "flame",
          x: flameRect.x,
          y: flameRect.y,
          width: flameRect.width,
          height: flameRect.height,
          life: 9,
          color: preset.color,
          direction: owner.direction,
        });
        targetList.forEach((target) => {
          if (target.alive && overlap(flameRect, rect(target))) {
            damageTarget(target, 5, owner.direction * 2.1, -2.4, "#f97316");
          }
        });
        spawnBurst(muzzleX, playerCenterY, "#fdba74", 8, 2.8);
      } else if (weapon.type === "chainsaw") {
        owner.attackTimer = 5;
        const sawRect = {
          x: owner.direction === 1 ? owner.x + owner.width - 4 : owner.x - 48,
          y: owner.y + 8,
          width: 48,
          height: owner.height - 14,
        };
        s.effects.push({
          kind: "chainsaw",
          x: sawRect.x,
          y: sawRect.y,
          width: sawRect.width,
          height: sawRect.height,
          life: 7,
          color: preset.color,
          direction: owner.direction,
        });
        targetList.forEach((target) => {
          if (target.alive && overlap(sawRect, rect(target))) {
            damageTarget(target, 8, owner.direction * 3.2, -2.8, "#ef4444");
          }
        });
        spawnBurst(muzzleX, playerCenterY, "#fecaca", 8, 2.4);
      } else if (weapon.type === "bazooka") {
        owner.attackTimer = 18;
        s.projectiles.push({
          ownerId: owner.id,
          kind: "rocket",
          x: muzzleX,
          y: playerCenterY,
          vx: owner.direction * 10.5,
          vy: 0,
          direction: owner.direction,
          radius: 8,
          color: preset.color,
          damage: 36,
        });
        spawnBurst(muzzleX, playerCenterY, "#fde68a", 8, 2.2);
      }

      weapon.ammo -= 1;
      if (weapon.ammo <= 0) {
        owner.weapon = null;
      }
    };

    const updatePhysics = (entity, moveCap = BASE_MOVE * 2.2) => {
      entity.vx *= FRICTION;
      entity.vx = clamp(entity.vx, -moveCap, moveCap);
      entity.vy += GRAVITY;
      entity.x += entity.vx;
      entity.y += entity.vy;

      if (entity.y + entity.height >= FLOOR_Y) {
        entity.y = FLOOR_Y - entity.height;
        entity.vy = 0;
        entity.grounded = true;
      } else {
        entity.grounded = false;
      }

      entity.x = clamp(entity.x, 0, WIDTH - entity.width);
    };

    const tick = () => {
      const s = stateRef.current;
      const gamepads = navigator.getGamepads?.() ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      const players = s.players;
      const level = levelConfigs[s.levelIndex];

      setLevelLabel(level.name);
      setWaveLabel(mode === MODE_COOP ? `Wave ${s.wave}` : "Duel");
      setPlayerLoadout(players.map((player) => weaponDisplay(player)));

      if (!s.roundOver) {
        if (mode === MODE_VS) {
          s.roundTimer -= 1;
          const seconds = Math.max(0, Math.ceil(s.roundTimer / 60));
          setTimeLeft((prev) => (prev === seconds ? prev : seconds));
          if (s.roundTimer <= 0) {
            const p1 = players[0];
            const p2 = players[1];
            if (p1.hp === p2.hp) {
              setStatus("Unentschieden. Neue Duel-Runde.");
              scheduleVersusReset();
              s.roundOver = true;
            } else {
              const scorer = p1.hp > p2.hp ? 1 : 2;
              const nextScores =
                scorer === 1
                  ? { p1: scoreboardRef.current.p1 + 1, p2: scoreboardRef.current.p2 }
                  : { p1: scoreboardRef.current.p1, p2: scoreboardRef.current.p2 + 1 };
              scoreboardRef.current = nextScores;
              setScores(nextScores);
              s.roundOver = true;
              setStatus(`Zeit ab. Spieler ${scorer} gewinnt die Runde.`);
              if ((scorer === 1 && nextScores.p1 >= WIN_SCORE) || (scorer === 2 && nextScores.p2 >= WIN_SCORE)) {
                setWinner(`Spieler ${scorer}`);
              } else {
                scheduleVersusReset();
              }
            }
          }
        } else {
          setTimeLeft(0);
          if (s.enemies.length === 0 && s.waveCooldown === 0) {
            spawnWave();
          }
          if (s.enemies.length === 0 && s.waveCooldown > 0) {
            s.waveCooldown -= 1;
            if (s.waveCooldown <= 0) {
              maybeAdvanceLevel();
              s.wave += 1;
              spawnWave();
            }
          }
        }

        if (!s.pickup && players.every((player) => !player.weapon)) {
          s.pickupTimer -= 1;
          if (s.pickupTimer <= 0) {
            s.pickup = createPickup();
            s.pickupTimer = createPickupTimer();
            setStatus(`${weaponPresets[s.pickup.type].label} ist gespawnt.`);
          }
        }
      }

      players.forEach((player, index) => {
        const input = readInput(index, gamepads);
        const enemyTargets = mode === MODE_VS ? [players[index === 0 ? 1 : 0]] : s.enemies;

        if (player.hitFlash > 0) player.hitFlash -= 1;
        if (player.attackTimer > 0) player.attackTimer -= 1;
        if (player.stun > 0) player.stun -= 1;
        if (player.dashCooldown > 0) player.dashCooldown -= 1;

        if (player.stun <= 0 && !s.roundOver) {
          if (input.left) {
            player.vx -= 0.9;
            player.direction = -1;
          }
          if (input.right) {
            player.vx += 0.9;
            player.direction = 1;
          }
          if (input.jump && player.grounded) {
            player.vy = BASE_JUMP;
            spawnBurst(player.x + player.width / 2, player.y + player.height, "#ffffff", 5);
          }
          if (input.dash && !dashLatch.current[index] && player.dashCooldown <= 0) {
            player.vx += player.direction * 9.2;
            player.dashCooldown = 44;
            spawnBurst(player.x + player.width / 2, player.y + 24, player.color, 10);
          }
          if (input.attack && !attackLatch.current[index] && player.attackTimer <= 0) {
            fireWeapon(player, enemyTargets);
          }
        }

        attackLatch.current[index] = input.attack;
        dashLatch.current[index] = input.dash;

        updatePhysics(player);

        if (s.pickup && !player.weapon && overlap(rect(player), s.pickup)) {
          const preset = weaponPresets[s.pickup.type];
          player.weapon = { type: s.pickup.type, ammo: preset.ammo };
          s.pickup = null;
          s.pickupTimer = createPickupTimer();
          spawnBurst(player.x + player.width / 2, player.y + 18, preset.color, 12);
          setStatus(`Spieler ${player.id} hat ${preset.label} aufgenommen.`);
        }
      });

      if (mode === MODE_COOP) {
        s.enemies = s.enemies.filter((enemy) => enemy.alive && enemy.hp > 0);

        s.enemies.forEach((enemy) => {
          const livingPlayers = players.filter((player) => player.alive && player.hp > 0);
          const target = livingPlayers.reduce((best, player) => {
            if (!best) return player;
            const bestDist = Math.abs(best.x - enemy.x);
            const nextDist = Math.abs(player.x - enemy.x);
            return nextDist < bestDist ? player : best;
          }, null);

          if (!target) return;

          if (enemy.hitFlash > 0) enemy.hitFlash -= 1;
          if (enemy.stun > 0) enemy.stun -= 1;
          if (enemy.attackCooldown > 0) enemy.attackCooldown -= 1;

          if (enemy.stun <= 0 && !s.roundOver) {
            const dx = target.x - enemy.x;
            enemy.direction = dx >= 0 ? 1 : -1;
            if (Math.abs(dx) > 18) {
              enemy.vx += dx > 0 ? 0.45 : -0.45;
            }
            if (target.y + target.height < enemy.y + 10 && enemy.grounded && Math.abs(dx) < 120) {
              enemy.vy = BASE_JUMP + 1;
            }
            if (Math.abs(dx) < 54 && enemy.attackCooldown <= 0) {
              damageTarget(target, 8, enemy.direction * 4.8, -3.8, "#fca5a5");
              enemy.attackCooldown = 30;
            }
          }

          updatePhysics(enemy, 6.2);
        });

        if (!s.roundOver && players.every((player) => player.hp <= 0)) {
          s.roundOver = true;
          setWinner("Die Bots");
          setStatus("Teamwipe. Die KI hat die Arena uebernommen.");
        }

        if (!s.roundOver && s.enemies.length === 0 && s.waveCooldown === 0) {
          s.waveCooldown = WAVE_CLEAR_DELAY;
          setStatus(`Wave ${s.wave} gecleart. Nächste Welle lädt.`);
        }
      } else {
        const p1 = players[0];
        const p2 = players[1];
        if (!s.roundOver && (p1.hp <= 0 || p2.hp <= 0)) {
          const scorer = p1.hp <= 0 ? 2 : 1;
          const nextScores =
            scorer === 1
              ? { p1: scoreboardRef.current.p1 + 1, p2: scoreboardRef.current.p2 }
              : { p1: scoreboardRef.current.p1, p2: scoreboardRef.current.p2 + 1 };
          scoreboardRef.current = nextScores;
          setScores(nextScores);
          s.roundOver = true;
          setStatus(`K.O. Spieler ${scorer} holt die Runde.`);
          if ((scorer === 1 && nextScores.p1 >= WIN_SCORE) || (scorer === 2 && nextScores.p2 >= WIN_SCORE)) {
            setWinner(`Spieler ${scorer}`);
          } else {
            scheduleVersusReset();
          }
        }
      }

      s.projectiles = s.projectiles.filter((projectile) => {
        projectile.x += projectile.vx;
        projectile.y += projectile.vy;

        const targets = mode === MODE_VS
          ? players.filter((player) => player.id !== projectile.ownerId)
          : s.enemies;

        const hit = targets.find((target) =>
          target.alive &&
          overlap(
            {
              x: projectile.x - projectile.radius,
              y: projectile.y - projectile.radius,
              width: projectile.radius * 2,
              height: projectile.radius * 2,
            },
            rect(target)
          )
        );

        if (hit) {
          if (projectile.kind === "rocket") {
            spawnBurst(projectile.x, projectile.y, "#fb923c", 24);
            targets.forEach((target) => {
              const c1 = center(target);
              const dist = Math.hypot(c1.x - projectile.x, c1.y - projectile.y);
              if (dist < 84) {
                const strength = 1 - dist / 84;
                damageTarget(target, Math.ceil(projectile.damage * strength), projectile.direction * (7 + 5 * strength), -6.8, "#fb923c");
              }
            });
          } else {
            damageTarget(hit, projectile.damage, projectile.direction * 4.5, -2.4, projectile.color);
            spawnBurst(projectile.x, projectile.y, projectile.color, 6);
          }
          return false;
        }

        return projectile.x > -40 && projectile.x < WIDTH + 40;
      });

      s.effects = s.effects.filter((effect) => {
        effect.life -= 1;
        return effect.life > 0;
      });

      s.particles = s.particles.filter((particle) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.12;
        particle.life -= 1;
        return particle.life > 0;
      });

      ctx.clearRect(0, 0, WIDTH, HEIGHT);

      const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      bg.addColorStop(0, level.gradientTop);
      bg.addColorStop(1, level.gradientBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      stars.forEach((star) => {
        ctx.globalAlpha = star.a;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      ctx.fillStyle = level.floorColor;
      ctx.fillRect(0, FLOOR_Y, WIDTH, HEIGHT - FLOOR_Y);
      for (let i = 0; i < 10; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? level.stripeA : level.stripeB;
        ctx.fillRect(i * 96, FLOOR_Y - 10, 72, 10);
      }

      if (s.pickup) {
        const preset = weaponPresets[s.pickup.type];
        ctx.fillStyle = preset.color;
        ctx.fillRect(s.pickup.x, s.pickup.y, s.pickup.width, s.pickup.height);
        ctx.fillStyle = preset.accent;
        ctx.fillRect(s.pickup.x - 8, s.pickup.y + 4, 10, 10);
      }

      s.effects.forEach((effect) => {
        if (effect.kind === "laser") {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = effect.color;
          ctx.fillRect(effect.x, effect.y, effect.width, effect.height);
          ctx.fillStyle = "#ecfeff";
          ctx.fillRect(effect.x, effect.y + 3, effect.width, 4);
          ctx.globalAlpha = 1;
        } else if (effect.kind === "blade") {
          ctx.globalAlpha = 0.72;
          ctx.fillStyle = effect.color;
          const bladeX = effect.direction === 1 ? effect.x + 18 : effect.x;
          ctx.fillRect(bladeX, effect.y, 56, effect.height);
          ctx.fillStyle = "#dcfce7";
          ctx.fillRect(bladeX + 6, effect.y + 4, 42, effect.height - 8);
          ctx.globalAlpha = 1;
        } else if (effect.kind === "flame") {
          const steps = 7;
          for (let i = 0; i < steps; i += 1) {
            const size = 18 + i * 10;
            const alpha = 0.32 + i * 0.07;
            const flameX = effect.direction === 1 ? effect.x + i * 12 : effect.x + effect.width - i * 12;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = i % 2 === 0 ? "#f97316" : "#fde68a";
            ctx.beginPath();
            ctx.ellipse(flameX, effect.y + effect.height / 2, size, 12 + i * 2, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else if (effect.kind === "chainsaw") {
          ctx.fillStyle = "#374151";
          ctx.fillRect(effect.x, effect.y + 4, effect.width, effect.height - 8);
          ctx.fillStyle = "#d1d5db";
          for (let tooth = 0; tooth < 6; tooth += 1) {
            const toothX = effect.direction === 1 ? effect.x + tooth * 8 : effect.x + effect.width - tooth * 8 - 6;
            ctx.fillRect(toothX, effect.y, 5, effect.height);
          }
          spawnBurst(effect.x + effect.width / 2, effect.y + effect.height / 2, "#fca5a5", 1, 1.2);
        }
      });

      players.forEach((player) => {
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath();
        ctx.ellipse(player.x + player.width / 2, FLOOR_Y + 6, 28, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = player.hitFlash > 0 ? "#ffffff" : player.color;
        ctx.fillRect(player.x, player.y, player.width, player.height);

        if (player.weapon) {
          const preset = weaponPresets[player.weapon.type];
          const baseX = player.direction === 1 ? player.x + player.width - 2 : player.x - 20;
          if (player.weapon.type === "pistol") {
            ctx.fillStyle = "#94a3b8";
            ctx.fillRect(baseX, player.y + 18, 18, 6);
          } else if (player.weapon.type === "laser") {
            ctx.fillStyle = preset.color;
            ctx.fillRect(baseX, player.y + 16, 20, 8);
            ctx.fillStyle = "#ecfeff";
            ctx.fillRect(baseX + 4, player.y + 18, 12, 4);
          } else if (player.weapon.type === "lightsaber") {
            ctx.fillStyle = "#475569";
            ctx.fillRect(baseX, player.y + 18, 10, 6);
            ctx.fillStyle = preset.color;
            const bladeStart = player.direction === 1 ? baseX + 10 : baseX - 34;
            ctx.fillRect(bladeStart, player.y + 18, 34, 5);
          } else if (player.weapon.type === "flamethrower") {
            ctx.fillStyle = "#475569";
            ctx.fillRect(baseX, player.y + 16, 22, 10);
            ctx.fillStyle = "#f97316";
            ctx.fillRect(baseX + (player.direction === 1 ? 20 : -4), player.y + 18, 8, 6);
          } else if (player.weapon.type === "chainsaw") {
            ctx.fillStyle = "#6b7280";
            ctx.fillRect(baseX, player.y + 15, 24, 12);
            ctx.fillStyle = "#d1d5db";
            for (let tooth = 0; tooth < 4; tooth += 1) {
              ctx.fillRect(baseX + tooth * 5, player.y + 14, 3, 14);
            }
          } else if (player.weapon.type === "bazooka") {
            ctx.fillStyle = "#7c2d12";
            ctx.fillRect(baseX, player.y + 16, 22, 9);
            ctx.fillStyle = "#fde68a";
            ctx.fillRect(baseX + (player.direction === 1 ? 18 : -4), player.y + 18, 8, 5);
          }
        }

        ctx.fillStyle = "#0f172a";
        const eyeX = player.direction === 1 ? player.x + 22 : player.x + 8;
        ctx.fillRect(eyeX, player.y + 12, 6, 6);

        ctx.fillStyle = "rgba(0,0,0,0.48)";
        ctx.fillRect(player.x - 2, player.y - 15, player.width + 4, 8);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(player.x - 2, player.y - 15, (player.width + 4) * (Math.max(0, player.hp) / 100), 8);
      });

      s.enemies.forEach((enemy) => {
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.beginPath();
        ctx.ellipse(enemy.x + enemy.width / 2, FLOOR_Y + 5, 24, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = enemy.hitFlash > 0 ? "#ffffff" : enemy.color;
        ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
        ctx.fillStyle = "#111827";
        ctx.fillRect(enemy.x + 8, enemy.y + 10, 4, 4);
        ctx.fillRect(enemy.x + 20, enemy.y + 10, 4, 4);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(enemy.x - 2, enemy.y - 12, enemy.width + 4, 6);
        ctx.fillStyle = "#f87171";
        ctx.fillRect(enemy.x - 2, enemy.y - 12, (enemy.width + 4) * (enemy.hp / enemy.maxHp), 6);
      });

      s.projectiles.forEach((projectile) => {
        ctx.fillStyle = projectile.color;
        ctx.beginPath();
        ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(projectile.x - projectile.direction * 3, projectile.y, Math.max(1, projectile.radius - 2), 0, Math.PI * 2);
        ctx.fill();
      });

      s.particles.forEach((particle) => {
        ctx.globalAlpha = Math.max(0, particle.life / 30);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
      });
      ctx.globalAlpha = 1;

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [mode, stars]);

  const inputText = useMemo(() => {
    if (gamepadsConnected >= 2) return "2 Gamepads erkannt";
    if (gamepadsConnected === 1) return "1 Gamepad erkannt";
    return mode === MODE_COOP ? "2 Spieler lokal gegen KI" : "2 Spieler lokal gegeneinander";
  }, [gamepadsConnected, mode]);

  const modeText =
    mode === MODE_COOP
      ? "2 vs KI: Beide Spieler kaempfen gemeinsam durch steigende Waves und Level."
      : "1 vs 1: Klassischer Duel-Modus mit Waffen-Pickups und Score bis 6.";

  return (
    <div style={styles.page}>
      <div style={styles.wrap}>
        <div style={styles.hero}>
          <div>
            <div style={styles.kicker}>LEVEL WAVES, WEAPONS, COUCH CHAOS</div>
            <h1 style={styles.title}>Crown Bash: Arena Uprising</h1>
            <p style={styles.subtitle}>
              Unterschiedliche Level-Hintergründe, Waves mit KI-Gegnern, klar erkennbare Waffen
              und zwei Modi: `1 vs 1` oder `2 vs KI`. Unten kannst du den Modus wechseln.
            </p>
          </div>

          <div style={styles.statsGrid}>
            <div style={styles.statBox}>
              <div style={styles.statLabel}>Modus</div>
              <div style={styles.statValue}>{mode === MODE_COOP ? "2 vs KI" : "1 vs 1"}</div>
            </div>
            <div style={styles.statBox}>
              <div style={styles.statLabel}>Level</div>
              <div style={styles.statValue}>{levelLabel}</div>
            </div>
            <div style={styles.statBox}>
              <div style={styles.statLabel}>{mode === MODE_COOP ? "Wave" : "Score"}</div>
              <div style={styles.statValue}>{mode === MODE_COOP ? waveLabel : `${scores.p1}:${scores.p2}`}</div>
            </div>
            <div style={styles.statBox}>
              <div style={styles.statLabel}>{mode === MODE_COOP ? "Input" : "Zeit"}</div>
              <div style={{ ...styles.statValue, fontSize: mode === MODE_COOP ? 16 : 28 }}>
                {mode === MODE_COOP ? inputText : `${timeLeft}s`}
              </div>
            </div>
          </div>
        </div>

        <div style={styles.mainGrid}>
          <div style={styles.leftCol}>
            <div style={styles.canvasCard}>
              <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} style={styles.canvas} />
              <div style={styles.buttonRow}>
                <Button onClick={() => resetGame(mode, false)}>Neustart</Button>
                <Button onClick={() => resetGame(MODE_VS, false)} secondary>
                  1 vs 1
                </Button>
                <Button onClick={() => resetGame(MODE_COOP, false)} secondary>
                  2 vs KI
                </Button>
              </div>
              <div style={styles.status}>{winner ? `${winner} gewinnt.` : status}</div>
            </div>
          </div>

          <div style={styles.rightCol}>
            <Card title="So Spielt Es Sich">
              <div>{modeText}</div>
              <div style={{ height: 8 }} />
              <div>Spieler 1: A / D laufen, W springen, F schlagen oder schiessen, G dashen.</div>
              <div>Spieler 2: Pfeile laufen, Hoch springen, Enter oder M schlagen oder schiessen, Shift dashen.</div>
            </Card>

            <Card title="Waffen">
              <div>Pistole: schneller sauberer Schuss.</div>
              <div>Laser: dicker Strahl mit klarer Linie.</div>
              <div>Lichtschwert: leuchtende Nahkampf-Klinge.</div>
              <div>Flammenwerfer: breiter Feuerkegel mit richtiger Flammen-Animation.</div>
              <div>Motorsaege: sichtbares Blatt mit Zaehnen und Funken.</div>
              <div>Super Bazooka: langsame Rakete mit Explosion.</div>
            </Card>

            <Card title="Level & Waves">
              <div>Jedes Level hat einen anderen Hintergrund und staerkere Stimmung.</div>
              <div>Im KI-Modus werden die Waves groesser und mit jedem Level kommen mehr Gegner.</div>
              <div>Nach mehreren geclearten Waves steigt das Team automatisch ins naechste Level auf.</div>
            </Card>

            <Card title="Loadout">
              <div>Spieler 1: {playerLoadout[0]}</div>
              <div>Spieler 2: {playerLoadout[1]}</div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "radial-gradient(circle at top, #172554 0%, #020617 45%, #020617 100%)",
    color: "white",
    fontFamily: "Inter, Arial, sans-serif",
    padding: 24,
    boxSizing: "border-box",
  },
  wrap: {
    maxWidth: 1280,
    margin: "0 auto",
  },
  hero: {
    borderRadius: 28,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.05)",
    padding: 24,
    marginBottom: 24,
    display: "grid",
    gridTemplateColumns: "1.25fr 1fr",
    gap: 18,
  },
  kicker: {
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1.4,
    opacity: 0.72,
    marginBottom: 8,
  },
  title: {
    margin: 0,
    fontSize: 42,
    lineHeight: 1.05,
  },
  subtitle: {
    marginTop: 12,
    color: "rgba(255,255,255,0.78)",
    maxWidth: 740,
    lineHeight: 1.55,
    fontSize: 16,
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: 12,
    alignSelf: "start",
  },
  statBox: {
    borderRadius: 18,
    background: "rgba(0,0,0,0.22)",
    border: "1px solid rgba(255,255,255,0.10)",
    padding: 16,
    minHeight: 86,
  },
  statLabel: {
    fontSize: 12,
    color: "rgba(255,255,255,0.56)",
    marginBottom: 6,
    fontWeight: 700,
  },
  statValue: {
    fontWeight: 800,
    fontSize: 28,
  },
  mainGrid: {
    display: "grid",
    gridTemplateColumns: "1.25fr 0.75fr",
    gap: 24,
  },
  leftCol: {
    minWidth: 0,
  },
  rightCol: {
    display: "grid",
    gap: 16,
  },
  canvasCard: {
    borderRadius: 28,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.05)",
    padding: 16,
  },
  canvas: {
    width: "100%",
    display: "block",
    borderRadius: 20,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "#0f172a",
  },
  buttonRow: {
    display: "flex",
    gap: 12,
    flexWrap: "wrap",
    marginTop: 14,
  },
  status: {
    marginTop: 14,
    borderRadius: 18,
    padding: "14px 16px",
    background: "rgba(0,0,0,0.22)",
    border: "1px solid rgba(255,255,255,0.10)",
    color: "rgba(255,255,255,0.86)",
    fontWeight: 600,
  },
};
