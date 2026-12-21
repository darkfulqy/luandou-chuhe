// The field and its scenery share board coordinates. All variation here
// is visual and seeded separately from the cards and movement rules.
window.ChuheTerrain = (() => {
  'use strict';
  const TAU = Math.PI * 2, edge = 48, step = 64;
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  const clamp = n => Math.min(1, Math.max(0, n));
  const smooth = n => n * n * (3 - 2 * n);

  // Smooth lattice noise, summed at several scales. A directional difference
  // of the height field catches the upper-left light on the dry clods.
  function octave(height, w, h, size, weight, rnd) {
    const cols = Math.ceil(w / size) + 1;
    const grid = Float32Array.from({length:cols * (Math.ceil(h / size) + 1)}, () => rnd() - .5);
    for (let y = 0; y < h; y++) {
      const v = y / size, row = Math.floor(v) * cols, t = smooth(v % 1);
      for (let x = 0, i = y * w; x < w; x++, i++) {
        const u = x / size, j = row + Math.floor(u), s = smooth(u % 1);
        const a = grid[j] + (grid[j+1] - grid[j]) * s;
        const b = grid[j+cols] + (grid[j+cols+1] - grid[j+cols]) * s;
        height[i] += weight * (a + t * (b-a));
      }
    }
  }
  const soils = new Map();
  function soil(w,h) {
    const key = w + 'x' + h;
    if (soils.has(key)) return soils.get(key);
    const tile = document.createElement('canvas');
    tile.width = w; tile.height = h;
    const ctx = tile.getContext('2d'), image = ctx.createImageData(w,h);
    const rnd = random(7811), height = new Float32Array(w*h);
    for (const [size,weight] of [[88,.8],[41,.51],[18,.38],[8,.23],[4,.15],[2,.08]]) {
      octave(height,w,h,size,weight,rnd);
    }
    for (let y = 0; y < h; y++) {
      const bank = Math.abs(y - h/2) - 32;
      for (let x = 0; x < w; x++) {
        const i = y*w+x, n = height[i];
        const bevel = x && y ? (n-height[i-w-1])*102 : 0;
        const rough = (rnd()-.5)*17;
        const border = Math.min(x,y,w-x,h-y);
        const dark = clamp((68-border)/52);
        const lip = bank + n*17 + rough*.32;
        const wet = clamp((14-lip)/15);
        const moss = clamp((n+.03)*2.3) * Math.max(dark, clamp((50-bank)/38));
        const shade = n*47 + bevel + rough - dark*20 - wet*30;
        const ochre = 13 * clamp(1 - Math.abs(lip-13)/5);
        image.data[4*i]   = 115 + shade + ochre - moss*46;
        image.data[4*i+1] =  69 + shade*.83 + ochre*.76 + moss*8 + wet*8;
        image.data[4*i+2] =  41 + shade*.6 + ochre*.55 + moss*3 + wet*6;
        image.data[4*i+3] = 255;
      }
    }
    ctx.putImageData(image,0,0);
    soils.set(key,tile);
    return tile;
  }

  // Cloud-pruned mountain pines: a crooked leader, roots, bare spurs and
  // several staggered horizontal forks. Use one skeleton for geometry and shade.
  function pine(x,y,height,seed,w) {
    const rnd = random(seed), stems = [], sprays = [];
    const small=height<30, reach=small?6.8:10.2;
    const lean=(x<30?1:-1)*(rnd()<.5?-1:1);
    const tint=rnd(), width=small?1.1:1.6+rnd()*.58;
    // Constrain the entire crown to the verge, outside playable intersections.
    const limit=u=>x<30 ? Math.min(16.5,Math.max(6,u)) : Math.max(w-16.5,Math.min(w-6,u));
    function stem(path,radius,sides=4) { stems.push({path,radius,sides}); }
    function cloud([cx,cy,cz],r) {
      const light=.34+.82*cz/height;
      sprays.push({cx,cy,cz,r,light,tint});
    }
    const spine=[[x,y,0]];
    const bend=[-.25,-.8,-.45,.6,.35,1];
    for(let i=0;i<bend.length;i++) {
      const f=(i+1)/bend.length;
      spine.push([limit(x+lean*reach*(.42*bend[i]+(rnd()-.5)*.21)),
        y-height*.12*f+(rnd()-.5)*reach*.31,height*f]);
    }
    stem(spine,width,small?5:8);
    for(let i=0;i<4;i++){
      const a=i*TAU/4+rnd();
      stem([[x,y,width*1.7],[x+width*1.6*Math.cos(a),y+width*1.6*Math.sin(a),.85],
        [x+width*3.4*Math.cos(a),y+width*3.4*Math.sin(a),0]],width*.56);
    }
    // Do not stack matching tiers. Alternate lengths, tilt and depth so each
    // fork has its own skyline, from the sheltered lower bough to the crown.
    const first=small?1:2;
    for(let i=first;i<=6;i++) {
      const p=spine[i];
      const dir=(i%2 ? -1:1)*lean;
      const dx=dir*reach*(.76+.43*rnd()), dy=reach*(rnd()-.5)*1.37;
      const elbow=[limit(p[0]+dx*.53),p[1]+dy*.44,p[2]+reach*(rnd()-.44)*.32];
      const tip=[limit(p[0]+dx),p[1]+dy,p[2]+reach*(.18+rnd()*.27)];
      stem([p,elbow,tip],width*(.59-i*.039),5);
      const r=reach*(.32+rnd()*.32);
      cloud(tip,r);
      const fork=[limit(elbow[0]+dx*.11),elbow[1]-Math.sign(dy)*r*.76,elbow[2]+r*.69];
      stem([elbow,fork],width*.225);
      cloud(fork,r*.84);
      if (!small && (i===first || i===5)) {
        const spur=[limit(elbow[0]+dx*.27),elbow[1]+r*.59,elbow[2]-r*.31];
        stem([elbow,spur],width*.24);
        stem([spur,[limit(spur[0]+dx*.32),spur[1]+1,spur[2]+.3]],width*.13,3);
      }
    }
    cloud(spine[6],reach*.68);
    return {x,y,size:height,stems,sprays};
  }

  // A small shared atlas of hand-shaped needle fans. Each fan follows a woody
  // central shoot, side stems and bundles of fine, tapered pairs of needles.
  let foliageAtlas;
  function needleAtlas() {
    if (foliageAtlas) return foliageAtlas;
    const atlas=document.createElement('canvas');
    atlas.width=atlas.height=384;
    const c=atlas.getContext('2d'), rnd=random(40001);
    function line(x,y,angle,len,radius,ink) {
      const u=Math.cos(angle),v=Math.sin(angle);
      c.beginPath(); c.moveTo(x-v*radius,y+u*radius);
      c.lineTo(x+u*len,y+v*len);
      c.lineTo(x+v*radius,y-u*radius);
      c.fillStyle=ink; c.fill();
    }
    for(let tile=0;tile<4;tile++) {
      c.save();
      c.translate(96+(tile%2)*192,96+Math.floor(tile/2)*192);
      ellipse(c,0,0,33,26,0,'#45624b');
      for(let i=0;i<19;i++) {
        const angle=i*2.4+rnd()*.25;
        const len=(i<12?43:27)+rnd()*22;
        line(0,0,angle,len,4,'#59432d');
        for(let j=0;j<9;j++) {
          const u=.14+j*.09, a=angle+(j%2?-1:1)*(.6+rnd()*.5);
          const baseX=Math.cos(angle)*len*u, baseY=Math.sin(angle)*len*u;
          const branch=12+rnd()*12;
          line(baseX,baseY,a,branch,1.75,'#436041');
          for(let k=0;k<12;k++) {
            const f=k*.082, outer=k%2?-1:1;
            const shade=38+Math.round(67*rnd()+35*f+29*(i>=12));
            const ink='rgb('+Math.round(.93*shade)+','+(shade+18)+','+Math.round(.71*shade)+')';
            line(baseX+branch*f*Math.cos(a),baseY+branch*f*Math.sin(a),
              a+outer*(.17+rnd()*.87),6+10*rnd(),1.1+1.55*rnd(),ink);
          }
        }
      }
      for(let i=0;i<34;i++) {
        const a=rnd()*TAU;
        line(Math.sin(a)*6,Math.cos(a)*6,a,4+16*rnd(),1.9,i%4?'#638052':'#99a564');
      }
      c.restore();
    }
    foliageAtlas=atlas;
    return atlas;
  }


  // A single repeat of longitudinal scales runs from the root to the tip of
  // each limb. Leave a neutral patch in the atlas for rocks, grass and flags.
  let trunkAtlas;
  function barkAtlas() {
    if (trunkAtlas) return trunkAtlas;
    const tile=document.createElement('canvas');
    tile.width=128;tile.height=256;
    const c=tile.getContext('2d'),rnd=random(376);
    c.fillStyle='#c5b8ad';c.fillRect(0,0,128,256);
    for(let i=0;i<600;i++) {
      const x=rnd()*128, y=rnd()*290-34, length=6+rnd()*44;
      c.beginPath();c.moveTo(x,y);
      for(let j=1;j<=4;j++) c.lineTo(x+4*(rnd()-.5),y+j*length/4);
      c.strokeStyle=i%3?'#352c266b':'#fff8e3ce';c.lineWidth=.9+rnd()*2;c.stroke();
    }
    c.fillStyle='#fff';c.fillRect(0,0,22,22);
    trunkAtlas=tile;
    return tile;
  }

  // Positions are kept outside the first and last files, even on the narrow board.
  function scenery(w,h) {
    const trees = [], rocks = [], grass = [], flags = [];
    const rnd = random(31529);
    for (const right of [false,true]) {
      const sideX = x => right ? w-x : x;
      const grove = right
        ? [[15,96,46],[10,124,24],[13,181,37],[15,281,51],[10,305,24],
           [12,408,31],[14,474,50],[10,493,23],[13,571,31],[14,611,44]]
        : [[15,96,51],[10,122,28],[13,153,35],[14,217,43],[11,278,26],
           [14,406,46],[9,431,27],[13,513,34],[14,594,50],[12,612,23]];
      for (const [x,y,size] of grove) trees.push(pine(sideX(x),y,size,Math.floor(rnd()*1e6),w));
      flags.push({x:sideX(12),y:right?361:352,sign:right?-1:1});
      for (let i=0;i<32;i++) {
        const x = sideX(9+rnd()*21), y = 18+rnd()*(h-36);
        if (Math.abs(y-h/2)>25) rocks.push({x,y,size:2+rnd()*5});
      }
      for (let i=0;i<82;i++) grass.push({x:sideX(8+rnd()*25),y:18+rnd()*(h-36),size:3+rnd()*7});
    }
    for (const sign of [-1,1]) {
      for (let i=0;i<12;i++) {
        const x=23+rnd()*(w-46), y=sign>0?h-9-rnd()*7:10+rnd()*9;
        rocks.push({x,y,size:2+rnd()*4});
      }
      // Short reeds on the banks between intersections.
      for (let x = edge + step/2; x < w-edge; x+=step) {
        for (let j=0; j<3; j++) {
          grass.push({x:x+rnd()*12-6, y:h/2+sign*(37+rnd()*5), size:4+rnd()*4});
        }
      }
    }
    return {trees,rocks,grass,flags};
  }

  function ellipse(c,x,y,rx,ry,angle,fill) {
    c.fillStyle=fill;
    c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,TAU); c.fill();
  }
  function shadow(c,x,y,r) {
    c.save(); c.translate(x+r*.3,y+r*.18); c.scale(r,r*.76);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#130c05b8'); g.addColorStop(1,'#130c0500');
    ellipse(c,0,0,1,1,0,g);
    c.restore();
  }
  function scars(c,w,h,rnd) {
    // Weathered broken creases and small patches of rubble.
    for(let j=0;j<38;j++) {
      let x=25+rnd()*(w-50), y=25+rnd()*(h-50), a=rnd()*TAU;
      c.beginPath(); c.moveTo(x,y);
      for(let i=0;i<8;i++) {
        a+=(rnd()-.5)*1.5;
        const d=3+rnd()*8;
        x+=Math.cos(a)*d; y+=Math.sin(a)*d;
        c.lineTo(x,y);
        if(rnd()<.3) {
          c.lineTo(x+Math.cos(a+1.2)*7,y+Math.sin(a+1.2)*7);
          c.moveTo(x,y);
        }
      }
      c.lineWidth=.95; c.strokeStyle='#331d1361'; c.stroke();
      c.save(); c.translate(0,1); c.lineWidth=.6; c.strokeStyle='#ffd7a530'; c.stroke(); c.restore();
    }
    for(let j=0;j<120;j++) {
      const bx=12+rnd()*(w-24), by=10+rnd()*(h-20);
      for(let i=0;i<8;i++) {
        const x=bx+(rnd()-.5)*27,y=by+(rnd()-.5)*17;
        const sz=.45+rnd()**3*2, a=rnd()*Math.PI;
        ellipse(c,x+.5,y+.75,sz,sz*.68,a,'#150b0752');
        ellipse(c,x,y,sz,sz*.68,a,rnd()<.5?'#ceb4868f':'#55412cb5');
      }
    }
  }
  function brush(c,x,y,size,rnd) {
    c.beginPath();
    for(let i=0;i<7;i++) {
      const dx=(rnd()-.5)*size*2;
      c.moveTo(x,y); c.lineTo(x+dx,y-size*rnd()); c.lineTo(x+2,y);
    }
    c.fillStyle=rnd()<.45?'#a6a34895':'#84904899'; c.fill();
  }

  function markings(c,w,h,cols) {
    const mid=(cols-1)/2, end=w-edge;
    const gx=i=>edge+i*step, gy=i=>edge+i*step;
    // Two-pass gold inlay makes fine lines readable on both soil and moss.
    function inlay(width,color='#f1c775') {
      c.lineWidth=width+1.9; c.strokeStyle='#271309ce'; c.stroke();
      c.lineWidth=width; c.strokeStyle=color; c.stroke();
    }
    c.beginPath(); c.rect(edge-8,edge-8,w-2*edge+16,h-2*edge+16); inlay(2.45,'#edbc66');
    c.beginPath();
    for(let r=0;r<10;r++) { c.moveTo(edge,gy(r)); c.lineTo(end,gy(r)); }
    for(let col=0;col<cols;col++) {
      c.moveTo(gx(col),gy(0)); c.lineTo(gx(col),gy(4));
      c.moveTo(gx(col),gy(5)); c.lineTo(gx(col),gy(9));
    }
    for(const r of [0,7]) {
      c.moveTo(gx(mid-1),gy(r)); c.lineTo(gx(mid+1),gy(r+2));
      c.moveTo(gx(mid+1),gy(r)); c.lineTo(gx(mid-1),gy(r+2));
    }
    inlay(1.65);
    // Four brackets around the cannon and soldier deployment points.
    c.beginPath();
    function post(r,col) {
      const x=gx(col), y=gy(r);
      for(const dx of [-1,1]) for(const dy of [-1,1]) {
        if((dx<0 && !col)||(dx>0 && col===cols-1)) continue;
        c.moveTo(x+dx*5,y+dy*16); c.lineTo(x+dx*5,y+dy*5); c.lineTo(x+dx*16,y+dy*5);
      }
    }
    for(const r of [2,7]) for(const dx of [-3,3]) post(r,mid+dx);
    for(const r of [3,6]) for(let d=-4;d<=4;d+=2) post(r,Math.max(0,Math.min(cols-1,mid+d)));
    inlay(2.25,'#ffe6a0');
  }
  function frame(c,w,h) {
    const g=c.createLinearGradient(0,0,w,h);
    ['#f4d287','#916035','#eab861','#85542b','#d4964b'].forEach((col,i)=>g.addColorStop(i/4,col));
    c.lineWidth=7;c.strokeStyle='#25150d';c.strokeRect(3,3,w-6,h-6);
    c.lineWidth=2;c.strokeStyle=g;c.strokeRect(5,5,w-10,h-10);
    c.lineWidth=.9;c.strokeRect(2,2,w-4,h-4);
    // Cast corner protectors with inset bronze nails.
    for(const x of [0,w]) for(const y of [0,h]) {
      c.save(); c.translate(x,y);c.scale(x?-1:1,y?-1:1);
      c.beginPath(); c.moveTo(0,0);c.lineTo(38,0);c.lineTo(31,10);
      c.lineTo(21,10);c.lineTo(10,21);c.lineTo(10,31);c.lineTo(0,38);c.closePath();
      c.fillStyle='#58351c';c.fill();c.strokeStyle='#f0c377';c.lineWidth=1.5;c.stroke();
      c.translate(10,10);c.rotate(Math.PI/4);
      c.fillStyle='#eab964';c.fillRect(-5,-5,10,10);
      c.fillStyle='#7a4322';c.fillRect(-2.8,-2.8,5.6,5.6);
      c.restore();
    }
  }
  function paint(c,w,h,cols) {
    const rnd=random(23456);
    c.save();
    c.drawImage(soil(w,h),0,0,w,h);
    scars(c,w,h,rnd);
    const {trees,rocks,grass,flags}=scenery(w,h);
    for(const {x,y,size,sprays} of trees) {
      shadow(c,x,y,size*.44);
      // Broken silhouettes of the boughs cast towards the lower right.
      for(const {cx,cy,cz,r} of sprays) {
        ellipse(c,cx+.47*cz,cy+.35*cz,1.24*r,r*.89,.45,'#180f0b2e');
      }
      for(let k=0;k<12;k++) {
        const dx=(rnd()-.5)*size*.52,dy=(rnd()-.5)*size*.46;
        brush(c,x+dx,y+dy,4+rnd()*5,rnd);
      }
    }
    for(const {x,y,size} of rocks) {
      shadow(c,x,y,size*1.5);
      ellipse(c,x,y,size*.79,size*.6,rnd(),'#917e62');
      ellipse(c,x-1,y-.8,size*.42,size*.35,0,'#c4b184');
    }
    for(const {x,y,size} of grass) brush(c,x,y,size,rnd);
    for(const {x,y} of flags) shadow(c,x,y,13);
    const river=c.createLinearGradient(0,h/2-31,0,h/2+31);
    river.addColorStop(0,'#396866');river.addColorStop(.48,'#143c41');river.addColorStop(1,'#40716b');
    c.fillStyle=river;c.fillRect(edge,h/2-31,w-2*edge,62);
    markings(c,w,h,cols);
    frame(c,w,h);
    c.restore();
  }

  // Two static batches share the scene: opaque bark, rocks and grass, then needle sprays.
  // Local positions use screen X / Y, with Z rising above the board.
  function decorate(T,table,w,h) {
    const {trees,rocks,grass,flags}=scenery(w,h);
    const rnd=random(91281);
    const positions=[],colors=[],barkUV=[],palette=new Map();
    function tri(a,b,c,hex,light=1,tex) {
      barkUV.push(...(tex || [.08,.96,.08,.96,.08,.96]));
      if(!palette.has(hex)) palette.set(hex,new T.Color(hex));
      const rgb=palette.get(hex);
      for(const p of [a,b,c]) {
        positions.push(p[0]-w/2,h/2-p[1],p[2]);
        colors.push(rgb.r*light,rgb.g*light,rgb.b*light);
      }
    }
    function ring(x,y,z,r,n,phase=0,jitter=0) {
      return Array.from({length:n},(_,i)=>{
        const a=TAU*i/n+phase, d=r*(1+jitter*(rnd()-.5));
        return [x+Math.cos(a)*d,y+Math.sin(a)*d,z+r*jitter*(rnd()-.5)];
      });
    }
    function band(a,b,color) {
      for(let i=0;i<a.length;i++) {
        const j=(i+1)%a.length, shade=.84+rnd()*.25;
        tri(a[i],b[i],b[j],color,shade);
        tri(a[i],b[j],a[j],color,shade*.91);
      }
    }
    function cap(rim,top,color) {
      for(let i=0;i<rim.length;i++) tri(rim[i],top,rim[(i+1)%rim.length],color,.84+rnd()*.34);
    }
    function pole(x,y,height,radius) {
      band(ring(x,y,0,radius,5),ring(x,y,height,radius*.65,5),0x6c3a1b);
    }
    const needles=[],uv=[],tints=[], detail=random(14589);
    // Ring cross-sections follow the local tangent of the branch. Irregular
    // flutes run its full length, with lighter exposed bark and shaded fissures.
    function bark({path,radius,sides}) {
      const phase=detail()*TAU;
      const ridges=Array.from({length:sides},()=>.68+detail()*.47);
      let last;
      for(let i=0;i<path.length;i++) {
        const a=path[Math.max(i-1,0)],b=path[Math.min(i+1,path.length-1)];
        const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
        const d=Math.hypot(x,y,z)||1, k=Math.hypot(x,z)||1;
        const ux=z/k, uz=-x/k;
        const vx=y*uz/d,vy=k/d,vz=-y*ux/d;
        const f=i/(path.length-1),r=radius*(1.08-f*.94);
        const [cx,cy,cz]=path[i];
        const section=ridges.map((ridge,j)=>{
          const angle=phase+TAU*j/sides+.09*i;
          const len=r*(ridge+detail()*.13), u=Math.cos(angle)*len,v=Math.sin(angle)*len;
          return [cx+u*ux+v*vx,cy+v*vy,cz+u*uz+v*vz];
        });
        if(last) for(let j=0;j<sides;j++) {
          const next=(j+1)%sides;
          const tone=ridges[j]>.92 ? 0xb68763 : 0x805d43;
          const light=.74+detail()*.39;
          const u=j/sides, v=(i-1)*.9/(path.length-1), U=(j+1)/sides, V=f*.9;
          tri(last[j],section[j],section[next],tone,light,[u,v,u,V,U,V]);
          tri(last[j],section[next],last[next],tone,light*.85,[u,v,U,V,U,v]);
        }
        last=section;
      }
    }
    function spray({cx,cy,cz,r,light,tint},tier) {
      // Two bent sprays meet at an elevated centre. Older underside needles
      // have a cooler tint and receive less light from the sky.
      const axis=detail()*TAU, a=Math.cos(axis), b=Math.sin(axis);
      const rx=r*(tier?1.23:1.5), ry=r*(tier ? .92:1.14);
      const slope=(detail()-.5)*.7;
      const tile=Math.floor(detail()*4);
      const tone=tint<.3 ? [1.08,1.03,.79] : [.61,.94,.91];
      function vertex(u,v) {
        const middle=!u&&!v;
        const z=cz+(middle ? .34:-.03)*r+(tier ? .19:-.16)*r+slope*r*v;
        const px=cx+a*rx*u-b*ry*v, py=cy+b*rx*u+a*ry*v;
        needles.push(px-w/2,h/2-py,z);
        uv.push((tile%2+.5+u*.495)*.5,(Math.floor(tile/2)+.5+v*.495)*.5);
        const lum=light*(tier?1:.38)*(middle?1.32:.75);
        tints.push(tone[0]*lum,tone[1]*lum,tone[2]*lum);
      }
      const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
      for(let i=0;i<4;i++) {
        vertex(0,0); vertex(...corners[i]); vertex(...corners[(i+1)%4]);
      }
    }
    for (const {stems,sprays} of trees) {
      for(const stem of stems) bark(stem);
      for(const cluster of sprays) {spray(cluster,0); spray(cluster,1);}
    }
    for(const {x,y,size} of rocks) {
      const a=rnd()*TAU;
      const base=ring(x,y,-.2,size,6,a,.23), upper=ring(x,y,size*.65,size*.72,6,a,.48);
      band(base,upper,0x776a58);
      cap(upper,[x-.23*size,y,.99*size],0xa6977c);
    }
    for(const {x,y,size} of grass) {
      for(let i=0;i<5;i++) {
        const dx=(rnd()-.5)*6, dy=(rnd()-.5)*4;
        tri([x+dx-1,y+dy,.16],[x+dx+1,y+dy,.16],
          [x+dx*2+1,y+dy*2,size*(.4+rnd()*.8)],rnd()<.55?0x8d9a44:0xc5aa55);
      }
    }
    for(const {x,y,sign} of flags) {
      pole(x,y,55,1.65);
      cap(ring(x,y,54,2.5,5),[x,y,62],0xe0ac50);
      // Torn vertical silk pennants with a brass hem.
      const line=(i,z)=>[x+sign*i*4,y+Math.sin(i*1.48)*2.5,z-i*.62];
      for(let i=0;i<6;i++) {
        const hem=i<4?23:23+(i-3)*4;
        const next=i<3?23:23+(i-2)*4;
        tri(line(i,51),line(i+1,51),line(i+1,49),0xf9bb56);
        tri(line(i,51),line(i+1,49),line(i,49),0xf9bb56);
        tri(line(i,49),line(i+1,49),line(i+1,next),0xb32c16);
        tri(line(i,49),line(i+1,next),line(i,hem),0xc5381a);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(barkUV,2));
    geo.computeVertexNormals();
    const grain=new T.CanvasTexture(barkAtlas());
    grain.colorSpace=T.SRGBColorSpace;
    const material=new T.MeshStandardMaterial({map:grain,vertexColors:true,side:T.DoubleSide,roughness:.94});
    const mesh=new T.Mesh(geo,material);
    mesh.name='战场边景';
    table.add(mesh);
    const canopy=new T.BufferGeometry();
    canopy.setAttribute('position',new T.Float32BufferAttribute(needles,3));
    canopy.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    canopy.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    canopy.computeVertexNormals();
    const atlas=new T.CanvasTexture(needleAtlas());
    atlas.colorSpace=T.SRGBColorSpace;
    const foliage=new T.MeshStandardMaterial({
      vertexColors:true,side:T.DoubleSide,roughness:.92,map:atlas,alphaTest:.31,alphaToCoverage:true,
    });
    const crowns=new T.Mesh(canopy,foliage);
    crowns.name='松针与枝叶';
    table.add(crowns);
    return ()=>{
      table.remove(mesh,crowns);
      geo.dispose(); material.dispose(); grain.dispose();
      canopy.dispose(); foliage.dispose(); atlas.dispose();
    };
  }
  return { paint, decorate };
})();
