'use strict';

const TAU = 2 * Math.PI;
const { sin, cos, sqrt, abs, max, min, floor, pow } = Math;
const clamp = n => min(1, max(0, n));
const mix = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function color(a, b, t) {
  t = clamp(t);
  return (mix(a >> 16, b >> 16, t) << 16)
    + (mix((a >> 8) & 255, (b >> 8) & 255, t) << 8)
    + floor(mix(a & 255, b & 255, t));
}

// All three artworks use the same alphabet. The last two atlas cells are soft light and a glint.
const HALO = 126, GLINT = 127;
const gold = 0xffd477, cream = 0xfff4c4;
const greens = [0x20966e, 0x42c181, 0x62dc96, 0x9bf6ad];
const dense = '##@%%&WM8$*';
function studio(seed) {
  const random = seeded(seed);
  const pick = items => items[floor(items.length * random())];
  const points = [], lights = [];
  function put(x, y, glyph, ink, size = 10, options = {}) {
    const code = typeof glyph === 'number' ? glyph : pick(glyph).charCodeAt(0);
    const list = code === HALO ? lights : points;
    list.push({ x, y, z: 0, code, ink, size, a: 1, phase: random() * TAU, ...options });
  }
  const glow = (x, y, size, ink, a, options) => put(x, y, HALO, ink, size, { a, ...options });
  function glint(x, y, size, ink = cream, options) {
    const phase = random() * TAU;
    const props = { pulse: .48, phase, ...options };
    glow(x, y, size * 2.4, ink, .23, props);
    put(x, y, GLINT, ink, size, props);
    put(x, y, '+*', 0xfffee5, max(7, size * .36), props);
  }
  function line(fn, steps, glyph, ink, size, options) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [x, y] = fn(t);
      put(x, y, glyph, typeof ink === 'function' ? ink(t) : ink, size, options);
    }
  }
  function star(x, y, r) {
    glow(x, y, r * 5.2, 0xffad39, .27);
    glow(x, y, r * 2.7, 0xffc458, .42);
    const corners = Array.from({ length: 10 }, (_, i) => {
      const a = i * TAU / 10, l = i % 2 ? .445 : 1;
      return [sin(a) * l, -cos(a) * l];
    });
    for (let j = -13; j <= 12; j++) for (let i = -19; i <= 19; i++) {
      const u = i / 19, v = j / 13;
      const sector = (Math.atan2(u, -v) / TAU + 1) * 10 % 10;
      const k = floor(sector), a = corners[k], b = corners[(k + 1) % 10];
      const d = ((v-a[1])*(b[0]-a[0]) - (u-a[0])*(b[1]-a[1]));
      if (d < -.006) continue;
      const bright = d < .035 || k % 2;
      const c = bright ? color(0xffd953, 0xfffee0, random()) : color(0xeb811f, gold, random());
      put(x + r*u, y + r*v, bright ? '#@W*' : 'x*+%', c, r * .099, { pulse: .1 });
    }
    glint(x, y - r * .95, r * .93);
    glint(x - r * .22, y - r * .13, r * .94);
  }
  function ball(x, y, r, red, options = {}, stripe = false) {
    const base = red ? 0xff243e : 0xffbe38;
    const dim = red ? 0x76092c : 0x9e4b12;
    const step = min(5, r * .4);
    for (let j = -floor(r / step); j <= r / step; j++) {
      const v = j * step / r;
      for (let i = -floor(r * 1.5 / step); i <= r * 1.5 / step; i++) {
        const u = i * step / (r * 1.5), d = u*u + v*v;
        if (d > 1) continue;
        const nx = u + .36, ny = v + .42;
        const light = clamp(.33 + .57 * sqrt(1-d) - .4 * (u + v));
        let ink = color(dim, base, light);
        let glyph = dense;
        if (nx*nx + ny*ny < .104) ink = color(base, 0xfff8ce, .8 - (nx*nx + ny*ny) * 6);
        if (d > .88) ink = color(ink, red ? 0xff7882 : cream, .5);
        if (stripe && abs(v - .09 * cos(u * 7)) < .14) {
          ink = cream;
          glyph = '*=+';
        }
        put(x + u*r, y + v*r, glyph, ink, step * 1.24, options);
      }
    }
    glow(x, y, r * 4, base, .17, options);
  }
  function berries(x, y, r) {
    for (const [dx,dy] of [[-1,-.5],[1,-.38],[-.12,1.06]]) ball(x+dx*r,y+dy*r,r,true);
  }
  // A pine bough with paired sprays, each needle built from individual slashes.
  function pine(x, y, dx, dy, bend, width, pal = greens) {
    const length = Math.hypot(dx,dy), nx = -dy/length, ny = dx/length;
    const path = t => [x + dx*t + nx*bend*sin(t*3.14), y + dy*t + ny*bend*sin(t*3.14)];
    line(path, floor(length/4), '-=:/', 0xc3a963, 8.5);
    const count = Math.ceil(length/6.4);
    for (let i = 1; i < count; i++) for (const s of [-1,1]) {
      const t = i / count, p = path(t);
      const w = width * (.58+.45*sin(t*3.14)) * (.76+.36*random()) * min(1,(1-t)*4);
      const tip = path(min(1.05,t+w*1.12/length));
      const ex = tip[0]+s*nx*w*.77, ey = tip[1]+s*ny*w*.77;
      const str = (ex-p[0])*(ey-p[1]) < 0 ? '/:+' : '\\:+';
      line(k=>[mix(p[0],ex,k), mix(p[1],ey,k)], Math.ceil(w/3.7), str,
        k=>color(pal[0],pick(pal.slice(1)),k*.95), 8.3, { a:.93 });
    }
  }
  return { put, glow, glint, line, star, ball, berries, pine, random, pick,
    finish: () => lights.concat(points) };
}

