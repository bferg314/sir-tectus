// Stage 4's gate needs the Coin of Sandwich, so every Stage 4 map must let a lone knight reach it.
// Explores generated maps with the real Player physics: walk, jump and double jump only
// (no dash, relics, abilities, coin magnet or bouncing off foes).
//   npx esbuild scratch/test_golden_coin_reachable.ts --bundle --platform=node | node - [maps per biome] [biome id]
import { DungeonGenerator, DungeonLevel } from '../src/world/DungeonGenerator';
import { getBiomesByTier } from '../src/world/BiomeRegistry';
import { SirTectus } from '../src/entities/knights/SirTectus';
import { PlayerInputState } from '../src/core/InputManager';
import { Platform } from '../src/world/BiomeTypes';

const DT = 1 / 60;
const MAPS = Number(process.argv[2] ?? 5);

const input = (moveX: number, jump: boolean, jumpPressed: boolean): PlayerInputState => ({
  moveX, moveY: 0, jump, jumpPressed, attack: false, attackPressed: false, aimBow: false, aimBowPressed: false,
  shootArrow: false, ability: false, abilityPressed: false, dash: false, dashPressed: false, dropThrough: false,
  pausePressed: false, tossPressed: false
});

/** Which standard coins, and whether the Coin of Sandwich and the exit, one knight can touch from the spawn point. */
function explore(level: DungeonLevel) {
  const coins = new Set<number>();
  let golden = false;
  let exit = false;
  const seen = new Set<Platform>();
  const queue: Platform[] = [];

  const run = (x: number, y: number, dir: number, holdFrames: number, secondJump: number) => {
    const p = new SirTectus(0);
    p.reset(x, y);
    p.isGrounded = true;
    for (let f = 0; f < 150; f++) {
      const press = secondJump >= 0 && (f === 0 || f === secondJump);
      p.updateBase(DT, input(f < holdFrames ? dir : 0, secondJump >= 0, press), level.platforms, [], [p], { coins: 0 }, undefined, level.biome.gravityMultiplier);
      const touches = (c: { x: number; y: number }, r: number) => Math.hypot(p.x - c.x, p.y - 20 - c.y) <= r;
      level.coinSpawns.forEach((c, i) => { if (touches(c, 34)) coins.add(i); });
      if (touches(level.sandwichCoinSpawn!, 44)) golden = true;
      if (Math.hypot(p.x - level.exitPoint.x, p.y - p.height * 0.5 - level.exitPoint.y) < 60) exit = true;
      if (f > 3 && p.isGrounded) {
        const on = level.platforms.find(q => q.y === p.y && p.x + 13 > q.x && p.x - 13 < q.x + q.w);
        if (on && !seen.has(on)) { seen.add(on); queue.push(on); }
        if (secondJump >= 0 || on !== undefined && (p.x < 30 || p.x > level.width - 30)) return;
      }
    }
  };

  run(level.spawnPoint.x, level.spawnPoint.y, 0, 0, -1);
  // Stop once the map is proven: the gate needs 10 coins and the Coin of Sandwich, then the exit.
  while (queue.length && !(golden && exit && coins.size >= 10)) {
    const plat = queue.shift()!;
    const from = Math.max(plat.x, 40);
    const to = Math.min(plat.x + plat.w, level.width - 40);
    const steps = Math.max(2, Math.ceil((to - from) / 120));
    for (let i = 0; i <= steps; i++) {
      const x = from + ((to - from) * i) / steps;
      for (const dir of [-1, 0, 1]) {
        if (dir !== 0) run(x, plat.y, dir, 150, -1);
        for (const second of [12, 26]) for (const hold of dir === 0 ? [0] : [14, 30, 150]) run(x, plat.y, dir, hold, second);
      }
    }
  }
  return { coins: coins.size, golden, exit };
}

let failed = 0;
for (const biome of getBiomesByTier('hard').filter(b => !process.argv[3] || b.id === process.argv[3])) {
  let golden = 0, tenCoins = 0, exit = 0;
  for (let i = 0; i < MAPS; i++) {
    const r = explore(DungeonGenerator.generate(biome, 4));
    if (r.golden) golden++;
    if (r.coins >= 10) tenCoins++;
    if (r.exit) exit++;
  }
  console.log(`${biome.id}: Coin of Sandwich ${golden}/${MAPS}, 10+ coins ${tenCoins}/${MAPS}, exit ${exit}/${MAPS}`);
  if (golden < MAPS || tenCoins < MAPS || exit < MAPS) failed++;
}
if (failed) { console.error('FAIL: some Stage 4 maps cannot be finished'); process.exit(1); }
console.log('PASS: every Stage 4 map can be finished by one knight');
