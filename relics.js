// Battle debris is part of the ground texture. It never enters move generation.
(() => {
  'use strict';
  const tau = 2*Math.PI, gap = 64, edge = 48;
  const placement = (w,h) => ({
    shield:[w/2+96,h/2-66], arrows:[w/2-96,h/2+64],
    spear:[w/2-96,h/2-128], sword:[w/2+32,h/2+128],
    scree:[[w/2+157,h/2-192],[w/2-157,h/2+192],[w/2-32,h/2-64],[w/2+157,h/2+127]]
  });

  // Clip all artwork and cast shadows to cell interiors. The octagonal corners
  // leave room for the cannon/soldier posts, even where the files move inward.
  function protectGrid(c,cols) {
    c.beginPath();
    const middle=(cols-1)/2;
    for(let r=0;r<9;r++) for(let f=0;f<cols-1;f++) {
      if(r===4 || ((r<2 || r>=7) && (f===middle-1 || f===middle))) continue;
      const x=edge+f*gap, y=edge+r*gap;
      c.moveTo(x+24,y+4); c.lineTo(x+40,y+4); c.lineTo(x+60,y+24);
      c.lineTo(x+60,y+40); c.lineTo(x+40,y+60); c.lineTo(x+24,y+60);
      c.lineTo(x+4,y+40); c.lineTo(x+4,y+24); c.closePath();
    }
    c.clip();
  }

  window.paintRelics = function paintRelics(c,w,h,cols) {
    const layout=placement(w,h);
    let seed=81771;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    function paint(d,fill,outline,weight=.65) {
      const path=new Path2D(d);
      if(fill) { c.fillStyle=fill; c.fill(path); }
      if(outline) { c.lineWidth=weight; c.strokeStyle=outline; c.stroke(path); }
      return path;
    }
    const stroke=(d,col,thickness)=>paint(d,null,col,thickness);
    function grade(x,y,x1,y1,...colors) {
      const g=c.createLinearGradient(x,y,x1,y1);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    }
    function dot(x,y,rx,ry,ink,a=0) {
      c.fillStyle=ink; c.beginPath(); c.ellipse(x,y,rx,ry,a,0,tau); c.fill();
    }
    function smear(x,y,sx,sy,color) {
      c.save(); c.translate(x,y); c.scale(sx,sy);
      const g=c.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,color);g.addColorStop(1,'#26170e00');
      dot(0,0,1,1,g);c.restore();
    }
    function grit(x,y,w,h,n) {
      const colors=['#c3af8b78','#3920109c','#83522ecd','#874420af','#17120ea8'];
      for(let i=0;i<n;i++) {
        const r=.12+rnd()**3*1.45;
        dot(x+w*rnd(),y+h*rnd(),r,r*(.24+rnd()*.43),colors[i%colors.length],rnd()*tau);
      }
    }
    function worn(d,fill,x,y,w,h,n) {
      const path=paint(d,fill,'#251b15d9');
      c.save();c.clip(path);grit(x,y,w,h,n);c.restore();
    }
    function mound(x,y,size) {
      smear(x,y,size*1.7,size*.85,'#29160cd4');
      for(let i=0;i<20;i++) {
        const px=x+(rnd()-.5)*size*2, py=y+(rnd()-.5)*size, r=.35+rnd()**2*1.9;
        dot(px+.48,py+.76,r,r*.76,'#26160c8f');
        dot(px,py,r,r*.72,i%2?'#67412c':'#815237');
        dot(px-.28,py-.4,r*.7,r*.22,'#c29b6a95');
      }
    }
    function group([x,y],a,draw) {
      c.save();c.translate(x,y);c.rotate(a);draw();c.restore();
    }
    function rivet(x,y,r) {
      dot(x+.35,y+.62,r*1.24,r*1.24,'#1a110dca');
      dot(x,y,r,r,'#937045');dot(x-r*.23,y-r*.3,r*.7,r*.49,'#dfc388');
    }
    function halberd() {
      smear(-23,2,64,13,'#1e0d05bf');smear(1,3,18,28,'#1d1009c9');
      // Split ash shaft with old leather bindings and a torn silk tassel.
      paint('M-13 -3Q-21 -10 -20 -16L-15 -11L-15 -15Q-9 -10 -8 -5L-6 2Z',
        grade(-15,-16,-10,0,'#641e11','#bb3b1c','#551c11'),'#371807');
      stroke('M-16 -11Q-14 -6 -10 -2M-17 -11L-16 -15','#e882407a',.94);
      const shaft='M-78 -2L-71 -1L-74 .3L-68 1L-72 2.4L4 2.9L4 -3Z';
      worn(shaft,grade(0,-3,0,3,'#b7915e','#71452a','#301c12'),-78,-3,82,6,120);
      stroke('M-74 -1L-54 -.4M-68 1.3L-26 1M-62 -1L-42 -1.5','#332014ac',.74);
      paint('M-9 1Q-18 4 -23 4L-17 6L-24 7L-17 8L-22 11Q-13 10 -9 5L-14 16Q-7 11 -6 2Z',
        grade(-21,11,-8,1,'#692215','#c94620','#682012'),'#461a0f');
      stroke('M-9 3Q-19 8 -28 7M-11 5L-19 11M-14 4L-23 5','#df774278',.8);
      for(let i=0;i<8;i++) stroke('M'+(-21+i*1.85)+' -3l-2 6',i%3?'#402619':'#bc945e',1.2);
      // The transverse dagger-axe has a battered inner edge and a bronze socket.
      const axe='M-6 8L-6 -5L-15 -10L-14 -13L-7 -12Q-2 -15 -5 -22Q6 -18 7 -11L4 -11L7 -9L6 -5L3 0L-1 9Z';
      worn(axe,grade(-10,-19,4,0,'#8e9580','#525d54','#303839','#836c47'),-15,-22,24,31,128);
      stroke('M-4 -21Q5 -18 6 -12M6 -9L5 -5L2 0','#cccaad',1.2);
      stroke('M-3 -17Q2 -11 0 -6L-5 -5M-13 -11L-8 -11','#93a68a',.7);
      const head='M2 -3L10 -5L17 -3L16 -2L19 -2.8L30 0L11 5L3 3Z';
      worn(head,grade(8,-4,9,5,'#c8cec1','#777e79','#303837','#9f9f87'),1,-5,29,11,70);
      stroke('M4 -.2L27 0M11 4.7L28 0','#e0d9b6',.8);
      paint('M-9 -3.6L6 -4L9 -2L9 2L6 4L-9 3.5Z',grade(0,-4,0,4,'#d1b174','#756d4b','#33291c'),'#302419');
      for(let x=-8;x<=7;x+=6)stroke('M'+x+' -3v6','#ceb074',1);
      rivet(1,-8,1.35);rivet(-4,0,1.1);
      mound(-66,1,7);mound(-14,1,3.7);grit(-21,-14,45,29,45);
    }

    function sword() {
      c.translate(1,-2);
      smear(1,2,40,12,'#1b1008ed');smear(-6,3,9,17,'#1d1009bd');
      // The point is a separate shard, a short distance beyond the break.
      const blade='M-4 -5L7 -5L9 -3L10 -5L27 -4L21 -2L25 -.7L20 2L23 4L14 4L13 3L12 5L-4 5Z';
      worn(blade,grade(10,-5,9,5,'#d3d9cd','#707a7c','#8d9794','#344044','#697173'),-4,-5,32,11,75);
      stroke('M-3 -5L7 -5M11 -5L26 -4M-4 5L12 5M15 4L21 4','#ede1be',.92);
      stroke('M1 -.5L22 -.5M5 -2L13 -2M15 1L17 1','#273b3cac',.72);
      stroke('M-.5 .32L21 .32','#c9d3cf',.84);
      group([51,14],.28,()=>{
        smear(7,1,18,7,'#170f09ae');
        worn('M-7 -4L8 -3L22 0L8 4L-9 4L-11 2L-5 0L-9 -2Z',
          grade(0,-4,0,4,'#abb5b0','#656c6b','#373e40'),-10,-4,32,8,62);
        stroke('M-7 -3.6L6 -3L21 0L-3 0','#d8d5b5',.8);
        mound(14,-1,5);
      });
      paint('M-25 -2.8H-8V3H-25Z',grade(0,-3,0,3,'#a28359','#442b1b','#1e130d'),'#392416');
      for(let i=-24;i<-10;i+=3) {
        stroke('M'+i+' -2.5l2 5','#321b12',1.3);
        stroke('M'+(i+1)+' -2.5l2 5','#c99d68',.6);
      }
      const guard='M-10 -3L-7 -11L-3 -13L-4 -8L-1 -4L-1 4L-4 8L-3 13L-8 10L-10 3Z';
      worn(guard,grade(-10,-7,-2,9,'#b7965d','#665632','#4c5140','#957444'),-10,-14,11,29,42);
      stroke('M-10 -3L-7 -11L-3 -13M-10 3L-8 10L-4 12M-6 -8V8','#e0be7a',1);
      rivet(-6,0,2);rivet(-25,0,3.9);dot(-25,0,1.7,1.7,'#405850');
      mound(-19,2.2,4.3);grit(-15,-11,36,21,32);
    }

    function plantedSword() {
      // A Jian still in the soil. Its grip casts a much longer shadow than
      // the buried part; the torn cloth is caught on the bronze guard.
      smear(2,16,18,6,'#170d07de');
      group([12,9],-.43,()=>smear(0,0,19,3,'#21130bdb'));
      group([4,2],1.21,()=>smear(0,0,20,5,'#25140baa'));
      const steel='M-4 -1L-4 10L-3 11L-4 12L-3 18L4 17L5 1Z';
      worn(steel,grade(-4,0,5,0,'#adb6ac','#858e87','#c0c8bc','#4a5252','#303536'),-4,0,10,18,42);
      stroke('M-4 0V9M-3 12V16M-.3 2L0 16','#f4dcb6',.72);
      paint('M-3 -21L-3 -2L3 -2L2 -21Z',grade(-3,0,3,0,'#97795b','#462f26','#21160f'),'#2d1b12');
      for(let y=-19;y<-4;y+=3.4) {
        stroke('M-2 '+y+'l4 2.1M2 '+y+'l-4 2.1','#b58652',.75);
      }
      const ribbon='M-3 -16Q4 -20 10 -14L16 -12L14 -11L21 -9L18 -6L29 0L20 -2L26 3L15 0L17 2Q12 2 11 -5L6 -10L-2 -11Z';
      c.save(); c.translate(0,1.5);paint(ribbon,'#38180dba');c.restore();
      worn(ribbon,grade(6,-15,18,0,'#c23f20','#8c2112','#b53719','#5c2317'),-3,-19,32,21,58);
      stroke('M-2 -16Q6 -17 11 -13L16 -11M11 -9Q19 -5 23 -5','#f08a47ae',1.1);
      stroke('M5 -15L12 -11L11 -10L17 -5L17 -4L21 -2M1 -11L2 -15','#411e0f',1);
      const guard='M-13 2L-11 -4L-4 -6L4 -6L11 -4L14 2L9 0L5 -.5L1 3L-5 0Z';
      worn(guard,grade(-2,-6,1,3,'#cfac69','#725e38','#384b3f','#453421'),-13,-6,26,8,48);
      stroke('M-12 1L-11 -4L-3 -6L6 -6L9 -5M-9 -2L0 1L7 -3','#d6b77a',.96);
      rivet(-.2,-3,2.2);
      rivet(-.3,-21,4.4);dot(-.3,-21,2.5,2.2,'#2b3a33');
      stroke('M-2 -17H2M-2 -8H3','#c28a57',1.6);
      mound(0,17,7);mound(6,16,3);grit(-12,13,26,7,44);
    }

    function shield() {
      smear(2,3,29,27,'#140c06ec');
      // Split planks, corroded edging, missing lower quarter and riveted boss.
      const d='M-17 -13Q-8 -15 -2 -20Q6 -16 16 -16L17 -4L12 -2L16 -1L13 6L8 5L8 12L4 10L2 20L-5 16L-6 6L-9 13L-15 6Z';
      const rim=paint(d,grade(-13,-19,10,19,'#553326','#733e27','#331d15'),'#1e130f',2);
      c.save(); c.clip(rim);
      for(let x=-15;x<=16;x+=5) {
        c.fillStyle=rnd()>.5?'#30150567':'#af67442b';c.fillRect(x,-20,5,40);
        c.fillStyle='#1b120ec9';c.fillRect(x,-20,.8,40);
        c.fillStyle='#b5936b66';c.fillRect(x+.9,-20,.4,40);
      }
      for(let i=0;i<41;i++) {
        c.fillStyle=i%3?'#160d0862':'#cca67155';c.fillRect(-16+rnd()*32,-18+rnd()*36,.45,rnd()*11);
      }
      stroke('M-17 6L-17 -13Q-8 -15 -2 -20Q6 -16 16 -16L17 -4M-17 6L-10 13M2 20L-7 16',
        grade(-17,-17,12,14,'#aa905e','#616448','#645334'),5);
      stroke('M-15 7L-15 -12Q-8 -13 -2 -17Q6 -14 14 -14L15 -4','#c2a370',.8);
      stroke('M-15 -6L13 2M-11 8L13 -10','#282019',3.4);
      stroke('M-15 -7L13 1M-11 7L13 -11','#846b44',1.5);
      grit(-19,-21,38,42,160);c.restore();
      for(const [x,y] of [[-13,-9],[-3,-15],[11,-11],[-11,4],[9,2]])rivet(x,y,1.1);
      rivet(-1,-2,6); dot(-1,-2,4.5,4.5,'#4e5947');rivet(-1,-2,3.5);
      stroke('M-6 9L-3 1M8 8L7 -3L9 -5M12 -2L3 -7','#180f09ad',1.1);
      mound(9,11,7);mound(-8,12,4);grit(-15,-15,28,29,37);
    }
    function arrow(length,broken) {
      smear(-1,1,length*.76,4,'#1e120cdd');
      const start=-length/2, tip=length/2;
      c.fillStyle='#261910';c.fillRect(start,-.9,length,2.5);
      c.fillStyle='#c39864';c.fillRect(start,-.78,length,.8);
      for(const d of [-1,1]) {
        c.save();c.translate(start,0);c.scale(1,d);
        paint('M1 0L-1 3.7L3 3.5L4 2L4 3L9 2.2L12 0Z',d===1?'#6a6655':'#b29e79','#322618',.5);
        stroke('M2 0L1 3M5 0L4 2.5M8 0L7 2','#5a4736',.6);c.restore();
      }
      if(!broken) {
        c.save();c.translate(tip,0);
        paint('M-5 -3.2L6 0L-5 3.2L-2 0Z',grade(0,-3,0,3,'#a8b2a7','#626762','#372b22'),'#261710');
        stroke('M-2 0L5 0','#c7c3a7',.75);c.restore();
      }
      mound(tip*(broken ? .91 : .5),1,3.5);
    }
    function quiver() {
      group([-3,6],-.54,()=>arrow(37,false));
      group([1,-5],-.21,()=>arrow(39,true));
      group([1,0],-.87,()=>arrow(35,false));
      mound(4,0,5);
    }
    c.save(); protectGrid(c,cols);
    c.lineJoin='round'; c.lineCap='round';
    group(layout.spear,-.24,halberd);
    group(layout.sword,-.52,sword);
    group(layout.shield,.47,shield);
    group([w/2+94,h/2-192],-.44,plantedSword);
    group(layout.arrows,.11,()=>{ c.scale(1.19,1.19);quiver(); });
    for(const [i,p] of layout.scree.entries()) group(p,i%2?-.53:.49,()=>{
      smear(0,2,25,11,'#27190d9f');
      stroke('M-20 5Q-11 0 -5 3L3 -1L19 0M-8 10L4 6L14 8','#301c11a8',1.5);
      stroke('M-20 6Q-11 1 -5 4L3 0L19 1M-8 11L4 7L14 9','#dbb18a52',.85);
      mound(-6,2,5);mound(3,-1,3);grit(-19,-7,36,16,41);
      if(i<2) group([1,-3],.21,()=>{c.scale(1.22,1.3);arrow(37,true);});
    });
    if(cols===11) {
      group([w/2-226,h/2+126],-.8,()=>arrow(45,false));
      group([w/2+215,h/2-116],.9,()=>arrow(43,false));
    }
    c.restore();
  };

  // A single shallow mesh adds parallax to the central boss and loose stones.
  // The blades and splinters stay flush with the dirt, below the playing pieces.
  window.decorateRelics = function decorateRelics(T,table,w,h) {
    const layout=placement(w,h);
    const positions=[], colors=[];
    function stone(x,y,r,z,color,metal) {
      const sides=metal?12:6;
      function point(i,d,v) {
        const angle=i/sides*tau+.29;
        const size=r*d*(metal?1:.96+.2*Math.sin(3.2*i));
        return [x-w/2+size*Math.cos(angle),h/2-y+size*Math.sin(angle)*(metal?1:.77),v];
      }
      const ink=new T.Color(color);
      for(let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        const a=point(i,1,.04),b=point(j,1,.04);
        const d=point(i,.69,z*.75),e=point(j,.69,z*.75);
        positions.push(...a,...b,...d,...d,...b,...e,...d,...e,...point(0,0,z));
        for(let n=0;n<9;n++) colors.push(ink.r,ink.g,ink.b);
      }
    }
    const [x,y]=layout.shield;
    stone(x,y-2.2,4.6,2.65,0x82643d,true);
    for(const [sx,sy] of layout.scree) {
      stone(sx-5,sy+4,3.5,1.9,0x746350,false);
      stone(sx-7,sy+1,2,1.1,0x88694b,false);
      stone(sx+3,sy,2.2,1.3,0x927455,false);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.18});
    const mesh=new T.Mesh(geo,mat);mesh.name='战场遗物';table.add(mesh);
    return ()=>{table.remove(mesh);geo.dispose();mat.dispose();};
  };
})();
