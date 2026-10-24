const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, WORLD, CONFIG, canStand, lineClear, pathBetween, clockLabel, distance } = require('../engine.js');

function start(options) { const game = new Game(); game.start('female', options); game.drainEvents(); return game; }
function stand(game, position) { Object.assign(game.state.player, position); }
function collect(game) { for (const p of game.state.papers) { stand(game, p); game.interact(); } }

test('menu and pause do not advance time or accept interactions', () => {
  const game = new Game(); stand(game, WORLD.papers[0]); game.interact(); game.update(1, { x: 1 });
  assert.equal(game.state.papers[0].got, false); assert.equal(game.state.elapsed, 0);
  game.start('female'); stand(game, WORLD.papers[0]); game.pause(); game.interact(); game.update(2, { y: 1 });
  assert.equal(game.state.papers[0].got, false); assert.equal(game.state.elapsed, 0);
});

test('default controls are reversed and the normal-control option works', () => {
  const reverse = start(), normal = start({ inverted: false });
  reverse.update(0.1, { x: 1 }); normal.update(0.1, { x: 1 });
  assert.ok(reverse.state.player.x < WORLD.spawn.x); assert.ok(normal.state.player.x > WORLD.spawn.x);
  const diagonal = start({ inverted: false }); diagonal.update(0.1, { x: 1, y: -1 });
  assert.ok(Math.abs(distance(diagonal.state.player, WORLD.spawn) - CONFIG.playerSpeed * 0.1) < 0.001);
});

test('desks are solid and block sight; open corridors remain visible', () => {
  assert.equal(lineClear({ x: 480, y: 330 }, { x: 700, y: 330 }), false);
  assert.equal(lineClear({ x: 500, y: 280 }, { x: 500, y: 480 }), true);
  const game = start({ inverted: false }); stand(game, { x: 490, y: 330 });
  game.update(0.4, { x: -1 });
  assert.ok(game.state.player.x >= 481); assert.ok(canStand(game.state.player.x, game.state.player.y));
});

test('every objective and patrol point is reachable without crossing furniture', () => {
  const targets = [...WORLD.papers, WORLD.printer.approach, WORLD.exit.approach, ...WORLD.routes.flat()];
  for (const target of targets) {
    const path = pathBetween(WORLD.spawn, target, CONFIG.bossRadius);
    assert.ok(path.length, `No path to ${JSON.stringify(target)}`);
    let last = WORLD.spawn;
    for (const node of path) {
      assert.ok(canStand(node.x, node.y, CONFIG.bossRadius));
      assert.ok(lineClear(last, node, CONFIG.bossRadius)); last = node;
    }
  }
});

test('printing requires all files, and clocking out requires finished printing', () => {
  const game = start(); stand(game, WORLD.printer.approach); game.interact();
  assert.equal(game.state.printer.state, 'idle');
  stand(game, WORLD.exit.approach); game.interact(); assert.equal(game.state.phase, 'playing');
  collect(game); assert.equal(game.state.papers.filter(p => p.got).length, 3);
  stand(game, WORLD.printer.approach); game.interact(); assert.equal(game.state.printer.state, 'printing');
});

test('printing jams exactly once and survives a rewind before and after repair', () => {
  const game = start(); collect(game); game.state.grace = 100;
  stand(game, WORLD.printer.approach); game.interact(); game.update(4.8);
  assert.equal(game.state.printer.state, 'jammed'); assert.equal(game.state.printer.progress, 0.5);
  game.rewind('被主管抓到了'); game.update(1.7);
  assert.equal(game.state.role, 'female'); assert.equal(game.state.cycle, 2);
  assert.equal(game.state.printer.state, 'jammed'); assert.ok(game.state.papers.every(p => p.got));
  stand(game, WORLD.printer.approach); game.interact(); game.state.grace = 100; game.update(1);
  const progress = game.state.printer.progress; game.rewind(); game.update(1.7);
  assert.ok(game.state.printer.progress >= progress); assert.equal(game.state.printer.repaired, true);
  game.state.grace = 100; game.update(4);
  assert.equal(game.state.printer.state, 'done'); assert.equal(game.state.printer.progress, 1);
  assert.equal(game.drainEvents().filter(e => e.type === 'jam').length, 1);
  stand(game, WORLD.exit.approach); game.interact(); assert.equal(game.state.phase, 'won');
});

