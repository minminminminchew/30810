import { outline } from './entry-shape.js';

// Sample the reference contour once and repeat its grid all the way down the page.
function drawLettering(canvas) {
  const ctx = canvas.getContext('2d');
  const still = document.createElement('canvas');
  const paper = still.getContext('2d');
  const atlas = document.createElement('canvas');
  const ink = atlas.getContext('2d');
  const symbols = '@#%$&mhszl+=-:.,*';
  const star = symbols.indexOf('*');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  let rows = [], step = 0, pitch = 0, tile = 0, dpr = 1, reach = 0;
  let mx = -10000, my = -10000, frame = 0, lastTime = 0;

  function noise(x, y) {
    const n = Math.sin(x*127.1+y*311.7)*43758.5453;
    return n-Math.floor(n);
  }
  function drawCell(context, c) {
    context.globalAlpha = c.opacity*(1-Math.min(1,c.fade*1.7));
    context.drawImage(atlas,c.symbol*tile,0,tile,atlas.height,
      c.x-step*.5+c.ox,c.y-pitch*.5+c.oy,step,pitch);
  }
  function paint(now) {
    frame = 0;
    const dt = Math.min(64, now-lastTime || 16);
    lastTime = now;
    let moving = false;
    // Only the characters within reach of a pointer (and its fading trail)
    // need animation. All other rows come from a single cached drawing.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(still,0,0,canvas.width/dpr,canvas.height/dpr);
    ctx.globalCompositeOperation = 'source-over';
    for (const c of active) {
      const dx = c.x-mx, dy = c.y-my;
      const distance = Math.hypot(dx,dy);
      const force = reduced.matches ? 0 : Math.max(0,1-distance/reach);
      const strength = force*force;
      const spread = reach*strength;
      const targetX = (dx/(distance+1)+c.windX)*spread;
      const targetY = (dy/(distance+1)+c.windY)*spread;
      const response = 1-Math.exp(-dt/(force ? 90 : 245));
      c.ox += (targetX-c.ox)*response;
      c.oy += (targetY-c.oy)*response;
      c.fade += (strength-c.fade)*response;
      if (Math.abs(targetX-c.ox)+Math.abs(targetY-c.oy)>.07 || Math.abs(strength-c.fade)>.004) {
        moving=true;
      } else if (!force) {
        c.ox=c.oy=c.fade=0;
        active.delete(c);
        continue;
      } else {
        c.ox=targetX; c.oy=targetY; c.fade=strength;
      }
      ctx.clearRect(c.x-step*.5,c.y-pitch*.5,step,pitch);
    }
    for (const c of active) drawCell(ctx,c);
    if (moving) frame=requestAnimationFrame(paint);
  }
  function point(x,y) {
    mx=x; my=y;
    if (!reduced.matches) {
      const first=Math.max(0,Math.floor((y-reach)/pitch));
      const end=Math.min(rows.length,Math.ceil((y+reach)/pitch));
      for (let i=first;i<end;i++) {
        for (const c of rows[i]) if (Math.abs(c.x-x)<reach) active.add(c);
      }
    }
    if (active.size && !frame) frame=requestAnimationFrame(paint);
  }
  function resize() {
    const width=canvas.clientWidth, height=canvas.clientHeight;
    if (!width || !height) return;
    dpr=Math.min(devicePixelRatio || 1,2,Math.sqrt(4800000/(width*height)));
    still.width=canvas.width=Math.round(width*dpr);
    still.height=canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    paper.setTransform(dpr,0,0,dpr,0,0);
    const scale=width/1730;
    step=Math.max(2,Math.round(Math.min(8.5,Math.max(1.9,width/250))*dpr))/dpr;
    pitch=Math.round(step*1.43*dpr)/dpr;
    reach=Math.min(125,Math.max(48,width*.073));
    tile=Math.ceil(step*dpr*2);
    atlas.width=tile*symbols.length;
    atlas.height=Math.ceil(pitch*dpr*2);
    ink.fillStyle='#090909';
    ink.font='bold '+Math.round(atlas.height*1.12)+'px monospace';
    ink.textAlign='center';
    ink.textBaseline='middle';
    for (let i=0;i<symbols.length;i++)
      ink.fillText(symbols[i],(i+.5)*tile,atlas.height*.52,tile*.99);

    const mask=document.createElement('canvas').getContext('2d');
    const lineHeight=Math.ceil(423*scale/pitch);
    const motif=Array.from({length:lineHeight},(_,i)=>{
      const cols=[];
      for (let col=0; col*step<width; col++) {
        if (mask.isPointInPath(outline,(col+.5)*step/scale,(i+.5)*pitch/scale,'evenodd')) cols.push(col);
      }
      return cols;
    });
    active.clear();
    rows=[];
    for (let row=0;row*pitch<height;row++) {
      const y=(row+.5)*pitch;
      const depth=Math.min(1,y/height);
      rows.push(motif[row%lineHeight].map(col=>{
        const n=noise(col,row);
        // Scatter stars across the entire gradient, including the darkest rows.
        const symbol = noise(col+29,row+73)<1/6 ? star
          : Math.min(star-1,Math.floor(Math.pow(depth,1.25)*(star-3)+n*2.9));
        const c={x:(col+.5)*step,y,symbol,opacity:Math.pow(1-depth,.76)*(.89+.11*n),
          windX:(noise(col+63,row)-.5)*1.45,windY:(noise(col,row+19)-.65)*1.4,ox:0,oy:0,fade:0};
        drawCell(paper,c);
        return c;
      }));
    }
    cancelAnimationFrame(frame);
    paint(performance.now());
    point(mx,my);
  }
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {point, dispose() {
    observer.disconnect();
    cancelAnimationFrame(frame);
    canvas.width=canvas.height=still.width=still.height=0;
    active.clear(); rows=[];
  }};
}

