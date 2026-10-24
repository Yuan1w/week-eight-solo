(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OfficeGame = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const WORLD = {
    // Coordinates match the 1536 × 1024 background at 5/8 scale.
    width: 960, height: 640,
    bounds: { x: 38, y: 110, w: 888, h: 491 },
    spawn: { x: 508, y: 478 },
    desks: [
      { x: 41, y: 96, w: 248, h: 147 },
      { x: 327, y: 96, w: 29, h: 49 }, { x: 446, y: 100, w: 33, h: 69 },
      { x: 498, y: 119, w: 174, h: 142 }, { x: 693, y: 114, w: 54, h: 91 },
      { x: 95, y: 282, w: 180, h: 160 }, { x: 275, y: 272, w: 194, h: 173 },
      { x: 560, y: 301, w: 124, h: 91 }, { x: 684, y: 302, w: 110, h: 97 },
      { x: 548, y: 392, w: 226, h: 165 },
      { x: 84, y: 453, w: 50, h: 96 }, { x: 143, y: 490, w: 319, h: 119 },
      { x: 899, y: 258, w: 61, h: 164 }, { x: 879, y: 425, w: 81, h: 152 }
    ],
    // This raised partition is drawn in front of feet walking behind it.
    occluders: [{ x: 684, y: 282, w: 84, h: 26, depth: 302 }],
    papers: [{ x: 335, y: 248 }, { x: 505, y: 354 }, { x: 832, y: 510 }],
    printer: { x: 405, y: 152, approach: { x: 405, y: 198 }, rect: { x: 359, y: 78, w: 87, h: 92 } },
    exit: { x: 904, y: 129, approach: { x: 888, y: 182 }, rect: { x: 887, y: 88, w: 33, h: 69 } },
    routes: [
      [{ x: 310, y: 221 }, { x: 480, y: 246 }, { x: 505, y: 465 }, { x: 310, y: 466 }],
      [{ x: 840, y: 260 }, { x: 840, y: 540 }, { x: 805, y: 572 }, { x: 815, y: 270 }]
    ]
  };
  const CONFIG = { duration: 90, printSeconds: 8, playerSpeed: 160, playerRadius: 12, bossRadius: 14 };
  const obstacles = [...WORLD.desks, WORLD.printer.rect, WORLD.exit.rect];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function circleRect(x, y, r, rect) {
    const nearX = clamp(x, rect.x, rect.x + rect.w);
    const nearY = clamp(y, rect.y, rect.y + rect.h);
    return (x - nearX) ** 2 + (y - nearY) ** 2 < r * r;
  }

  function canStand(x, y, r = CONFIG.playerRadius) {
    const b = WORLD.bounds;
    return x >= b.x + r && x <= b.x + b.w - r && y >= b.y + r && y <= b.y + b.h - r &&
      !obstacles.some(rect => circleRect(x, y, r, rect));
  }

  // Fraction of a line segment at its first intersection with an expanded box.
  function segmentHit(a, b, rect, padding = 0) {
    let start = 0, end = 1;
    for (const [axis, length] of [['x', 'w'], ['y', 'h']]) {
      const d = b[axis] - a[axis], lo = rect[axis] - padding, hi = rect[axis] + rect[length] + padding;
      if (Math.abs(d) < 1e-8) {
        if (a[axis] < lo || a[axis] > hi) return null;
      } else {
        const t1 = (lo - a[axis]) / d, t2 = (hi - a[axis]) / d;
        start = Math.max(start, Math.min(t1, t2));
        end = Math.min(end, Math.max(t1, t2));
        if (start > end) return null;
      }
    }
    return start;
  }

  function rayEnd(a, b, padding = 0) {
    let fraction = 1;
    for (const rect of obstacles) {
      const hit = segmentHit(a, b, rect, padding);
      if (hit !== null) fraction = Math.min(fraction, hit);
    }
    return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
  }

  function lineClear(a, b, padding = 0) {
    // Tangency is walkable, matching circleRect's strict overlap check.
    const clearance = padding > 0 ? padding - 0.01 : 0;
    return obstacles.every(rect => segmentHit(a, b, rect, clearance) === null);
  }

  const gridCache = new Map();
  function navigationGrid(radius) {
    if (gridCache.has(radius)) return gridCache.get(radius);
    const nodes = [], lookup = new Map();
    const step = 8, b = WORLD.bounds;
    const first = value => Math.ceil((value - step / 2) / step) * step + step / 2;
    for (let y = first(b.y + radius); y <= b.y + b.h - radius; y += step) {
      for (let x = first(b.x + radius); x <= b.x + b.w - radius; x += step) {
        if (canStand(x, y, radius)) {
          lookup.set(`${x},${y}`, nodes.length);
          nodes.push({ x, y, neighbors: [] });
        }
      }
    }
    nodes.forEach(node => {
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const index = lookup.get(`${node.x + dx},${node.y + dy}`);
        if (index !== undefined && lineClear(node, nodes[index], radius)) node.neighbors.push(index);
      }
    });
    gridCache.set(radius, nodes);
    return nodes;
  }

  function pathBetween(from, to, radius = CONFIG.bossRadius) {
    if (!canStand(to.x, to.y, radius)) return [];
    if (lineClear(from, to, radius)) return [{ x: to.x, y: to.y }];
    const nodes = navigationGrid(radius);
    function nearest(point) {
      let best = -1, bestDistance = Infinity;
      nodes.forEach((node, i) => {
        const d = distance(point, node);
        if (d < bestDistance && lineClear(point, node, radius)) { best = i; bestDistance = d; }
      });
      return best;
    }
    const start = nearest(from), goal = nearest(to);
    if (start < 0 || goal < 0) return [];
    const parent = new Int32Array(nodes.length).fill(-1), queue = [start];
    parent[start] = start;
    for (let head = 0; head < queue.length && parent[goal] < 0; head++) {
      for (const neighbor of nodes[queue[head]].neighbors) {
        if (parent[neighbor] < 0) { parent[neighbor] = queue[head]; queue.push(neighbor); }
      }
    }
    if (parent[goal] < 0) return [];
    const path = [{ x: to.x, y: to.y }];
    for (let i = goal; ; i = parent[i]) {
      path.unshift({ x: nodes[i].x, y: nodes[i].y });
      if (i === start) break;
    }
    return path;
  }

  function move(actor, dx, dy) {
    if (canStand(actor.x + dx, actor.y, actor.r)) actor.x += dx;
    if (canStand(actor.x, actor.y + dy, actor.r)) actor.y += dy;
  }

  function makeBosses() {
    return WORLD.routes.map((route, index) => ({
      ...route[0], r: CONFIG.bossRadius, angle: index ? Math.PI / 2 : 0,
      route: 1, mode: 'patrol', suspicion: 0, memory: 0, investigateTime: 0,
      target: null, path: [], pathTimer: 0, moving: false
    }));
  }

  function clockLabel(elapsed) {
    const minutes = Math.floor(17 * 60 + clamp(elapsed / CONFIG.duration, 0, 1) * 15 * 60) % 1440;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  class Game {
    constructor() {
      this.options = { inverted: true, slack: false };
      this.events = [];
      this.newState('male');
      this.state.phase = 'menu';
    }
    newState(role) {
      this.state = {
        phase: 'playing', role, elapsed: 0, runTime: 0, cycle: 1, captures: 0,
        player: { ...WORLD.spawn, r: CONFIG.playerRadius, facing: 'down', moving: false },
        bosses: makeBosses(), papers: WORLD.papers.map(p => ({ ...p, got: false })),
        printer: { state: 'idle', progress: 0, repaired: false },
        grace: 4, rewindTime: 0, reason: '', nextSlack: 20, stunned: 0, noiseTime: 0
      };
    }
    emit(type, message) { this.events.push({ type, message }); }
    drainEvents() { return this.events.splice(0); }
    start(role, options = {}) {
      this.options = { ...this.options, ...options };
      this.events = [];
      this.newState(role === 'female' ? 'female' : 'male');
      this.emit('start', this.options.inverted ? '方向键已反转。先试着走两步，主管暂时看不见你。' : '辅助操作已开启。收齐三份文件，准备提前下班。');
    }
    pause() { if (this.state.phase === 'playing') this.state.phase = 'paused'; }
    resume() { if (this.state.phase === 'paused') this.state.phase = 'playing'; }
    returnHome() { this.state.phase = 'menu'; this.events = []; }
    rewind(reason = '主动重启这一轮') {
      const s = this.state;
      if (s.phase !== 'playing') return;
      s.phase = 'rewinding'; s.reason = reason; s.rewindTime = 1.6;
      s.player.moving = false;
      if (reason === '被主管抓到了') s.captures++;
      this.emit('rewind', reason);
    }
    finishRewind() {
      const s = this.state;
      s.phase = 'playing'; s.cycle++; s.elapsed = 0; s.grace = 3;
      s.player = { ...WORLD.spawn, r: CONFIG.playerRadius, facing: 'down', moving: false };
      s.bosses = makeBosses(); s.stunned = 0; s.nextSlack = 20; s.noiseTime = 0;
      this.emit('cycle', `第 ${s.cycle} 轮周八。文件和打印进度都还在。`);
    }
    interaction() {
      const s = this.state;
      if (s.phase !== 'playing') return null;
      if (s.stunned > 0) return { type: 'slack', text: `摸鱼故障 · ${s.stunned.toFixed(1)} 秒后恢复`, enabled: false };
      const paper = s.papers.find(p => !p.got && distance(s.player, p) <= 34);
      if (paper) return { type: 'paper', target: paper, text: '拾取文件', enabled: true };
      if (distance(s.player, WORLD.printer) <= 70) {
        if (s.printer.state === 'idle') {
          const missing = s.papers.filter(p => !p.got).length;
          return { type: 'print', text: missing ? `还差 ${missing} 份文件` : '启动打印 · 噪声会引来主管', enabled: !missing };
        }
        if (s.printer.state === 'jammed') return { type: 'repair', text: '清除卡纸，继续打印', enabled: true };
        return { type: 'wait', text: s.printer.state === 'done' ? '打印完成，去右上角打卡' : '正在打印，可以先找地方躲避', enabled: false };
      }
      if (distance(s.player, WORLD.exit) <= 60) {
        return { type: 'exit', text: s.printer.state === 'done' ? '打卡下班！' : '先把文件打印完', enabled: s.printer.state === 'done' };
      }
      return null;
    }
    makeNoise() {
      const s = this.state;
      s.bosses.forEach(boss => {
        if (boss.mode !== 'chase' && boss.mode !== 'search' && distance(boss, WORLD.printer) < 440) {
          boss.mode = 'investigate'; boss.target = { ...WORLD.printer.approach };
          boss.investigateTime = 6; boss.pathTimer = 0;
        }
      });
    }
    interact() {
      const action = this.interaction(), s = this.state;
      if (!action) return;
      if (!action.enabled) { this.emit('notice', action.text); return; }
      if (action.type === 'paper') { action.target.got = true; this.emit('paper', `文件 ${s.papers.filter(p => p.got).length} / 3 已收好。`); }
      if (action.type === 'print') { s.printer.state = 'printing'; this.makeNoise(); this.emit('print', '打印开始。主管听见了，先找个掩体。'); }
      if (action.type === 'repair') {
        s.printer.repaired = true; s.printer.state = 'printing';
        this.makeNoise(); this.emit('repair', '卡纸已修好，这次不会再卡了。');
      }
      if (action.type === 'exit') { s.phase = 'won'; s.player.moving = false; this.emit('win', '08:00 下班打卡成功！周九见。'); }
    }
    canSee(boss) {
      const s = this.state, d = distance(boss, s.player);
      if (s.grace > 0 || d > (boss.mode === 'chase' ? 190 : 155) || !lineClear(boss, s.player)) return false;
      const angle = Math.atan2(s.player.y - boss.y, s.player.x - boss.x) - boss.angle;
      return d < 44 || Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 1.02;
    }
    steer(boss, target, speed, dt) {
      boss.pathTimer -= dt;
      let next = target;
      if (!lineClear(boss, target, boss.r)) {
        if (boss.pathTimer <= 0 || !boss.path.length) {
          boss.path = pathBetween(boss, target, boss.r); boss.pathTimer = 0.45;
        }
        while (boss.path.length && distance(boss, boss.path[0]) < 4) boss.path.shift();
        next = boss.path[0];
      }
      if (!next || distance(boss, next) < 2) { boss.moving = false; return; }
      const angle = Math.atan2(next.y - boss.y, next.x - boss.x), step = Math.min(speed * dt, distance(boss, next));
      boss.angle = angle; boss.moving = true;
      move(boss, Math.cos(angle) * step, Math.sin(angle) * step);
    }
    updateBoss(boss, index, dt) {
      const s = this.state, visible = this.canSee(boss);
      boss.suspicion = clamp(boss.suspicion + (visible ? 1.8 : -0.7) * dt, 0, 1);
      if (visible && (boss.suspicion >= 1 || boss.mode === 'chase')) {
        if (boss.mode !== 'chase') this.emit('alert', '主管发现你了！绕到桌子后面甩开他。');
        boss.mode = 'chase'; boss.memory = 2; boss.target = { x: s.player.x, y: s.player.y };
      } else if (boss.mode === 'chase') {
        boss.memory -= dt;
        if (boss.memory <= 0) { boss.mode = 'search'; boss.investigateTime = 2; }
      }
      if (boss.mode === 'search' || boss.mode === 'investigate') {
        boss.investigateTime -= dt;
        if (boss.investigateTime <= 0) { boss.mode = 'patrol'; boss.pathTimer = 0; boss.path = []; }
      }
      let target = boss.target, speed = boss.mode === 'chase' ? 116 : boss.mode === 'investigate' ? 65 : 47;
      if (boss.mode === 'patrol') {
        const route = WORLD.routes[index];
        target = route[boss.route];
        if (distance(boss, target) < 5) { boss.route = (boss.route + 1) % route.length; target = route[boss.route]; }
        speed = index ? 43 : 48;
      }
      if (s.printer.state === 'done') speed *= 1.12;
      if (visible && boss.mode !== 'chase') {
        // Stop to identify a visible employee before committing to a chase.
        boss.angle = Math.atan2(s.player.y - boss.y, s.player.x - boss.x);
        boss.moving = false;
      } else if (target) this.steer(boss, target, speed, dt);
      if (s.grace <= 0 && distance(boss, s.player) < boss.r + s.player.r - 5 && lineClear(boss, s.player)) this.rewind('被主管抓到了');
    }
    tick(dt, input) {
      const s = this.state;
      if (s.phase === 'rewinding') { s.rewindTime -= dt; if (s.rewindTime <= 0) this.finishRewind(); return; }
      if (s.phase !== 'playing') return;
      s.elapsed += dt; s.runTime += dt; s.grace = Math.max(0, s.grace - dt);
      if (s.elapsed >= CONFIG.duration) { this.rewind('这轮周八时间用完了'); return; }
      s.stunned = Math.max(0, s.stunned - dt);
      if (this.options.slack && s.elapsed >= s.nextSlack) {
        s.stunned = 2; s.nextSlack += 20; this.emit('slack', '周八摸鱼故障：两秒后恢复操作。');
      }
      let dx = clamp(input.x || 0, -1, 1), dy = clamp(input.y || 0, -1, 1);
      const length = Math.hypot(dx, dy);
      if (length > 1) { dx /= length; dy /= length; }
      if (this.options.inverted) { dx *= -1; dy *= -1; }
      s.player.moving = length > 0 && s.stunned === 0;
      if (s.player.moving) {
        s.player.facing = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
        move(s.player, dx * CONFIG.playerSpeed * dt, dy * CONFIG.playerSpeed * dt);
      }
      if (s.printer.state === 'printing') {
        s.printer.progress = Math.min(1, s.printer.progress + dt / CONFIG.printSeconds);
        if (!s.printer.repaired && s.printer.progress >= 0.5) {
          s.printer.progress = 0.5; s.printer.state = 'jammed'; this.emit('jam', '文件卡在了周八。回打印机按空格维修。');
        } else if (s.printer.progress >= 1) { s.printer.state = 'done'; this.emit('done', '打印完成！主管开始加快巡逻，去右上角打卡。'); }
      }
      if (s.printer.state === 'printing' || s.printer.state === 'jammed') {
        s.noiseTime -= dt;
        if (s.noiseTime <= 0) { this.makeNoise(); s.noiseTime = 3; }
      }
      for (let i = 0; i < s.bosses.length && s.phase === 'playing'; i++) this.updateBoss(s.bosses[i], i, dt);
    }
    update(dt, input = {}) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      for (let remaining = dt; remaining > 1e-7; remaining -= 0.05) this.tick(Math.min(remaining, 0.05), input);
    }
  }
  return { Game, WORLD, CONFIG, obstacles, circleRect, canStand, lineClear, rayEnd, pathBetween, clockLabel, distance };
});
