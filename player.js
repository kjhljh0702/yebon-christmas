'use strict';

(() => {
  const canvas = document.getElementById('sky');
  const button = id => document.getElementById(id);
  const pause = button('toggle'), sound = button('sound'), full = button('full');
  const chapters = Array.from(document.querySelectorAll('#chapters button'));
  const descriptions = [
    'Merry Christmas! 초록과 빨강 문자로 쓴 성탄 인사',
    '반짝이는 전구와 금빛 별로 장식된 회전하는 크리스마스트리',
    '행복한 크리스마스 보내세요! - 예본 음악학원 -'
  ];
  const holds = [4,6,8];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const songs = musicBox(), snow = snowfield(), paths = flightPaths();
  const frame = new Frame(), from = new Frame(), to = new Frame();
  let render = renderer(canvas), w, h, dpr, tall;
  let layout, art = [], playing = !reduced.matches, music = false;
  let time = 0, elapsed = 0, index = 0, turn = .12, drag = null, transition = null;
  let previous = 0, request = null, progress = -1;
  const invalidate = () => {
    if (request === null && !document.hidden) request = requestAnimationFrame(animate);
  };

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    dpr = min(max(window.devicePixelRatio || 1, w < 700 ? 2 : 1.35), 3, 4200/max(w,h));
    canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    const bottom = button('controls').getBoundingClientRect().top;
    const available = max(120,bottom-(h>560?32:8));
    const cy = bottom*.52;
    const portrait = h > w*1.23;
    if (portrait !== tall) {
      tall = portrait;
      art[0] = greeting(tall);
      art[2] = academyGreeting(tall);
    }
    layout = [[1120,tall ? 950 : 775],[tall ? 633 : 672,847],[tall ? 939 : 1190,tall ? 1190 : 812]].map(([width,height],i) => ({
      scale: min((w - min(w*.056,48))/width,available/height),
      cx: w/2, cy: cy + (i===1?4:0)
    }));
    invalidate();
  }
  function controls() {
    pause.classList.toggle('paused',!playing);
    pause.setAttribute('aria-label',playing ? '일시 정지' : '재생');
    pause.title = pause.getAttribute('aria-label')+' (Space)';
    const current = transition ? transition.target : index;
    chapters.forEach((b,i) => {
      if (i === current) b.setAttribute('aria-current','true');
      else b.removeAttribute('aria-current');
    });
    canvas.setAttribute('aria-label',descriptions[current]);
    canvas.toggleAttribute('data-tree',current===1);
    progress = -1;
    invalidate();
  }
  function advance(target, manual = false) {
    if (transition && manual) {
      if (transition.target === target) return;
      index = transition.target;
      transition = null;
    }
    if (target === index || !playing || reduced.matches && manual) {
      index = target; elapsed = 0;
    } else {
      transition = { target, t:0, duration:manual ? 1.38 : 2.45 };
    }
    controls();
  }
  function animate(now) {
    request = null;
    const delta = previous ? min((now-previous)*.001,.09) : 0;
    previous = now;
    if (playing) {
      time += delta;
      if (!drag) {
        turn += delta*.55;
        if (transition) {
          transition.t += delta/transition.duration;
          if (transition.t >= 1) {
            index = transition.target; elapsed = 0; transition = null;
            controls();
          }
        } else {
          elapsed += delta;
          if (elapsed >= holds[index]) advance((index+1)%3);
        }
      }
    }
    const pct = transition ? 8 : floor(8+92*clamp(elapsed/holds[index]));
    if (pct !== progress) {
      button('chapters').style.setProperty('--elapsed',pct+'%');
      progress = pct;
    }
    frame.n = 0;
    snow(frame,w,h,time);
    if (transition) {
      from.n = to.n = 0;
      const target = transition.target;
      drawArt(from,art[index],layout[index],time,turn);
      drawArt(to,art[target],layout[target],time,turn);
      scatter(frame,from,to,paths,transition.t,w,h);
    } else {
      drawArt(frame,art[index],layout[index],time,turn);
    }
    render(frame,w,h,dpr);
    if (playing) invalidate();
  }
  function toggle() {
    playing = !playing;
    previous = 0;
    controls();
  }
  async function toggleMusic() {
    music = !music;
    try { await songs(music && !document.hidden); }
    catch { music = false; }
    sound.setAttribute('aria-pressed',String(music));
    sound.setAttribute('aria-label',music ? '음악 끄기' : '음악 켜기');
    sound.title = sound.getAttribute('aria-label')+' (M)';
  }
  if (!window.AudioContext && !window.webkitAudioContext) sound.hidden = true;
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener('click',async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { full.hidden = true; }
  });
  document.addEventListener('fullscreenchange',() => {
    const on = !!document.fullscreenElement;
    full.setAttribute('aria-pressed',String(on));
    full.setAttribute('aria-label',on ? '전체 화면 종료' : '전체 화면');
    full.title = full.getAttribute('aria-label')+' (F)';
  });
  sound.addEventListener('click',toggleMusic);
  pause.addEventListener('click',toggle);
  chapters.forEach((b,i) => b.addEventListener('click',()=>advance(i,true)));
  document.addEventListener('keydown',e => {
    if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
    if (k === 'm') toggleMusic();
    if (k === 'f' && !full.hidden) full.click();
    if (k === 'arrowright' || k === 'arrowleft')
      advance(((transition?.target ?? index)+(k==='arrowright'?1:2))%3,true);
    if (/^[123]$/.test(k)) advance(Number(k)-1,true);
  });
  canvas.addEventListener('pointerdown',e => {
    if (e.button !== 0 || !e.isPrimary || transition) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x:e.clientX, y:e.clientY, angle:turn };
    if (index===1) canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e => {
    if (!drag || index!==1 || !e.isPrimary) return;
    turn = drag.angle+(e.clientX-drag.x)*TAU/min(760,w);
    invalidate();
  });
  canvas.addEventListener('pointerup',e => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX-drag.x;
    const dy = e.clientY-drag.y;
    if (index!==1 && abs(dx)>50 && abs(dx)>abs(dy)) advance((index+(dx<0?1:2))%3,true);
    drag = null; canvas.classList.remove('dragging');
  });
  canvas.addEventListener('lostpointercapture',() => {
    drag = null; canvas.classList.remove('dragging');
  });
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',() => {
    previous = 0;
    if (music) songs(!document.hidden);
    invalidate();
  });
  canvas.addEventListener('webglcontextlost',e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{ render = renderer(canvas); invalidate(); });
  reduced.addEventListener('change',() => { if (reduced.matches && playing) toggle(); });
  art[1] = christmasTree();
  resize(); controls();
})();
