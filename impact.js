// Impact effects live entirely in the board's local coordinates. No game RNG,
// input state, or frame-dependent increments enter the animation.
(() => {
  'use strict';
  const tau = Math.PI * 2;
  const unit = n => Math.min(1, Math.max(0, n));
  const ease = t => 1 - (1 - unit(t)) ** 3;
  const gravity = 1120;

  function drawRing(c, radius, weight, opacity, color) {
    c.strokeStyle = color; c.lineWidth = weight; c.globalAlpha = opacity;
    c.beginPath(); c.arc(0,0,radius,0,tau); c.stroke();
  }

  function drawBlade(c,t,angle,warm) {
    if (t >= .31) return;
    c.save();
    c.rotate(angle);
    const front = -108 + 230*ease(t/.17);
    const tail = -108 + 230*ease((t-.105)/.24);
    c.beginPath(); c.rect(tail,-42,front-tail,84); c.clip();
    c.globalAlpha = 1-unit((t-.10)/.21);
    c.globalCompositeOperation = 'lighter';
    const glow = warm ? '#ff8235' : '#70d8ff';
    c.shadowColor = glow; c.shadowBlur = 12;
    const grad = c.createLinearGradient(-100,0,112,0);
    grad.addColorStop(0,glow+'00'); grad.addColorStop(.28,glow);
    grad.addColorStop(.63,'#fffbd8'); grad.addColorStop(1,glow+'00');
    c.fillStyle = grad;
    // A pair of curved, tapered edges left behind by the passing blade.
    c.beginPath(); c.moveTo(-105,19);
    c.quadraticCurveTo(-12,-26,115,-13);
    c.quadraticCurveTo(-14,-6,-105,19); c.fill();
    c.shadowBlur = 0; c.fillStyle = '#fffbe9';
    c.beginPath(); c.moveTo(-89,12);
    c.quadraticCurveTo(0,-20,104,-12);
    c.quadraticCurveTo(-6,-13,-89,12); c.fill();
    c.strokeStyle = grad; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(-77,22); c.quadraticCurveTo(-23,2,57,-6); c.stroke();
    c.restore();
  }

  window.battleImpact = ({x,y,fromX=x,fromY=y,capture=false,side='r',scale=1,reduce=false,water=false}) => {
    const dx=x-fromX, dy=y-fromY, length=Math.hypot(dx,dy)||1;
    const nx=dx/length, ny=dy/length;
    const radius=26*Math.max(.55,Math.min(scale,1.35));
    const boost=(.88+.22*unit(length/220))*Math.sqrt(radius/26);
    const light=side==='r' ? '#ffbd68' : '#b9eaff';
    const chipColors=side==='r' ? ['#476785','#a6cce2','#1e334e'] : ['#a72614','#ff8158','#7d1e13'];
    const bank = y<336 ? 1 : -1; // Water lies between rows 4 and 5.
    const life=reduce ? .26 : capture ? .88 : .64;
    if (reduce) return { life, draw(c,t) {
      c.save(); c.translate(x,y);
      drawRing(c,radius+4,capture?3:1.4,.85*(1-unit(t/life)),capture?light:'#ffe6ab');
      c.restore();
    }};

    let seed=(x*239 + y*313 + fromX*67 + fromY*71) | 0;
    function random() {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    const angle=(dx*dy>0 || (dx*dy===0 && side==='b')) ? .69 : -.69;
    const cracks=[], fragments=[], clouds=[], sparks=[];
    if (capture) {
      for (let i=0;i<8;i++) {
        const a=angle+tau*(i+random()*.6)/8;
        const r=radius+1;
        let fx=r*Math.cos(a), fy=r*Math.sin(a);
        for (let j=0;j<4;j++) {
          const d=a+(random()-.5)*1.15;
          const size=(5+random()*10)*boost;
          const tx=fx+Math.cos(d)*size, ty=fy+Math.sin(d)*size;
          cracks.push([fx,fy,tx,ty,2.2-j*.52,j]);
          if (j===1) {
            const fork=d+(i%2?1:-1)*.86;
            cracks.push([tx,ty,tx+12*Math.cos(fork),ty+12*Math.sin(fork),.8,2]);
          }
          fx=tx; fy=ty;
        }
      }
      for(let i=0;i<18;i++) {
        const a=i*tau/18+random()*.24;
        sparks.push({a,dist:35+random()*69,life:.16+random()*.29});
      }
    }

    // Dust and chips start at the foot of the piece, with an extra kick in
    // the direction of the move. The shoreline throws droplets into the river.
    const total=capture?31:18;
    for(let i=0;i<total;i++) {
      const a=tau*(i+random()*.6)/total;
      const ux=Math.cos(a), uy=Math.sin(a);
      const wet=water && uy*bank>-.12;
      const shard=capture && !wet && i%3!==0;
      const speed=(41+random()*121)*boost*(capture?1.36:1);
      const vz=(58+random()*97)*(wet?1.39:capture?1.25:1);
      const reach=radius*(.86+random()*.18);
      fragments.push({
        wet, shard, ox:ux*reach, oy:uy*reach,
        vx:ux*speed+nx*33, vy:uy*speed+ny*33,
        vz, flight:2*vz/gravity, spin:(random()-.5)*21, a,
        r:(shard?3.1:1.2)+random()*(shard?3.6:1.9),
        color:wet?'#99e9ea':shard?chipColors[i%3]:i%2?'#895130':'#dba367'
      });
      if (i%2===0 && !wet) {
        clouds.push({ux,uy,reach,drift:13+random()*27,r:10+random()*13,life:life*(.62+.34*random())});
      }
    }
    return { life, draw(c,t) {
      if(t<0 || t>=life) return;
      c.save(); c.translate(x,y); c.lineCap='round';
      for(const [x0,y0,x1,y1,w,step] of cracks) {
        const k=ease(t/.078-step*.28);
        const tx=x0+(x1-x0)*k, ty=y0+(y1-y0)*k;
        c.globalAlpha=.9*(1-unit((t-.16)/.66));
        c.strokeStyle='#1a0d07'; c.lineWidth=w+1;
        c.beginPath(); c.moveTo(x0,y0); c.lineTo(tx,ty); c.stroke();
        c.strokeStyle='#ffcb7d'; c.lineWidth=w*.63;
        c.beginPath(); c.moveTo(x0,y0+1); c.lineTo(tx,ty+1); c.stroke();
      }
      for (const dust of clouds) {
        const k=t/dust.life; if(k>=1) continue;
        const d=dust.reach+dust.drift*ease(k);
        const cx=dust.ux*d+nx*12*k, cy=dust.uy*d+ny*12*k-16*k*k;
        const r=dust.r*(.36+1.1*ease(k));
        const g=c.createRadialGradient(cx,cy,0,cx,cy,r);
        g.addColorStop(0,'#f0bd81'); g.addColorStop(.44,'#c1884f9e'); g.addColorStop(1,'#98623700');
        c.globalAlpha=(capture ? .59 : .48)*(1-k)**1.5;
        c.fillStyle=g; c.fillRect(cx-r,cy-r,2*r,2*r);
      }
      const k=unit(t/(capture ? .49 : .36));
      const r=radius+(capture?65:32)*ease(k)*boost;
      drawRing(c,r+1,capture?5:3,.29*(1-k),capture?light:'#e4ac62');
      drawRing(c,r,1.8-k,.94*(1-k),capture?'#fff5db':'#ffe5a0');
      if(capture)drawRing(c,radius+46*ease(k),1,.64*(1-k),light);

      for (const f of fragments) {
        // A ballistic first flight and a short inelastic bounce. The same
        // trajectory projected onto the ground gives each fragment its shadow.
        const hit=t-f.flight, rebound=f.wet?0:.28;
        const age=hit>0 ? hit : t;
        const h=Math.max(0,age*(f.vz*(hit>0?rebound:1)-gravity*age*.5));
        const dt=Math.min(t,f.flight)+Math.min(Math.max(hit,0),rebound*f.flight)*.44;
        const travel=(1-Math.exp(-3.4*dt))/3.4;
        const px=f.ox+f.vx*travel, py=f.oy+f.vy*travel;
        const fade=1-unit((hit-rebound*f.flight)/(f.wet ? .12 : .18)); if(!fade)continue;
        const s=f.r;
        if(f.wet && hit>0) {
          c.globalAlpha=fade*.72; c.lineWidth=.9; c.strokeStyle='#a8f9ff';
          c.beginPath(); c.ellipse(px,py,2+hit*33,1+hit*17,0,0,tau); c.stroke(); continue;
        }
        c.fillStyle='#100702'; c.globalAlpha=fade*.48/(1+h*.09);
        c.beginPath(); c.ellipse(px+1,py+1,s,s*.48,0,0,tau); c.fill();
        c.save(); c.translate(px,py-h); c.rotate(f.a+f.spin*t);
        c.globalAlpha=fade; c.fillStyle=f.color;
        if (f.wet) {
          c.beginPath();c.ellipse(0,0,s*.57,s,0,0,tau);c.fill();
          c.fillStyle='#ebffff';c.beginPath();c.arc(-s*.13,-s*.36,s*.3,0,tau);c.fill();
        } else {
          c.beginPath(); c.moveTo(-s,-s*.34); c.lineTo(s*.46,-s*.69);
          c.lineTo(s,s*.14); c.lineTo(-s*.34,s*.67); c.closePath(); c.fill();
          c.fillStyle=f.shard?'#ffdb8a':'#f4c28c';
          c.beginPath(); c.moveTo(-s,-s*.34); c.lineTo(s*.46,-s*.69);
          c.lineTo(s*.32,-s*.29); c.closePath(); c.fill();
        }
        c.restore();
      }

      if (capture) {
        c.globalCompositeOperation='lighter';
        for(const sp of sparks){
          const k=t/sp.life; if(k>=1)continue;
          const d=radius+sp.dist*ease(k), end=d-20*(1-k);
          const ax=Math.cos(sp.a),ay=Math.sin(sp.a);
          c.globalAlpha=1-k; c.strokeStyle=light; c.lineWidth=1.8*(1-k)+.35;
          c.beginPath(); c.moveTo(ax*end,ay*end); c.lineTo(ax*d,ay*d); c.stroke();
        }
        drawBlade(c,t,angle,side==='r');
      }
      c.restore();
    }};
  };
})();