function greeting(tall) {
  const { put, glow, glint, line, star, ball, berries, pine, random, finish } = studio(1225);
  const extra = tall ? 85 : 0;
  const wordHeight = tall ? 1.21 : 1;
  const baseY = tall ? [-36, 271] : [-31, 217];

  // Rasterize the letter outlines only as a coverage mask. No solid lettering is drawn.
  const mask = document.createElement('canvas');
  mask.width = 2240; mask.height = 1500;
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  [merry, christmas].forEach((word, row) => {
    const sx = row ? 1.045 : 1.18;
    const sy = (row ? 1.085 : 1.055) * wordHeight;
    const width = row ? 1012 : 573;
    ctx.clearRect(0,0,mask.width,mask.height);
    ctx.save();
    ctx.setTransform(2*sx, -.072*sx, 0, 2*sy, 1120 - width*sx, 750 + 2*baseY[row] + width*sx*.036);
    for (const [offset, path] of word) {
      ctx.save(); ctx.translate(offset,0);
      ctx.fill(new Path2D(path)); ctx.restore();
    }
    ctx.restore();
    const data = ctx.getImageData(0,0,2240,1500).data;
    const at = (x,y) => data[4 * (floor(x*2+1120) + floor(y*2+750)*2240) + 3] / 255;
    for (let y = -330; y <= 328; y += 8.1) for (let x = -540; x <= 540; x += 5.35) {
      const coverage = at(x,y)+at(x-1.7,y-2.8)+at(x+1.7,y-2.8)+at(x-1.7,y+2.8)+at(x+1.7,y+2.8);
      if (coverage < .95) continue;
      const rim = !at(x-2,y-5);
      const light = clamp((baseY[row]-y-.036*x)/(146*sy) + random()*.35-.1);
      let ink = row ? color(0xff193a,0xff725a,light) : color(0x0ae78c,0x86ffad,light);
      if (rim) ink = color(ink, row ? 0xffbb83 : 0xccffb5,.64);
      const glyph = coverage < 2 ? '+*:' : (random() > .26 ? dense : 'oxy58X+=?');
      put(x, y, glyph, ink, 10.65, { letter: true, a: .88 + .12 * random() });
    }
  });
  glow(0,-100,1020,0x0a9e69,.082);
  glow(0,130,985,0xf32235,.07);
  star(0, -305-extra, 58);
  for (const s of [-1,1]) {
    const top = -302-extra;
    pine(85*s,top,174*s,5,s*-10,25);
    pine(153*s,top-7,100*s,-46,-s*1,17);
    pine(211*s,top-1,136*s,36,s*-8,24);
    pine(253*s,top+7,77*s,-17,-s*4,16);
    pine(302*s,top+26,98*s,52,-s*7,18);
    berries(156*s,top-5,10.5);
    berries(286*s,top+17,8);
    glint(98*s,top-21,31);
    glint(229*s,top+10,19);
    glint(349*s,top+13,21);
    const bx = 399*s, by = -117 + s*19 - extra*.62, r = s < 0 ? 32 : 37;
    line(t=>[bx, mix(top+77,by-r-10,t)], floor((by-r-top-87)/7), '|:', 0xdeb162, 9);
    for (let j = -1; j <= 1; j++) put(bx+j*5,by-r-4,'#',gold,10);
    ball(bx,by,r,s>0,{},true);
    glint(bx-r*.4,by-r*.46,21);
    glint(490*s,-193-extra*.74,45);
    glint(465*s,-43-extra*.55,24);
    glint(s*321,-216-extra*.6,26);
    const y = 310+extra;
    pine(42*s, y+1, 158*s, -10, 10*s, 22);
    pine(95*s, y+4, 100*s, 24, 3*s, 15);
    pine(165*s, y-1, 91*s, -20, 1*s, 14);
    berries(81*s,y+4,9);
    line(t=>[s*(212+230*t),y-4-32*t+19*sin(t*5.1)], 43,'~-=*', t=>color(cream,0xc79136,t),8.4);
    line(t=>[s*(334+33*cos(1.4+TAU*t)+11*t),y-21+18*sin(1.4+TAU*t)],34,':*+',gold,7.5);
    glint(s*452,y-52,30);
    glint(s*142,y-21,20);
  }
  glint(0,315+extra,65);
  for (const [x,y,r] of [[-286,46,22],[273,-158,15],[355,-16,40],[-469,193,21],[297,221,32],[-354,-21,29]]) {
    glint(x,y*wordHeight,r);
  }
  return finish();
}