export function createEntry(onReveal) {
  const gate=document.querySelector('#entry');
  const apartment=document.querySelector('#apartment');
  const prompt=document.querySelector('#entry-prompt');
  const lettering=drawLettering(gate.querySelector('canvas'));
  const events=new AbortController();
  const options={signal:events.signal};
  let state='loading', lastPointer=null;
  let stallTimer;
  function updatePrompt() {
    if (!lastPointer) return;
    const pad=3, half=prompt.offsetWidth/2+pad, height=prompt.offsetHeight/2+pad;
    const x=Math.max(half,Math.min(innerWidth-half,lastPointer.x));
    const y=Math.max(height,Math.min(innerHeight-height,lastPointer.y));
    prompt.style.left=x+'px';
    prompt.style.top=y+'px';
  }
  function resetPointer() {
    lastPointer=null;
    prompt.style.left=prompt.style.top='';
    lettering.point(-10000,-10000);
  }
  gate.addEventListener('pointermove',e=>{
    if (e.pointerType==='touch') return;
    lastPointer={x:e.clientX,y:e.clientY};
    updatePrompt();
    lettering.point(e.clientX,e.clientY);
  },options);
  gate.addEventListener('pointerleave',resetPointer,options);
  window.addEventListener('blur',resetPointer,options);
  window.addEventListener('resize',updatePrompt,options);
  function enter() {
    if (state==='error' || state==='stalled') { location.reload(); return; }
    if (state!=='ready') return;
    state='entering';
    gate.setAttribute('aria-disabled','true');
    gate.classList.add('entering');
    Promise.allSettled(gate.getAnimations({subtree:true}).map(a=>a.finished)).then(()=>{
      events.abort();
      lettering.dispose();
      gate.remove();
      apartment.inert=false;
      onReveal();
    });
  }
  gate.addEventListener('click',enter,options);
  window.addEventListener('keydown',e=>{
    if ((e.key==='Enter' || e.key===' ') && !e.repeat && !e.metaKey && !e.altKey && !e.ctrlKey) {
      e.preventDefault(); enter();
    }
  },options);
  function setState(next,text,label) {
    if (state==='entering' || !gate.isConnected) return;
    clearTimeout(stallTimer);
    state=next;
    prompt.textContent=text;
    gate.setAttribute('aria-label',label);
    gate.setAttribute('aria-disabled',String(next==='loading'));
    updatePrompt();
  }
  function loading(text) {
    if (state!=='loading' && state!=='stalled') return;
    if (state==='loading' && prompt.textContent===text && stallTimer) return;
    setState('loading',text,'Loading apartment 30810');
    stallTimer=setTimeout(()=>setState('stalled','Still loading · Retry','Still loading. Retry apartment 30810'),30000);
  }
  loading('Loading...');
  return {
    loading,
    ready() { setState('ready','Enter','Enter apartment 30810'); },
    failed(reason) { setState('error',reason || 'Loading failed · Retry','Loading failed. Retry apartment 30810'); }
  };
}
