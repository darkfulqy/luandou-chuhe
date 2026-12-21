// Battle debris is part of the ground texture. It never enters move generation.
(() => {
  'use strict';
  const tau = 2*Math.PI, gap = 64, edge = 48;
  const placement = (w,h) => ({
    ge:[w/2-108,h/2-196], mao:[w/2+78,h/2+127],
    broken:[w/2+94,h/2-133], arrows:[w/2-96,h/2+64],
    scree:[[w/2+159,h/2-192],[w/2-157,h/2+192],[w/2-32,h/2-64],[w/2+157,h/2+127]]
  });

  // The gold inlay passes in front of each shaft. The 2px half-gap matches
  // the line and its shadow, with chamfers around marked starting points.
  function protectGrid(c,cols) {
    const middle=(cols-1)/2;
    const notch=(r,f)=>{
      const d=Math.abs(f-middle);
      if((r===2||r===7)&&d===3) return 22;
      if((r===3||r===6)&&(d===0||d===2||d===Math.min(middle,4))) return 22;
      return 9;
    };
    c.beginPath();
    for(let r=0;r<9;r++) for(let f=0;f<cols-1;f++) {
      if(r===4 || ((r<2 || r>=7) && (f===middle-1 || f===middle))) continue;
      const x=edge+f*gap, y=edge+r*gap, d=2;
      const a=notch(r,f), b=notch(r,f+1), u=notch(r+1,f+1), v=notch(r+1,f);
      c.moveTo(x+a,y+d); c.lineTo(x+gap-b,y+d); c.lineTo(x+gap-d,y+b);
      c.lineTo(x+gap-d,y+gap-u); c.lineTo(x+gap-u,y+gap-d); c.lineTo(x+v,y+gap-d);
      c.lineTo(x+d,y+gap-v); c.lineTo(x+d,y+a); c.closePath();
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
    // Bronze is weathered in patches. A few protected corners retain gilding.
    function bronze(d,fill,x,y,width,height) {
      const body=paint(d,fill,'#211d12',.95);
      c.save();c.clip(body);
      for(let i=0;i<17;i++) {
        const sx=x+width*rnd(), sy=y+height*rnd();
        for(let j=0;j<7;j++) {
          const a=tau*rnd(),r=.2+rnd()**2*1.4;
          dot(sx+Math.cos(a)*rnd()*4,sy+Math.sin(a)*rnd()*2,
            r,r*.72,j%3?'#22574892':'#77a7858f',a);
        }
      }
      grit(x,y,width,height,Math.ceil(width*height*.13));
      c.restore();
    }
    // Lacquered wood with an ironwood core exposed where the shaft split.
    function shaft(start,end,broken) {
      const length=end-start;
      smear(start+length*.49,2.8,length*.65,9,'#170c05ad');
      c.fillStyle='#1c0d06a8';c.fillRect(start,1,length,4.4);
      const edge=broken ? 'l8 1 -5 1.5 4 1 -8 3.5' : 'v7';
      const shape='M'+start+' -3.5'+edge+'L'+end+' 3.5V-3.5Z';
      const body=paint(shape,grade(0,-3.5,0,3.5,
        '#321509','#ae6a34','#7e381c','#502010','#261308'),'#1d0b05',1.1);
      c.save();c.clip(body);
      for(let i=0;i<35;i++) {
        c.fillStyle=i%2?'#241207bd':'#da985958';
        c.fillRect(start+rnd()*length,-3.5+7*rnd(),rnd()*24+2,.24+rnd()*.48);
      }
      grit(start,-3.5,length,7,100);c.restore();
      if(broken) {
        stroke('M'+start+' -3l10 1 -5 2 7 .2 -10 2.3','#d09b61',1);
      } else {
        const butt='M'+start+' -3.9h13v7.8h-13l-8 -4Z';
        bronze(butt,grade(0,-4,0,4,'#edae58','#786639','#173f3a','#1d201c'),start-8,-4,21,8);
        stroke('M'+(start+11)+' -3.5v7','#efc471',1.2);
      }
    }
    function wraps(x,count) {
      const d=count*2.38;
      c.fillStyle=grade(0,-4.2,0,4.2,'#9a7253','#553223','#231b14');
      c.fillRect(x,-4.2,d,8.4);
      for(let j=0;j<count;j++){
        const sx=x+j*2.38;
        stroke('M'+sx+' -4l1.8 8','#24120c',1.2);
        stroke('M'+(sx+.9)+' -3.7l.7 3','#c5935f',.7);
      }
      stroke('M'+x+' -4.1v8.2M'+(x+d)+' -4.1v8.2','#ca9050',1.4);
    }

    // The fringed silk is folded against the ground beneath its binding.
    function silk() {
      const sash='M2 1Q-9 18 -23 13Q-32 10 -44 14L-35 9L-41 7Q-32 3 -24 5L-31 2L-18 4Q-8 3 -2 -4Z';
      c.save();c.translate(1,1.6);paint(sash,'#210d07b3');c.restore();
      paint(sash,grade(-34,6,-2,14,'#7e210f','#bd3d1b','#68190f','#cb4825','#661809'),'#40190d');
      paint('M-2 1Q-9 19 -29 8Q-20 10 -16 7L-21 5Q-11 7 -2 1Z','#e6612d89');
      stroke('M-4 1Q-14 16 -27 9L-36 12M-2 3Q-16 20 -33 14L-40 17','#541609',1.3);
      stroke('M-3 1Q-14 11 -23 6M-9 5Q-21 18 -34 9M-32 13L-43 16','#ec793ea6',1);
      for(let i=0;i<12;i++){
        const dy=4+16*rnd();
        stroke('M-3 1Q-13 '+dy+' -'+(22+22*rnd())+' '+dy,
          ['#932619','#d4481c','#521409'][i%3],.6+rnd()*.65);
      }
      grit(-38,3,37,10,50);
    }
    function eye(x,y,r) {
      dot(x+.3,y+.55,r+.45,r+.45,'#d6aa58');
      dot(x,y,r,r,'#1f2117');dot(x-.2,y-.1,r*.52,r*.52,'#765129');
    }
    // Ge: projecting yuan, pierced nei behind the haft and the downward hu.
    // Keep the silhouette transverse; it is a hooking dagger-axe, not a sword.
    function ge(broken=false) {
      const length=broken?44:130;
      group([0,0],-Math.PI/2,()=>{
        shaft(-length,5,true);
        wraps(-length*.56,5);
        if(!broken) {wraps(-length+14,8);mound(-length+2,1,5);}
        if(!broken) group([-16,0],.68,silk);
        wraps(-25,5);
      });
      smear(8,4,34,14,'#190e03e6');smear(9,13,11,26,'#130f07ba');
      const tang='M-16 -6L1 -7V6L-15 5L-17 2Z';
      bronze(tang,grade(-5,-6,-4,6,'#d9a252','#80773d','#315749','#483215'),-17,-6,17,12);
      stroke('M-16 -5L-1 -6M-14 4H-2','#edc879',1.1);
      eye(-11,-.3,2.35);
      const tip=broken?'L24 -7L22 -2L26 1L20 5':'Q24 -7 42 -12Q35 -3 23 2';
      const blade='M-2 -8L9 -8'+tip+'Q15 7 12 14L11 23L9 26L3 27L3 7L-1 6Z';
      bronze(blade,grade(6,-11,13,22,'#e3ae59','#77662f','#285145','#546039','#aa7537','#474226'),-2,-11,44,38);
      if(!broken) {
        // Hardened bevel and bright chips, with a muted green patina below the spine.
        paint('M7 -7Q24 -7 41 -11L23 -5L12 -3Z',grade(8,-5,42,-11,'#b88843','#f7d480','#bc8d42'));
        paint('M12 4Q30 -5 41 -11Q27 2 15 7L11 18Z','#c59a52b8');
        stroke('M-1 -7L13 -7Q26 -7 41 -11M40 -10Q32 -1 22 2L18 4M16 5Q12 9 11 19',
          '#ffe091',1.12);
        stroke('M16 -2Q31 -5 38 -9','#a7c199',1.1);
      } else {
        stroke('M4 -7H22L20 -3L24 .7L19 4L14 7','#e0b465',1.3);
      }
      // Small paired animal masks and a squared spiral behind the cutting edge.
      stroke('M6 -4H12L15 -1L12 2H8V0H11M8 4L11 6L15 3L16 0H19V-2L17 -3M6 5V-3',
        '#efbd65',.94);
      stroke('M3 8V26L9 25L11 21M5 6V21','#d8ac5d',1);
      for(let i=0;i<3;i++)eye(8,10+i*5.5,1.25);
      // Leather strips pass through the bronze and around the haft.
      for(let i=0;i<3;i++){
        const y=10+i*5.5;
        stroke('M-4 '+(y-1)+'L7.8 '+y,'#25160c',2.7);
        stroke('M-4 '+(y-1.6)+'L7.8 '+(y-.4),'#a6713b',.95);
      }
      paint('M-4 -9H3L4 8H-4Z',grade(-4,-4,4,-4,'#896840','#c3a15e','#23483a','#554327'),'#3f3118');
      stroke('M-4 -8H3M-4 5H3M-4 2H3','#dfb25e',1);
      rivet(.1,-3,1.65);
      if(broken) {mound(-2,41,6);mound(17,5,5);}
      grit(-5,-9,31,22,32);
    }
    function spear() {
      // A socketed willow-leaf mao with a thick central spine and thin bevel.
      shaft(-108,0,false);wraps(-87,8);wraps(-50,4);
      group([-7,0],.02,silk);
      group([-6,0],.24,()=>{c.scale(.87,-.78);silk();});
      wraps(-18,5);
      smear(15,2.6,36,12,'#150d04ec');
      const leaf='M-5 -3L5 -4Q14 -11 24 -7L29 -5L28 -4L32 -4L47 0Q21 10 14 8Q7 7 5 4L-5 3Z';
      bronze(leaf,grade(15,-8,18,8,'#efc56f','#59816a','#a58c47','#34594a','#172f2a'),-6,-8,53,16);
      paint('M7 -3Q15 -11 25 -6L45 0Q29 -3 20 -3Q12 -6 7 -3Z',
        grade(8,-6,39,0,'#c39752','#ddbf72','#bb9854'));
      paint('M5 0L46 0L19 4L11 3Z','#274236');
      stroke('M7 -4Q14 -10 24 -6L27 -5M31 -4L46 0Q24 9 15 8M13 8L7 5','#f3d38c',1.15);
      stroke('M-2 -.4L44 0','#dcc17c',1.45);
      stroke('M5 1L35 .4M5 -2L16 -3M8 3L13 5','#91a182',.93);
      const socket='M-8 -4L4 -4L11 0L4 4L-8 4Z';
      bronze(socket,grade(0,-4,0,4,'#dec177','#7c783e','#63532c','#2c3527'),-8,-4,16,8,35);
      stroke('M-8 -4V4M-4 -4V4M2 -3L7 0L2 3','#ffe3a1',1.1);eye(0,0,1.2);
      mound(-93,1,6);mound(-46,2,3.5);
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
    group(layout.ge,-.125,ge);
    group(layout.mao,-.114,spear);
    group(layout.broken,.32,()=>{c.scale(.85,.85);ge(true);});
    // A shred of faded silk caught in the arrow shafts.
    group(layout.arrows,-.24,()=>{
      const rag='M-16 -5Q-9 -14 2 -8L18 -11L11 -6L19 -6L11 -2L16 0L7 1L2 6L-11 2Z';
      smear(-1,1,20,10,'#211108cc');
      worn(rag,grade(-8,-9,3,7,'#612218','#984027','#4b1c12'),-15,-10,30,14,52);
      stroke('M-14 -5Q-8 -11 2 -7L12 -9M6 1L-9 0','#bc8559',.85);
    });
    group(layout.arrows,.11,()=>{ c.scale(1.19,1.19);quiver(); });
    for(const [i,p] of layout.scree.entries()) group(p,i%2?-.53:.49,()=>{
      smear(0,2,25,11,'#27190d9f');
      stroke('M-20 5Q-11 0 -5 3L3 -1L19 0M-8 10L4 6L14 8','#301c11a8',1.5);
      stroke('M-20 6Q-11 1 -5 4L3 0L19 1M-8 11L4 7L14 9','#dbb18a52',.85);
      mound(-6,2,5);mound(3,-1,3);grit(-19,-7,36,16,41);
      if(i<2) group([1,-3],.21,()=>{c.scale(1.31,1.3);arrow(40,true);});
    });
    if(cols===11) {
      group([w/2-226,h/2+126],-.8,()=>arrow(45,false));
      group([w/2+215,h/2-116],.9,()=>arrow(43,false));
    }
    c.restore();
  };

  // A single shallow mesh adds parallax to the bronze studs and loose stones.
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
    const [x,y]=layout.ge;
    stone(x-.32,y-3,1.6,.97,0xba9349,true);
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
