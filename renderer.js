'use strict';

// A reusable texture of printable ASCII, plus two tiny lighting sprites.
// The point size is the width of a square cell, not the ink's bounding box.
function makeAtlas() {
  const sheet = document.createElement('canvas');
  sheet.width = 1024; sheet.height = 512;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.font = 'bold 54px Menlo, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const cap = ctx.measureText('H').actualBoundingBoxAscent;
  for (let code = 33; code < 126; code++) {
    const x = (code%16)*64+32, y = floor(code/16)*64+32;
    ctx.fillText(String.fromCharCode(code), x, y+cap/2);
  }
  const spot = ctx.createRadialGradient(928,480,0,928,480,32);
  for (const [k, a] of [[0,1],[.16,.69],[.42,.32],[.72,.085],[1,0]])
    spot.addColorStop(k,'rgba(255,255,255,'+a+')');
  ctx.fillStyle = spot;
  ctx.fillRect(896,448,64,64);
  ctx.translate(992,480);
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.moveTo(0,-32);
  ctx.quadraticCurveTo(1.4,-1.8,24,0);
  ctx.quadraticCurveTo(1.4,1.8,0,32);
  ctx.quadraticCurveTo(-1.4,1.8,-24,0);
  ctx.quadraticCurveTo(-1.4,-1.8,0,-32);
  ctx.fill();
  return sheet;
}

class Frame {
  constructor() {
    this.data = new Float32Array(32768 * 8);
    this.n = 0;
  }
  add(x, y, size, code, ink, alpha, brightness = 1) {
    if (this.n === this.data.length) {
      const old = this.data;
      this.data = new Float32Array(old.length*2); this.data.set(old);
    }
    const a = this.data, i = this.n;
    a[i] = x; a[i+1] = y; a[i+2] = size; a[i+3] = code;
    a[i+4] = (ink>>16)*brightness / 255;
    a[i+5] = ((ink>>8)&255)*brightness / 255;
    a[i+6] = (ink&255)*brightness / 255;
    a[i+7] = alpha;
    this.n += 8;
  }
}