test('a new run clears all progress, while a timed-out cycle retains it', () => {
  const game = start(); stand(game, WORLD.papers[0]); game.interact();
  game.state.elapsed = CONFIG.duration - 0.01; game.update(0.02);
  assert.equal(game.state.phase, 'rewinding'); game.update(1.7);
  assert.ok(game.state.papers[0].got); assert.equal(game.state.cycle, 2);
  game.start('male'); assert.equal(game.state.cycle, 1); assert.equal(game.state.papers.some(p => p.got), false);
  assert.equal(game.state.printer.repaired, false); assert.equal(game.state.role, 'male');
});

test('the clock advances through midnight to 08:00', () => {
  assert.equal(clockLabel(0), '17:00'); assert.equal(clockLabel(42), '00:00'); assert.equal(clockLabel(90), '08:00');
});

test('slacking is opt-in and is reset by a cycle', () => {
  const normal = start(); normal.state.elapsed = 19.99; normal.update(0.02);
  assert.equal(normal.state.stunned, 0);
  const challenge = start({ slack: true }); challenge.state.elapsed = 19.99; challenge.update(0.02);
  assert.ok(challenge.state.stunned > 0); const before = { ...challenge.state.player };
  challenge.update(0.1, { x: 1 }); assert.equal(challenge.state.player.x, before.x);
  challenge.rewind(); challenge.update(1.7); assert.equal(challenge.state.stunned, 0);
});

test('print noise makes supervisors investigate and cover breaks their sight', () => {
  const game = start(); collect(game); stand(game, WORLD.printer.approach); game.interact();
  assert.ok(game.state.bosses.some(b => b.mode === 'investigate'));
  const boss = game.state.bosses[0]; game.state.grace = 0;
  Object.assign(boss, { x: 720, y: 222, angle: -Math.PI / 4 }); stand(game, { x: 780, y: 180 });
  assert.ok(canStand(boss.x, boss.y, boss.r));
  assert.ok(canStand(game.state.player.x, game.state.player.y));
  assert.ok(distance(boss, game.state.player) < 155);
  assert.equal(game.canSee(boss), false);
  Object.assign(boss, { x: 810, y: 240, angle: Math.PI / 2 }); stand(game, { x: 810, y: 320 });
  assert.equal(game.canSee(boss), true); game.update(0.7);
  assert.equal(boss.mode, 'chase');
});

test('supervisors navigate around furniture during a long shift', () => {
  const game = start(); game.state.grace = 1000;
  collect(game); stand(game, WORLD.printer.approach); game.interact();
  for (let step = 0; step < 1000; step++) {
    game.update(0.05);
    for (const boss of game.state.bosses) assert.ok(canStand(boss.x, boss.y, boss.r), `Supervisor inside a wall: ${boss.x},${boss.y}`);
  }
});

test('both supervisors finish their patrol loops, including the narrow center aisle', () => {
  const game = start(); game.state.grace = 1000;
  const visited = game.state.bosses.map(() => new Set());
  for (let frame = 0; frame < 1500; frame++) {
    game.update(0.05);
    game.state.bosses.forEach((boss, i) => {
      assert.ok(canStand(boss.x, boss.y, boss.r));
      visited[i].add(boss.route);
    });
  }
  visited.forEach(stops => assert.equal(stops.size, 4));
});

test('a complete run can be played using movement and interactions with live supervisors', () => {
  const game = start();
  let path = [], targetKey = '';
  for (let frame = 0; frame < 5000 && game.state.phase !== 'won'; frame++) {
    const s = game.state;
    if (s.phase === 'rewinding') { game.update(0.05); path = []; targetKey = ''; continue; }
    const paper = s.papers.find(p => !p.got);
    const target = paper || (s.printer.state === 'done' ? WORLD.exit.approach : WORLD.printer.approach);
    const key = `${target.x},${target.y},${s.cycle}`;
    if (key !== targetKey || !path.length) { path = pathBetween(s.player, target, CONFIG.playerRadius); targetKey = key; }
    while (path.length && distance(s.player, path[0]) < 3) path.shift();
    let input = {};
    if (path.length) {
      const dx = path[0].x - s.player.x, dy = path[0].y - s.player.y, d = Math.hypot(dx, dy);
      // Analog input stops precisely at a waypoint; all game mechanics remain active.
      const amount = Math.min(1, d / (CONFIG.playerSpeed * 0.05));
      input = { x: -dx / d * amount, y: -dy / d * amount };
    }
    const action = game.interaction(); if (action?.enabled) game.interact();
    game.update(0.05, input);
  }
  assert.equal(game.state.phase, 'won', `Route did not finish: ${JSON.stringify({cycle:game.state.cycle,printer:game.state.printer,files:game.state.papers,player:game.state.player})}`);
  assert.ok(game.state.runTime < 180);
});
