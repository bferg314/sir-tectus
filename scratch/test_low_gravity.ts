// Low gravity in Celestial Spires (0.88) and Astral Void (0.82): higher, longer jumps, nobody leaves the map,
// ground foes still land, and gravity is back to normal in the next biome.
// Whether those maps can be finished is checked by test_golden_coin_reachable.ts.
//   npx esbuild scratch/test_low_gravity.ts --bundle --platform=node | node -
import { DungeonGenerator } from '../src/world/DungeonGenerator';
import { BIOMES } from '../src/world/BiomeRegistry';
import { Enemy } from '../src/entities/Enemy';
import { SirTectus } from '../src/entities/knights/SirTectus';
import { SirBareti } from '../src/entities/knights/SirBareti';
import { SirFluctus } from '../src/entities/knights/SirFluctus';
import { SirMorgani } from '../src/entities/knights/SirMorgani';
import { PlayerInputState } from '../src/core/InputManager';
import { Platform } from '../src/world/BiomeTypes';

const DT = 1 / 60;
const idle: PlayerInputState = {
  moveX: 0, moveY: 0, jump: false, jumpPressed: false, attack: false, attackPressed: false, aimBow: false, aimBowPressed: false,
  shootArrow: false, ability: false, abilityPressed: false, dash: false, dashPressed: false, dropThrough: false,
  pausePressed: false, tossPressed: false
};
const check = (ok: boolean, what: string) => {
  if (!ok) { console.error(`FAIL: ${what}`); process.exit(1); }
};

/** Height and running distance of one full jump on flat ground. */
function jump(gravityMultiplier: number | undefined, isCpu = false) {
  const floor = { x: -5000, y: 500, w: 10000, h: 40 } as Platform;
  const p = new SirTectus(0, isCpu);
  p.reset(0, 500);
  p.updateBase(DT, idle, [floor], [], [p], { coins: 0 }, undefined, gravityMultiplier);
  let top = 500;
  for (let f = 0; f < 200; f++) {
    p.updateBase(DT, { ...idle, moveX: 1, jump: true, jumpPressed: f === 0 }, [floor], [], [p], { coins: 0 }, undefined, gravityMultiplier);
    top = Math.min(top, p.y);
    if (f > 3 && p.isGrounded) break;
  }
  return { height: 500 - top, distance: p.x };
}

const normal = jump(undefined);
for (const biome of Object.values(BIOMES)) {
  const j = jump(biome.gravityMultiplier);
  const low = biome.id === 'celestial-spires' || biome.id === 'astral-void';
  check(low ? j.height > normal.height * 1.1 : j.height === normal.height, `jump height in ${biome.id}: ${j.height}`);
  if (low) {
    console.log(`${biome.id}: jump ${normal.height.toFixed(0)} -> ${j.height.toFixed(0)} up, ${normal.distance.toFixed(0)} -> ${j.distance.toFixed(0)} across`);
    check(jump(biome.gravityMultiplier, true).height > jump(undefined, true).height, `companion bot jump in ${biome.id}`);
  }
}

const knights = [SirTectus, SirBareti, SirFluctus, SirMorgani];
for (const id of ['celestial-spires', 'astral-void']) {
  const biome = BIOMES[id];
  let foes = 0;
  for (let map = 0; map < 20; map++) {
    const level = DungeonGenerator.generate(biome, 3 + (map % 2));
    const inside = (e: { x: number; y: number }) => e.x > 0 && e.x < level.width && e.y > 0 && e.y <= level.height - 39;

    // Every knight mashes jump and dash from every platform, holding jump for full bounces and ceiling hits
    for (const Knight of knights) {
      for (const plat of level.platforms.slice(4).filter(q => q.y <= level.height - 40)) { // hazard beds sit under the floor
        const p = new Knight(0);
        p.reset(plat.x + plat.w * 0.5, plat.y);
        let dir = 0;
        for (let f = 0; f < 240; f++) {
          if (f % 30 === 0) dir = Math.floor(Math.random() * 3) - 1;
          const input = { ...idle, moveX: dir, jump: true, jumpPressed: f % 20 === 0, dashPressed: Math.random() < 0.02 };
          p.updateBase(DT, input, level.platforms, [], [p], { coins: 0 }, undefined, biome.gravityMultiplier);
          p.performAbility(DT, input, []);
          check(inside(p), `${p.name} left ${id} at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
        }
      }
    }

    // Foes chase a knight for 20 seconds; walking foes must come to rest on something
    const target = { x: level.width * 0.5, y: level.height - 40, isAlive: true };
    for (const s of level.enemySpawns) {
      const e = new Enemy(s.x, s.y, s.type);
      let landed = false;
      for (let f = 0; f < 1200; f++) {
        target.x = e.x + Math.sin(f / 90) * 200;
        target.y = e.y;
        e.update(DT, level.platforms, [target], [], biome.gravityMultiplier);
        check(inside(e), `${s.type} left ${id} at ${e.x.toFixed(0)}, ${e.y.toFixed(0)}`);
        if (e.vy === 0) landed = true;
      }
      if (['berserker', 'pyromancer', 'vanguard'].includes(s.type)) check(landed, `${s.type} never landed in ${id}`);
      foes++;
    }
  }
  console.log(`${id}: 4 knights and ${foes} foes stayed inside 20 maps`);
}
console.log('PASS: low gravity works and stays in its biomes');
