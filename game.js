(() => {
  'use strict';
  const { Game, WORLD, CONFIG, rayEnd, clockLabel } = OfficeGame;
  const game = new Game();
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const keys = new Set(), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let selectedRole = null, screen = 'home', previousPhase = 'menu', lastTime = 0, visualTime = 0;
  let toastUntil = 0, toastText = '', muted = false, audioContext = null;
  try { muted = localStorage.getItem('week-eight-muted') === 'true'; } catch (_) { /* Storage can be unavailable on file URLs. */ }
  ctx.imageSmoothingEnabled = false;

  function rect(x, y, w, h, color, context = ctx) {
    context.fillStyle = color; context.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function poly(points, color, context = ctx) {
    context.fillStyle = color; context.beginPath(); context.moveTo(...points[0]);
    points.slice(1).forEach(point => context.lineTo(...point)); context.closePath(); context.fill();
  }
  function text(value, x, y, size = 12, color = '#e6e0cc', align = 'center', context = ctx) {
    context.fillStyle = color; context.font = `700 ${size}px system-ui, sans-serif`;
    context.textAlign = align; context.fillText(value, Math.round(x), Math.round(y));
  }
  function glow(x, y, radius, color, context = ctx) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color); gradient.addColorStop(1, '#00000000');
    context.fillStyle = gradient; context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  // The original scene is kept at its 3:2 aspect ratio. All collision boxes
  // use the same coordinate system, even while the image is loading.
  const background = new Image();
  let backgroundReady = false, backgroundFailed = false;
  background.onload = () => { backgroundReady = true; draw(); };
  background.onerror = () => { backgroundFailed = true; draw(); };
  background.src = 'assets/office-background.png';

  function drawBackground() {
    if (backgroundReady) { ctx.drawImage(background, 0, 0, WORLD.width, WORLD.height); return; }
    rect(0, 0, WORLD.width, WORLD.height, '#172a32');
    for (const d of [...WORLD.desks, WORLD.printer.rect, WORLD.exit.rect]) {
      rect(d.x, d.y, d.w, d.h, '#384a50');
      rect(d.x, d.y, d.w, 3, '#738279');
    }
    text(backgroundFailed ? '场景图片未加载，请检查 assets 文件夹' : '正在打开办公室…', 480, 70, 14);
  }

  function marker(label, x, y, color) {
    ctx.font = '700 10px system-ui, sans-serif';
    const width = ctx.measureText(label).width + 15;
    rect(x - width / 2, y - 12, width, 19, '#102129e6');
    rect(x - width / 2, y + 6, width, 1, color);
    text(label, x, y + 1, 10, color);
  }

  function drawPaper(p, index) {
    if (p.got) return;
    const bob = reducedMotion ? 0 : Math.sin(visualTime * 2.8 + index) * 2;
    glow(p.x, p.y, 33, '#f6d77435');
    ctx.strokeStyle = '#eed17b65'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p.x, p.y + 9, 18, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.translate(p.x, p.y + bob); ctx.rotate((index - 1) * 0.13);
    rect(-9, -12, 19, 23, '#87774f'); rect(-10, -14, 18, 23, '#f2db8d'); rect(-7, -10, 10, 2, '#a29566');
    rect(-7, -4, 12, 1, '#a29566'); rect(-7, 1, 9, 1, '#a29566'); poly([[3, -14], [8, -9], [3, -9]], '#fff0bc');
    ctx.restore(); text(`文件 ${index + 1}`, p.x, p.y - 26 + bob, 9, '#f3df99');
  }

  function drawPrinter() {
    const { printer } = game.state, { x, y, approach } = WORLD.printer;
    const busy = printer.state === 'printing' || printer.state === 'jammed';
    const color = printer.state === 'jammed' ? '#fb795a' : printer.state === 'done' ? '#b4dba3' : '#edd487';
    if (busy) {
      const radius = reducedMotion ? 45 : 24 + (visualTime * 24) % 60;
      ctx.strokeStyle = `rgba(235,185,96,${(1 - (radius - 24) / 60) * 0.5})`;
      ctx.beginPath(); ctx.ellipse(x, y, radius, radius * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (printer.state === 'jammed') glow(x + 20, y - 35, 40, '#fc59337a');
    if (game.state.papers.every(p => p.got) && printer.state !== 'done') glow(approach.x, approach.y, 32, '#f2d36b4a');
    marker(printer.state === 'jammed' ? '卡纸！靠近维修' : printer.state === 'done' ? '打印完成 ✓' : busy ? '打印中 · 有噪声' : '02 · 打印机', x, 178, color);
    if (printer.state !== 'idle') { rect(x - 29, 190, 58, 4, '#172b30'); rect(x - 29, 190, 58 * printer.progress, 4, color); }
  }

  function drawExit() {
    const ready = game.state.printer.state === 'done', { x, y, approach } = WORLD.exit;
    const color = ready ? '#eeda8d' : '#9bb5a8';
    if (ready) {
      glow(x, y, 48, '#f6dd6955'); glow(approach.x, approach.y, 35, '#f6dd6940');
      ctx.strokeStyle = '#f2dc8a'; ctx.lineWidth = 2;
      ctx.strokeRect(WORLD.exit.rect.x - 3, WORLD.exit.rect.y - 3, WORLD.exit.rect.w + 6, WORLD.exit.rect.h + 6);
    }
    marker(ready ? '空格 · 下班！' : '03 · 打卡机', x - 8, 173, color);
  }

  function drawVision(boss) {
    if (game.state.phase === 'menu') return;
    const chase = boss.mode === 'chase', radius = chase ? 190 : 155;
    ctx.beginPath(); ctx.moveTo(boss.x, boss.y);
    for (let i = 0; i <= 30; i++) {
      const angle = boss.angle - 1.02 + 2.04 * i / 30;
      const end = rayEnd(boss, { x: boss.x + Math.cos(angle) * radius, y: boss.y + Math.sin(angle) * radius });
      ctx.lineTo(end.x, end.y);
    }
    ctx.closePath(); ctx.fillStyle = chase ? '#ec6a4e25' : '#f4dc8e16'; ctx.fill();
    ctx.strokeStyle = chase ? '#f18a6350' : '#e9dfad30'; ctx.lineWidth = 1; ctx.stroke();
  }

  function drawPerson(person, boss = false, index = 0) {
    const s = game.state, x = Math.round(person.x), y = Math.round(person.y);
    const walking = person.moving && s.phase === 'playing';
    const bob = walking && !reducedMotion ? Math.round(Math.sin(visualTime * 13)) : 0;
    const female = !boss && s.role === 'female';
    const facing = boss ? Math.abs(Math.cos(person.angle)) > 0.6 ? Math.cos(person.angle) > 0 ? 'right' : 'left' : Math.sin(person.angle) > 0 ? 'down' : 'up' : person.facing;
    const side = facing === 'right' ? 1 : facing === 'left' ? -1 : 0, back = facing === 'up';
    ctx.fillStyle = '#0a171b70'; ctx.beginPath(); ctx.ellipse(x + 2, y + 4, boss ? 17 : 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (!boss) {
      ctx.strokeStyle = s.grace > 0 ? '#e5d791' : '#c0dac39a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(x, y + 2, 16, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const hair = boss ? '#3c3f3a' : female ? '#49382c' : '#59402d';
    const shirt = boss ? '#303f43' : female ? '#b0b8a1' : '#b8c4bc';
    const shade = boss ? '#223238' : female ? '#8f9e8e' : '#94aaa6';
    // The coordinates represent feet, so sprites sort correctly against partitions.
    rect(x - 8, y - 10, 6, 12 + bob, '#273b40'); rect(x + 2, y - 10, 6, 12 - bob, '#24363c');
    rect(x - 10, y - 1 + bob, 9, 5, '#17262c'); rect(x + 1, y - 1 - bob, 10, 5, '#18272b');
    poly([[x - 11, y - 28], [x - 7, y - 33], [x + 7, y - 33], [x + 12, y - 27], [x + 9, y - 9], [x - 9, y - 9]], shirt);
    rect(x + 7, y - 27, 5, 17, shade); rect(x - 14, y - 26 + bob, 5, 14, shirt); rect(x + 11, y - 26 - bob, 5, 14, shade);
    rect(x - 14, y - 14 + bob, 5, 6, '#d0a078'); rect(x + 11, y - 14 - bob, 5, 6, '#ba8b66');
    if (!back) {
      poly([[x - 6, y - 31], [x, y - 25], [x + 6, y - 31], [x + 3, y - 23], [x - 3, y - 23]], '#e5e4cc');
      if (boss || !female) poly([[x - 2, y - 27], [x + 2, y - 27], [x + 3, y - 15], [x, y - 12], [x - 2, y - 15]], boss ? '#b45a44' : '#34484a');
      if (!boss) { rect(x + 5, y - 19, 5, 7, '#ddd5b6'); rect(x + 6, y - 17, 3, 2, '#6a9497'); }
    }
    rect(x - 10 + side, y - 47 + bob, 20, 18, '#dbad82'); rect(x + 7 + side, y - 45 + bob, 4, 13, '#c5966d');
    rect(x - 12 + side, y - 41 + bob, 3, 6, '#c2936c');
    poly([[x - 12, y - 43 + bob], [x - 12, y - 52 + bob], [x - 6, y - 57 + bob], [x + 5, y - 56 + bob], [x + 12, y - 50 + bob], [x + 10, y - 42 + bob], [x + 3, y - 47 + bob], [x - 1, y - 44 + bob], [x - 6, y - 47 + bob]], hair);
    rect(x - 7, y - 54 + bob, 12, 4, boss ? '#56584c' : '#70523a');
    if (back) rect(x - 10, y - 47 + bob, 20, 15, hair);
    else if (side) { rect(x + side * 6, y - 40 + bob, 2, 3, '#29312d'); rect(x + side * 6 - 1, y - 44 + bob, 4, 2, hair); }
    else { rect(x - 6, y - 40 + bob, 3, 3, '#29312d'); rect(x + 4, y - 40 + bob, 3, 3, '#29312d'); rect(x - 7, y - 44 + bob, 5, 2, hair); rect(x + 3, y - 44 + bob, 5, 2, hair); }
    if (female) { rect(x - 12 - side * 3, y - 40 + bob, 6, 13, hair); rect(x - 11 - side * 3, y - 29 + bob, 5, 7, '#594133'); }
    if (boss) {
      rect(x - 10, y - 43 + bob, 3, 7, '#9a9e8a'); rect(x + 8, y - 43 + bob, 3, 7, '#818a7d');
      if (index && !back) { rect(x - 7, y - 41 + bob, 15, 1, '#849487'); }
      if (person.mode === 'chase') text('!', x, y - 65, 20, '#ff8a62');
      else if (person.mode === 'investigate' || person.mode === 'search') text('?', x, y - 65, 15, '#f0d38b');
      if (person.suspicion > 0 && person.mode !== 'chase') { rect(x - 12, y - 65, 24, 3, '#273b3b'); rect(x - 12, y - 65, 24 * person.suspicion, 3, '#f4cf78'); }
    } else if (s.stunned > 0) { rect(x + 12, y - 32, 9, 13, '#223840'); rect(x + 13, y - 30, 7, 8, '#bdd4bd'); text('摸鱼中…', x, y - 66, 10, '#f2d77f'); }
    else if (s.grace > 0) text('暂时安全', x, y - 65, 9, '#efe2a5');
  }

  function draw() {
    ctx.clearRect(0, 0, WORLD.width, WORLD.height); drawBackground();
    ctx.save();
    const b = WORLD.bounds; ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    game.state.bosses.forEach(drawVision);
    ctx.restore();
    game.state.papers.forEach(drawPaper); drawPrinter(); drawExit();
    const layers = game.state.bosses.map((boss, i) => ({ y: boss.y, render: () => drawPerson(boss, true, i) }));
    if (backgroundReady) WORLD.occluders.forEach(d => layers.push({ y: d.depth, render: () => {
      const sx = background.naturalWidth / WORLD.width, sy = background.naturalHeight / WORLD.height;
      ctx.drawImage(background, d.x * sx, d.y * sy, d.w * sx, d.h * sy, d.x, d.y, d.w, d.h);
    } }));
    layers.push({ y: game.state.player.y, render: () => drawPerson(game.state.player) });
    layers.sort((a, b) => a.y - b.y).forEach(layer => layer.render());
  }

  function unlockAudio() {
    if (muted) return;
    try { audioContext ||= new (window.AudioContext || window.webkitAudioContext)(); if (audioContext.state === 'suspended') audioContext.resume().catch(() => {}); } catch (_) { /* Audio is optional. */ }
  }
  function sound(type) {
    if (muted || !audioContext || audioContext.state !== 'running') return;
    const notes = { paper: [640, 880], print: [180, 240], repair: [400, 600], jam: [180, 120], alert: [320, 260], done: [550, 740, 880], win: [440, 660, 880, 1100], rewind: [260, 180, 90] }[type];
    if (!notes) return;
    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain(), t = audioContext.currentTime + index * 0.09;
      oscillator.type = 'triangle'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(0.035, t + 0.012); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(t); oscillator.stop(t + 0.13);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }
  function showToast(message, seconds = 3.7) { toastText = message; toastUntil = performance.now() + seconds * 1000; }
  function setText(id, value) { const el = $(id); if (el.textContent !== value) el.textContent = value; }
  function showScreen(name) {
    screen = name; document.body.dataset.view = name;
    $('home-screen').hidden = name !== 'home'; $('select-screen').hidden = name !== 'select'; $('game-screen').hidden = name !== 'game';
    keys.clear();
  }
  function focusFirst() { requestAnimationFrame(() => (document.querySelector('.role-choice.selected') || document.querySelector('.role-choice')).focus()); }
  function start() {
    if (!selectedRole) return;
    unlockAudio(); game.start(selectedRole, { inverted: !$('normal-controls').checked, slack: $('slack-challenge').checked });
    previousPhase = 'menu'; showScreen('game'); canvas.focus(); syncUI();
  }
  function goHome() { game.returnHome(); showScreen('home'); $('play-button').focus(); toastUntil = 0; }
  function pause() { game.pause(); keys.clear(); syncUI(); }
  function resume() { keys.clear(); game.resume(); canvas.focus(); syncUI(); }
  function performAction() { unlockAudio(); game.interact(); syncUI(); }

  function syncUI() {
    const s = game.state;
    for (const event of game.drainEvents()) { if (event.message && event.type !== 'rewind' && event.type !== 'win') showToast(event.message); sound(event.type); }
    if (screen !== 'game') return;
    const count = s.papers.filter(p => p.got).length, done = s.printer.state === 'done';
    setText('clock', s.phase === 'won' ? '08:00' : clockLabel(s.elapsed));
    setText('remaining', s.phase === 'won' ? '今天的工作已完成' : `本轮剩余 ${Math.ceil(CONFIG.duration - s.elapsed)} 秒`);
    $('clock').parentElement.classList.toggle('urgent', CONFIG.duration - s.elapsed <= 15);
    setText('cycle', `第 ${s.cycle} 轮周八`); setText('employee', `员工 · ${s.role === 'female' ? '小林' : '小周'}`);
    setText('papers', `已收集 ${count} / 3`);
    setText('printerState', { idle: '在办公室上方偏左', printing: '正在打印，可以暂时离开', jammed: '卡纸了！按空格维修', done: '打印完成，马上下班' }[s.printer.state]);
    $('task-files').className = count === 3 ? 'done' : 'active';
    $('task-printer').className = done ? 'done' : count === 3 ? 'active' : '';
    $('task-exit').className = s.phase === 'won' ? 'done' : done ? 'active' : '';
    setText('print-percent', `${Math.round(s.printer.progress * 100)}%`); $('print-progress').value = s.printer.progress;
    setText('print-hint', { idle: '收齐文件后，靠近打印机按空格。', printing: '噪声会吸引主管。隔板后面更安全。', jammed: '文件卡在了周八。回去修一次就好。', done: '右上角的打卡机亮了。最后一段路！' }[s.printer.state]);
    const chase = s.bosses.some(b => b.mode === 'chase'), investigate = s.bosses.some(b => b.mode === 'investigate'), suspicious = s.bosses.some(b => b.suspicion > 0.15);
    setText('bossState', s.phase === 'won' ? '值班结束，成功下班' : s.grace > 0 ? '刚到公司，暂时安全' : chase ? '主管正在追赶！' : suspicious ? '主管好像看见你了' : investigate ? '主管在检查打印机' : '主管正在巡逻');
    setText('boss-hint', s.phase === 'won' ? '这一轮周八，你走到了出口。' : chase ? '绕到桌子后，离开他的视线。' : investigate ? '可以利用这个机会绕路。' : '扇形区域是视野，隔板可以挡住它。');
    $('bossState').closest('.boss-card').classList.toggle('danger', s.phase !== 'won' && (chase || suspicious));
    setText('controls-label', game.options.inverted ? '周八异常 · 方向反转' : '辅助操作 · 正常方向');
    setText('direction-guide', game.options.inverted ? '↑ 向下　↓ 向上　← 向右　→ 向左' : '↑ 向上　↓ 向下　← 向左　→ 向右');
    setText('touch-direction', game.options.inverted ? '方向已反转' : '当前为正常方向');
    const warning = game.options.slack && s.nextSlack - s.elapsed <= 3;
    setText('slack-status', s.stunned > 0 ? `摸鱼故障还剩 ${s.stunned.toFixed(1)} 秒` : warning ? `${Math.ceil(s.nextSlack - s.elapsed)} 秒后摸鱼故障，先躲好！` : game.options.slack ? `距下次摸鱼故障还有 ${Math.ceil(s.nextSlack - s.elapsed)} 秒` : '文件和打印进度会跨循环保留。');
    $('slack-status').classList.toggle('warning', warning || s.stunned > 0);
    const action = game.interaction();
    const objective = done ? '去右上角的打卡机下班' : s.printer.state === 'jammed' ? '回到打印机，按空格维修' : s.printer.state === 'printing' ? '正在打印，找个隔板躲一躲' : count === 3 ? '去上方偏左的打印机' : '寻找发光的文件，靠近后按空格';
    setText('context-text', action ? action.text : objective);
    $('context').className = `context ${action?.enabled ? 'actionable' : 'passive'}`;
    $('context').hidden = s.phase !== 'playing';
    $('toast').textContent = toastText; $('toast').classList.toggle('show', performance.now() < toastUntil && s.phase === 'playing');
    $('pause-screen').hidden = s.phase !== 'paused'; $('rewind-screen').hidden = s.phase !== 'rewinding'; $('win-screen').hidden = s.phase !== 'won';
    setText('rewind-reason', s.reason);
    setText('rewind-kept', `已保留 ${count} 份文件 · 打印 ${Math.round(s.printer.progress * 100)}%${s.printer.repaired ? ' · 卡纸已修复' : ''}`);
    if (s.phase !== previousPhase) {
      keys.clear();
      if (s.phase === 'paused') $('resume').focus();
      if (s.phase === 'won') {
        $('win-stats').replaceChildren();
        [[s.cycle, '轮周八'], [Math.ceil(s.runTime), '秒实际用时'], [s.captures, '次被抓']].forEach(([value, label]) => {
          const item = document.createElement('div'), number = document.createElement('b'); number.textContent = value; item.append(number, label); $('win-stats').append(item);
        });
        $('play-again').focus();
      }
      previousPhase = s.phase;
    }
    $('pause').disabled = !['playing', 'paused'].includes(s.phase);
    setText('pause', s.phase === 'paused' ? '继续 ▶' : '暂停 Ⅱ');
  }

  document.querySelectorAll('.role-choice').forEach(button => button.addEventListener('click', () => {
    selectedRole = button.dataset.role;
    document.querySelectorAll('.role-choice').forEach(item => { const selected = item === button; item.classList.toggle('selected', selected); item.setAttribute('aria-pressed', selected); });
    $('start').disabled = false; setText('start', `${selectedRole === 'female' ? '小林' : '小周'}，开始值班 →`);
  }));
  $('play-button').onclick = () => { showScreen('select'); focusFirst(); };
  $('back-home').onclick = goHome; $('start').onclick = start;
  $('pause').onclick = () => game.state.phase === 'paused' ? resume() : pause();
  $('resume').onclick = resume; $('restart').onclick = start; $('leave').onclick = goHome;
  $('play-again').onclick = start; $('win-home').onclick = goHome;
  $('brand-pause').onclick = event => { event.preventDefault(); pause(); };
  function updateSoundButton() { setText('sound', muted ? '音效：关' : '音效：开'); $('sound').setAttribute('aria-pressed', muted); }
  $('sound').onclick = () => { muted = !muted; try { localStorage.setItem('week-eight-muted', String(muted)); } catch (_) {} unlockAudio(); updateSoundButton(); };
  updateSoundButton();
  $('fullscreen').onclick = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else showToast('这个浏览器暂不支持全屏，请使用横屏。'); }
    catch (_) { showToast('未能进入全屏，仍可继续游戏。'); }
  };
  document.addEventListener('fullscreenchange', () => setText('fullscreen', document.fullscreenElement ? '退出全屏 ↙' : '全屏 ↗'));
  const moveCodes = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
  window.addEventListener('keydown', event => {
    if (screen !== 'game' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Tab') {
      const dialog = document.querySelector('.stage-overlay:not([hidden]) .dialog');
      if (dialog) {
        const buttons = [...dialog.querySelectorAll('button')], first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      return;
    }
    if (event.code === 'Escape' && !event.repeat) { event.preventDefault(); if (game.state.phase === 'paused') resume(); else pause(); return; }
    if (game.state.phase !== 'playing') return;
    if (moveCodes.has(event.code)) { event.preventDefault(); keys.add(event.code); }
    if (['Space', 'KeyE', 'KeyR'].includes(event.code)) {
      if (document.activeElement?.tagName === 'BUTTON' && event.code === 'Space') return;
      event.preventDefault(); if (event.repeat) return;
      if (event.code === 'KeyR') { game.rewind(); syncUI(); } else performAction();
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { keys.clear(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); pause(); } });
  document.querySelectorAll('[data-key]').forEach(button => {
    button.addEventListener('pointerdown', event => { event.preventDefault(); if (game.state.phase !== 'playing') return; keys.add(button.dataset.key); button.setPointerCapture(event.pointerId); });
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(eventName, () => keys.delete(button.dataset.key));
  });
  $('touch-interact').onclick = performAction;
  function loop(time) {
    const dt = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0; lastTime = time;
    if (screen === 'game') {
      if (game.state.phase === 'playing') visualTime += dt;
      const input = { x: Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA')), y: Number(keys.has('ArrowDown') || keys.has('KeyS')) - Number(keys.has('ArrowUp') || keys.has('KeyW')) };
      game.update(dt, input); syncUI(); draw();
    }
    requestAnimationFrame(loop);
  }
  draw(); requestAnimationFrame(loop);
})();
