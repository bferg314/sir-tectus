// A knight standing under the unlocked exit gate opens the portals without jumping, in every biome on Maps 1-4.
// A locked gate, a dead or bubbled knight, and any other platform (or under the dais) must not.
// Runs the real Game update with the screen, sound and input stubbed out.
//   npx esbuild scratch/test_exit_gate.ts --bundle --platform=node | node -
import { Game } from '../src/core/Game';
import { RunManager } from '../src/roguelike/RunManager';
import { DungeonGenerator, DungeonLevel } from '../src/world/DungeonGenerator';
import { BIOMES } from '../src/world/BiomeRegistry';
import { SirTectus } from '../src/entities/knights/SirTectus';
import { SirBareti } from '../src/entities/knights/SirBareti';
import { SirFluctus } from '../src/entities/knights/SirFluctus';
import { SirMorgani } from '../src/entities/knights/SirMorgani';
import { Player } from '../src/entities/Player';
import { PlayerInputState } from '../src/core/InputManager';

const DT = 1 / 60;
const idle: PlayerInputState = {
  moveX: 0, moveY: 0, jump: false, jumpPressed: false, attack: false, attackPressed: false, aimBow: false, aimBowPressed: false,
  shootArrow: false, ability: false, abilityPressed: false, dash: false, dashPressed: false, dropThrough: false,
  pausePressed: false, tossPressed: false
};
const check = (ok: boolean, what: string) => {
  if (!ok) { console.error(`FAIL: ${what}`); process.exit(1); }
};
const stub = () => new Proxy({}, { get: () => () => undefined }) as any;

/** Puts a knight at x, y and runs half a second of play. True if the portals opened. */
function opens(level: DungeonLevel, stage: number, x: number, y: number, opts: { locked?: boolean; knight?: Player; input?: Partial<PlayerInputState> } = {}) {
  const game = Object.create(Game.prototype);
  const run = new RunManager();
  run.currentStage = stage;
  run.currentBiome = level.biome;
  run.coinsCollectedThisStage = opts.locked ? 9 : 10;
  run.hasCoinOfSandwich = true;
  const p = opts.knight ?? new SirTectus(0);
  p.x = x;
  p.y = y;
  Object.assign(game, {
    currentLevel: level, runManager: run, players: [p], projectiles: [], coins: [], enemies: [], sandwich: null, boss: null,
    state: 'playing', hitstopTimer: 0, sound: stub(), particles: stub(), camera: stub(), hud: stub(), ui: stub(), worldRenderer: stub(),
    input: { getPlayerInput: () => ({ ...idle, ...opts.input }), vibrate: () => undefined }, updateOffscreenPlayers: () => undefined
  });
  for (let f = 0; f < 30 && game.state === 'playing'; f++) game.updateGameplay(DT);
  return game.state === 'portal_choice';
}

let maps = 0;
let spots = 0;
for (const biome of Object.values(BIOMES)) {
  for (let stage = 1; stage <= 4; stage++) {
    const level = DungeonGenerator.generate(biome, stage);
    const where = `${biome.id}, map ${stage}`;
    const gate = level.props.find(p => p.type === 'gate')!;
    const dais = level.platforms.find(p => p.y === gate.y + gate.h! && p.x < gate.x && p.x + p.w > gate.x)!;
    const halfDoor = gate.w! * 0.5;

    // Anywhere in the drawn doorway, every knight, feet on the dais
    for (const Knight of [SirTectus, SirBareti, SirFluctus, SirMorgani]) {
      for (const dx of [-halfDoor, 0, halfDoor]) {
        check(opens(level, stage, gate.x + dx, dais.y, { knight: new Knight(0) }), `${Knight.name} standing ${dx} from the gate's middle did not open it (${where})`);
      }
    }

    check(!opens(level, stage, gate.x, dais.y, { locked: true }), `locked gate opened (${where})`);
    const dead = new SirTectus(0);
    dead.isAlive = false;
    check(!opens(level, stage, gate.x, dais.y, { knight: dead }), `dead knight opened the gate (${where})`);
    const bubbled = new SirTectus(0);
    bubbled.isInBubble = true;
    check(!opens(level, stage, gate.x, dais.y, { knight: bubbled }), `bubbled knight opened the gate (${where})`);

    // Beside the gate on the dais, and jumping into the dais from below
    for (const side of [-1, 1]) check(!opens(level, stage, gate.x + side * 80, dais.y), `opened from beside the gate (${where})`);
    check(!opens(level, stage, gate.x, dais.y + dais.h + 45, { input: { jump: true, jumpPressed: true } }), `opened through the dais (${where})`);

    // Standing anywhere on any other platform
    for (const plat of level.platforms.slice(4).filter(q => q !== dais)) {
      for (let x = plat.x; x <= plat.x + plat.w; x += 40) {
        check(!opens(level, stage, x, plat.y), `opened from another platform at ${x}, ${plat.y} (${where})`);
        spots++;
      }
    }
    maps++;
  }
}
console.log(`PASS: standing under the open gate works on ${maps} maps, and ${spots} spots elsewhere leave it alone`);