function christmasTree() {
  const { put, glow, glint, star, ball, random, pick, finish } = studio(6142);
  const top = -304;
  const radius = y => 9 + (y - top) * .445;
  const treePoint = (a, r) => ({ z: r*cos(a), turn: true });
  star(0, -347, 57);
  glow(0,10,860,0x059754,.16);
  glow(0,210,650,0x12ac63,.09);
  for (let y = 235; y < 352; y += 7) for (let x = -25; x <= 25; x += 5)
    put(x,y,'#%|X',pick([0x81532d,0xa47544,0x60331a]),9.5);

  // Irregular, overlapping whorls. The hanging lights sit just beyond their tips.
  for (let tier = 0; tier < 10; tier++) {
    const apex = top + tier*54;
    const height = 80 + tier*4;
    const sprays = 13 + tier * 4;
    for (let i = 0; i < sprays; i++) {
      const angle = (i + random()*.65) / sprays * TAU + tier*2.41;
      const spread = .86 + random()*.17;
      const tilt = (random()-.5)*.42;
      const length = height*(.81+.25*random());
      for (let j = 0; j < 43; j++) {
        const t = random();
        const y = apex + t*length + (random()-.48)*22;
        const r = radius(y)*(.66 + .36*sqrt(t)) * spread + 7*random();
        const a = angle + tilt*t + (random()-.5) * 34 / (r+26);
        const light = clamp(.22 + .45*t + random()*.52 - .14*tier/9);
        let ink = color(0x053f38,0x28bb6d,light);
        if (random() < .17) ink = color(ink,0xbff59e,random()*.8);
        put(sin(a)*r, y, '/\\x+*^v>;|#', ink, 8+random()*3.6, treePoint(a,r));
      }
    }
  }

  for (let i = 0; i <= 1180; i++) {
    const u = i / 1180, a = u * TAU * 5.2;
    const y = top + 57 + u*523 - (9+13*u)*cos(a*4);
    const r = radius(y)*1.01 + 6;
    const x = r*sin(a);
    const props = treePoint(a,r);
    if (i%2 === 0) put(x,y,':*+o',pick([0xffba42,0xffd37a,0xf79432,cream]),8.6,props);
    if (i%11 === 0) {
      const size = 19+22*random();
      const tone = pick([cream,0xffd061,0xffcb6c,0xffeb98]);
      const phase = random() * TAU;
      glow(x,y,size*1.8,0xffab2f,.49,{ ...props, pulse: .58, phase });
      put(x,y,'*',cream,12,{ ...props, pulse:.28, phase });
      if (i%33 === 0) glint(x,y,size,tone,{ ...props, phase });
    }
  }
  for (let i = 0; i < 95; i++) {
    const a = TAU*random(), y = top+45+540*sqrt(random());
    const r = radius(y)*(.84+.21*random());
    const ink = pick([0xf83e3a,0xffe090,0xffad35,0xfff4a5]);
    const p = { ...treePoint(a,r), pulse:.5 };
    put(r*sin(a),y,'@*',ink,13,p);
    glow(r*sin(a),y,43,ink,.46,p);
  }
  for (let tier = 0; tier < 7; tier++) {
    const count = 4+floor(tier*1.75);
    for (let i = 0; i < count; i++) {
      const a = (i+.22*random())/count*TAU + tier*2.2;
      const y = -213+tier*75+random()*29;
      const r = radius(y)+10;
      const size = 10 + 4*random()+tier*.65;
      const x = r*sin(a), props = treePoint(a,r);
      put(x,y-size-4,'#',gold,8,props);
      ball(x,y,size,(i+tier)%3 !== 0,props,i%4 === 1);
      if (random()<.42) glint(x-size*.34,y-size*.41,18,cream,props);
    }
  }

  // Gift boxes are separate 3D objects. Each face has a gold ribbon and its own lighting.
  for (let i = 0; i < 9; i++) {
    const a = (i+.27)*TAU/9, r = 180+random()*52;
    const cx = r*sin(a), cz = r*cos(a);
    const w = 30 + random()*20, h = 47 + random()*45;
    const ink = pick([0xe02644, 0xc51c32, 0xe59a39, 0xc02c32]);
    const ribbon = ink === 0xe59a39 ? 0xff3641 : gold;
    for (let f = 0; f < 4; f++) {
      const dir = a + f*TAU/4;
      for (let u = -w; u <= w; u += 5.2) for (let v = 0; v < h; v += 7.2) {
        const x = cx + w*sin(dir) + u*cos(dir), z = cz+w*cos(dir)-u*sin(dir);
        const c = abs(u) < 6 || abs(v-11)<4 ? ribbon : ink;
        put(x, 351-h+v, '#@&%X', c, 9.7, { z, turn:true, face:dir, box:true });
      }
    }
    for (let u = -w; u <= w; u += 5) for (let v = -w; v <= w; v += 6.5) {
      const x = cx + v*sin(a) + u*cos(a), z = cz+v*cos(a)-u*sin(a);
      put(x,351-h,'*#x',abs(u)<5 || abs(v)<5 ? ribbon : color(ink,0xffad79,.22),
        8.3, { z, turn:true, box:true, a:.5 });
    }
    for (let j = 0; j < 36; j++) {
      const t = j/36*TAU, u = 23*cos(t);
      put(cx+u*cos(a),347-h-13*abs(sin(2*t)),'xo*',ribbon,8,
        { z:cz-u*sin(a), turn:true, box:true });
    }
  }
  return finish();
}