function renderer(canvas) {
  const sheet = makeAtlas();
  const gl = canvas.getContext('webgl', { alpha:true, premultipliedAlpha:true,
    antialias:false, depth:false, powerPreference:'low-power' });
  if (!gl) return softwareRenderer(canvas,sheet);
  const program = gl.createProgram();
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  compile(gl.VERTEX_SHADER, `
    attribute vec4 pos;
    attribute vec4 color;
    uniform vec3 viewport;
    varying vec2 tile;
    varying vec4 ink;
    void main() {
      gl_Position = vec4((pos.xy / viewport.xy * 2. - 1.) * vec2(1.,-1.), 0., 1.);
      gl_PointSize = max(1., pos.z * viewport.z);
      tile = vec2(mod(pos.w,16.), floor(pos.w/16.));
      ink = color;
    }`);
  compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec2 tile;
    varying vec4 ink;
    uniform sampler2D atlas;
    void main() {
      vec2 uv = (tile + gl_PointCoord) / vec2(16.,8.);
      float coverage = texture2D(atlas,uv).a;
      float a = pow(coverage, .77) * ink.a;
      gl_FragColor = vec4(min(vec3(1.), ink.rgb) * a, a);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for (const [name, offset] of [['pos',0], ['color',16]]) {
    const id = gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(id);
    gl.vertexAttribPointer(id,4,gl.FLOAT,false,32,offset);
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const viewport = gl.getUniformLocation(program,'viewport');
  return (frame, width, height, dpr) => {
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform3f(viewport,width,height,dpr);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER,frame.data.subarray(0,frame.n),gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS,0,frame.n/8);
  };
}

// Keep the same animation available on browsers with hardware acceleration off.
function softwareRenderer(canvas, sheet) {
  const ctx = canvas.getContext('2d');
  const cache = new Map();
  function texture(r,g,b) {
    const key = (r<<16) | (g<<8) | b;
    if (cache.has(key)) return cache.get(key);
    const tint = document.createElement('canvas');
    tint.width = 256; tint.height = 128;
    const brush = tint.getContext('2d');
    brush.drawImage(sheet,0,0,256,128);
    brush.globalCompositeOperation = 'source-in';
    brush.fillStyle = 'rgb('+r+','+g+','+b+')';
    brush.fillRect(0,0,256,128);
    if (cache.size > 320) cache.delete(cache.keys().next().value);
    cache.set(key,tint);
    return tint;
  }
  const channel = c => Math.round(clamp(c)*6)*42;
  return (frame, width, height, dpr) => {
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const a = frame.data;
    for (let i=0; i<frame.n; i+=8) {
      if (a[i+7]<.01) continue;
      const img = texture(channel(a[i+4]),channel(a[i+5]),channel(a[i+6]));
      const size = a[i+2], code = a[i+3];
      ctx.globalAlpha = min(1,a[i+7]*1.12);
      ctx.drawImage(img,(code%16)*16,floor(code/16)*16,16,16,a[i]-size/2,a[i+1]-size/2,size,size);
    }
  };
}

function drawArt(frame, art, layout, time, angle) {
  const { scale, cx, cy } = layout;
  const C = cos(angle), S = sin(angle);
  const scan = (time%5.8) * 495 - 900;
  for (let i = 0; i < art.length; i++) {
    const p = art[i];
    let x = p.x, y = p.y, alpha = p.a, size = p.size, brightness = 1;
    if (p.turn) {
      const z = p.z*C - p.x*S;
      x = p.x*C + p.z*S;
      const front = clamp(.55 + z / (sqrt(p.x*p.x+p.z*p.z)+1));
      if (p.box) {
        const facing = p.face == null ? 1 : cos(p.face+angle);
        alpha *= clamp(1+z/107) * clamp(facing*15);
        brightness = .48 + facing*.52;
      } else {
        alpha *= clamp(.045 + front*1.12);
        brightness = .47 + front*.56;
        size *= .82 + front*.18;
      }
      y += z*.121;
      x *= 1+z*.00019;
    }
    if (p.pulse) {
      const wave = .5+.5*sin(time*2.52+p.phase);
      alpha *= 1 - p.pulse*wave;
      if (p.code===GLINT) size *= 1-.36*wave;
    }
    let ink = p.ink;
    if (p.letter) {
      const shine = max(0,1-abs(x+y*.52-scan)/87);
      if (shine) ink = color(ink,0xfffbd7,.63*shine*shine);
    }
    frame.add(cx+x*scale,cy+y*scale,size*scale*(p.code<HALO ? 1.21 : 1),p.code,ink,alpha,brightness);
  }
}

function snowfield() {
  const rand = seeded(881);
  const stars = Array.from({length:1400}, ()=>({
    x:rand(), y:rand(), depth:rand(), phase:TAU*rand(), temp:rand(), drift:rand()
  }));
  return (frame,w,h,t) => {
    const count = min(stars.length, 92 + w*h/2450);
    for (let i = 0; i < count; i++) {
      const p = stars[i];
      const d = p.depth;
      const x = p.x*w + sin(t*.33+p.phase)*d*18 + sin(t*.1+p.phase)*8;
      const y = ((p.y*(h+30) + t*(3+d*d*16)) % (h+30))-15;
      const wave = .62+.38*sin(t*(.7+p.drift)+p.phase);
      const fade = 1-.5*clamp(1.42-Math.hypot((x/w-.5)*2.8,(y/h-.46)*3.5));
      const c = p.temp < .22 ? 0xffde97 : (p.temp < .72 ? 0xd1edff : 0xfffef4);
      const opacity = (.16+.67*d) * fade * (.56+wave*.44);
      if (i%23 === 0) {
        frame.add(x,y,20+27*d,HALO,c,.11*wave);
        frame.add(x,y,7+d*12,GLINT,c,opacity);
      } else {
        const ch = i%11 === 0 ? 42 : i%13 === 3 ? 43 : 46;
        frame.add(x,y,5+10*d,ch,c,opacity);
      }
    }
  };
}

// Each character gets a stable flight path and a small delay. Unlike the shapes,
// the paths span the whole viewport, including the sides of a wide display.
function flightPaths() {
  const rand = seeded(130);
  return Array.from({length:32768},()=>({
    a:rand()*TAU, radius:.15+.66*sqrt(rand()), curl:1.5+rand()*2.4,
    delay:rand()*.22, pick:rand(), gold:rand(), intensity:.26+.74*rand()
  }));
}
const smooth = t => t*t*(3-2*t);
function scatter(out, from, to, paths, u, w, h) {
  const A = from.data, B = to.data;
  const n = max(from.n,to.n)/8;
  for (let i = 0; i < n; i++) {
    const p = paths[i%paths.length];
    const a = i*8 < from.n ? i*8 : floor(p.pick*from.n/8)*8;
    const b = i*8 < to.n ? i*8 : floor(p.pick*to.n/8)*8;
    const t = clamp((u-p.delay)/.78);
    const k = smooth(t);
    const arc = sin(Math.PI*t);
    const weight = 1-pow(1-arc,1.8);
    const theta = p.a + p.curl*(k-.5);
    const x = mix(mix(A[a],B[b],k), w*(.5+cos(theta)*p.radius),weight);
    const y = mix(mix(A[a+1],B[b+1],k), h*(.47+sin(theta)*p.radius),weight);
    const glyph = k < .5 ? A[a+3] : B[b+3];
    const light = glyph >= HALO;
    const start = i*8 < from.n ? A[a+7] : 0;
    const end = i*8 < to.n ? B[b+7] : 0;
    let alpha = mix(start,end,k);
    if (light) alpha *= 1-weight;
    else alpha = mix(alpha,.56*p.intensity,weight);
    if (alpha < .008) continue;
    const size = light ? (k<.5?A[a+2]:B[b+2]) :
      mix(mix(A[a+3] >= HALO ? 0 : A[a+2], B[b+3] >= HALO ? 0 : B[b+2], k),
        min(13,w/48)*(.63+.55*p.intensity), weight);
    const gleam = p.gold < .36 ? weight*.86 : 0;
    const r = mix(mix(A[a+4],B[b+4],k),1,gleam);
    const g = mix(mix(A[a+5],B[b+5],k),.78,gleam);
    const blue = mix(mix(A[a+6],B[b+6],k),.40,gleam);
    out.add(x,y,size,glyph,(floor(clamp(r)*255)<<16)+(floor(clamp(g)*255)<<8)+floor(clamp(blue)*255),alpha);
  }
}