function academyGreeting(tall) {
  const { put, glow, glint, line, star, berries, pine, random, finish } = studio(2512);
  const mint = [0x1ada89, 0x9affbf];
  const red = [0xff274a, 0xff8d74];
  const ivory = [0xffd489, 0xfffced];
  const amber = [0xffb238, 0xffedac];
  const mask = document.createElement('canvas');
  mask.width = 2400;
  mask.height = 470;
  const ctx = mask.getContext('2d', { willReadFrequently:true });

  // Use the same shapes everywhere, even when the device has no Korean fonts.
  // The signature gets a finer grid so the counters of the smaller letters stay open.
  function write(text, y, width, tones, pitch, tracking = 8) {
    const letters = Array.from(text, ch => hangul[ch]);
    const units = letters.reduce((sum, [advance]) => sum + advance + tracking, -tracking);
    const scale = width / units;
    let pen = -width/2;
    ctx.clearRect(0,0,mask.width,mask.height);
    let colorBreak = Infinity;
    for (const [advance, path] of letters) {
      if (path) {
        ctx.save();
        ctx.setTransform(2*scale,0,0,2*scale,1200+2*pen,235+128*scale);
        ctx.fill(new Path2D(path));
        ctx.restore();
      } else if (tones.length > 1) {
        colorBreak = pen + advance*scale/2;
      }
      pen += (advance+tracking)*scale;
    }
    const data = ctx.getImageData(0,0,mask.width,mask.height).data;
    const at = (x,dy) => data[4*(floor(1200+x*2)+floor(235+dy*2)*mask.width)+3];
    for (let dy = -108; dy < 108; dy += pitch*1.46) {
      for (let x = -width/2; x <= width/2; x += pitch) {
        const amount = at(x,dy)+at(x+pitch*.35,dy)+at(x-pitch*.35,dy)+
          at(x,dy-pitch*.5)+at(x,dy+pitch*.5);
        if (amount < 410) continue;
        const [bottom,top] = tones[x < colorBreak ? 0 : 1];
        let ink = color(bottom,top,clamp(.5-dy/(150*scale)+random()*.24-.08));
        if (!at(x,dy-pitch*1.5)) ink = color(ink,0xfff6ce,.42);
        const glyph = amount < 620 ? '+*x' : random() < .17 ? 'Xo58*' : dense;
        put(x,y+dy,glyph,ink,pitch*1.94,{ letter:true });
      }
    }
  }

  // A gold staff carries beamed eighth notes on either side of the star.
  const staffY = tall ? -477 : -300;
  const length = tall ? 361 : 422;
  const staff = x => staffY - 20*sin((x-80)*TAU/length*.82) + (x-80)*.035;
  for (const s of [-1,1]) {
    for (let j = -2; j <= 2; j++) {
      line(t=>{
        const x = 79+t*length;
        return [x*s,staff(x)+j*12];
      },floor(length/5),'-.=',t=>color(0x87572c,0xfed077,sin(t*Math.PI)),7.6,{a:.7});
    }
    function note(x,y) {
      const stem = x+11;
      for (let v = -8; v <= 8; v += 3.4) {
        for (let u = -13; u <= 13; u += 2.35) {
          if ((u/13)**2 + (v/9)**2 < 1) put(x+u,y+v-u*.31,'@%#',color(gold,cream,random()),5.7);
        }
      }
      line(t=>[stem,y-3-49*t],14,'|#',gold,6.5);
      glow(x,y,58,0xf6b138,.2);
    }
    const pair = (s<0 ? .52 : .33)*length+79;
    const ax = pair*s-27, bx = pair*s+27;
    const ay = staff(abs(ax))+15, by = ay-13;
    note(ax,ay); note(bx,by);
    for (let d = 0; d <= 8; d+=4) {
      line(t=>[mix(ax,bx,t)+11, mix(ay,by,t)-52+d],16,'#@',gold,6);
    }
    const last = 79+length*(s<0?.21:.71);
    note(s*last,staff(last)+8);
    glint(s*(length+74),staff(length+74),38);
    glint(s*(length*.81+79),staffY-42,22);
    glint(88*s,staffY+29,24);
  }
  star(0,staffY-1,57);
  if (tall) {
    write('행복한',-268,484,[mint],4.45);
    write('크리스마스',-67,846,[red],4.55);
    write('보내세요!',133,729,[ivory],4.55);
  } else {
    write('행복한 크리스마스',-111,1118,[mint,red],4.05);
    write('보내세요!',77,717,[ivory],4.6);
  }
  const signY = tall ? 388 : 297;
  write('- 예본 음악학원 -',signY,tall?733:644,[amber],2.55,14);
  glow(0,signY,610,0xffa744,.067);
  glow(0,tall?-106:-66,1000,0x1ec990,.056);
  const divider = tall ? 271 : 209;
  for (const s of [-1,1]) {
    line(t=>[s*(27+186*t),divider],37,'-.=',t=>color(gold,0x755531,t),7.5);
    glint(415*s,tall ? -287 : 49,43);
    glint((tall?358:491)*s,tall ? -237 : 126,23);
    const x = tall ? 33 : 353;
    const y = tall ? 527 : signY;
    pine(x*s,y,144*s,-10,9*s,22);
    pine((x+39)*s,y+3,87*s,24,s*4,14);
    pine((x+94)*s,y-5,95*s,-36,s*5,14);
    berries((x+31)*s,y+1,9.7);
    glint((x+141)*s,y-21,22);
    if (tall) {
      glint(413*s,131,29);
      glint(278*s,503,31);
    }
  }
  glint(0,divider,38);
  return finish();
}
