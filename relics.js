// Battle debris is part of the ground texture. It never enters move generation.
(() => {
  'use strict';
  const tau = 2*Math.PI, gap = 64, edge = 48;
  const placement = (w,h) => ({
    ge:[w/2-94,h/2-108], mao:[w/2+86,h/2+151],
    scree:[[w/2+159,h/2-192],[w/2-157,h/2+192],[w/2-32,h/2-64],[w/2+157,h/2+127]]
  });

  // Leave a margin around the inlay, with chamfers at marked starting points.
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
      const x=edge+f*gap, y=edge+r*gap, d=4;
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
        const px=x+(rnd()-.5)*size*2, py=y+(rnd()-.5)*size, r=.23+rnd()**2*1.22;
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
      for(let i=0;i<6;i++) {
        const sx=x+width*rnd(), sy=y+height*rnd();
        for(let j=0;j<7;j++) {
          const a=tau*rnd(),r=.18+rnd()**2*.68;
          dot(sx+Math.cos(a)*rnd()*4,sy+Math.sin(a)*rnd()*2,
            r,r*.72,j%3?'#22574892':'#77a7858f',a);
        }
      }
      grit(x,y,width,height,Math.ceil(width*height*.13));
      c.restore();
    }
    // Flared wall of compressed earth around the insertion point. The
    // cast shadow runs off to the right, away from the upright haft.
    function anchor(kind) {
      const shadow=kind==='ge'?'M0 0L15 2L18 0L16 3L23 4L16 5L15 8L14 5Z':
        'M0 0L19 3L21 2L23 4L31 6L23 6L19 5L15 7L17 5Z';
      smear(8,2,13,4,'#1b11099e');
      paint(shadow,'#1c0f0a98');
      smear(0,0,14,6,'#170c05d2');
      dot(.4,.6,8.2,3.1,'#a1774d',-.07);
      dot(0,-.4,7.6,2.9,'#412614',-.07);
      dot(0,0,5.4,2.1,'#1f1008',-.07);
      stroke('M-10 1L-7 -1L-5 -1L-2 -3M7 -.7L11 -2','#392112',.83);
      grit(-11,-4.7,23,9,24);
    }
    function bury() {
      mound(-4,1,3.25);mound(4,1.3,2.7);
      dot(.1,1,2.55,.89,'#402616');
      stroke('M-3 1L-.6 .7L2 1.8L4 1.1','#946a44',.95);
      grit(-4,.8,9,2.4,18);
    }
    function haft(length) {
      const pole='M-1.8 0V-'+length+'H1.8V0Z';
      worn(pole,grade(-1.8,0,1.8,0,'#9c6230','#bc7840','#6d351c','#2c1a10'),-2,-length,4,length,25);
      stroke('M-1.1 -5L-.9 -15M.7 -7L.85 -17','#421d0fc9',.53);
      for(const y of [-9,-length+9]) {
        const bind='M-2 '+y+'l4 -.6';
        stroke(bind,'#302016',3.6);stroke(bind,'#9b6931',1.1);
        stroke('M-1.95 '+(y-1.4)+'l3.9 -.55','#dbad64',.65);
      }
      dot(0,-1,1.6,2.2,'#2e150a91');
    }
    function silk(x,y,direction) {
      c.save();
      c.translate(x,y);c.scale(direction,1);
      // A slim, frayed vermilion tuft tied beneath the socket.
      const cloth='M0 0Q3 4 9 5L14 10L9 8L13 12L8 10L9 12L4 9Q1 7 0 2Z';
      paint(cloth,grade(2,0,11,12,'#7c2511','#c04421','#9e2315','#52190e'),'#4f1a0e',.69);
      stroke('M1 2Q6 8 9 7L12 9M1 3L5 8L8 10','#e67e3f',.7);
      stroke('M2 5Q5 10 11 13M2 4Q5 5 10 5L14 9','#822310',.87);
      c.restore();
    }
    // The small Ge retains the ancient outline: a bent, tapering yuan,
    // a pierced tang and a short hu running down the side of the pole.
    function ge() {
      anchor('ge');
      group([0,0],-.24,()=>{
        haft(39);
        silk(-1,-27,-1);
        group([0,-35],0,()=>{
          bronze('M-8 -3L0 -3V3L-8 2Z',grade(-4,-3,-4,3,'#d6a55c','#696935','#31534b'),-8,-3,8,6);
          eye(-5,-.3,1.26);
          const hook='M0 -4Q9 -2 23 -5Q18 -.5 10 1Q6 2 5 7L4 12H1L1 3Z';
          bronze(hook,grade(5,-4,8,9,'#dfbd76','#6e753d','#345c4b','#986b30'),0,-5,23,17);
          paint('M3 -3Q11 -2 22 -4.6L11 -1Z','#dfbf73');
          stroke('M1 -3.7Q11 -2 22 -4.5Q18 -.2 11 1M10 1Q6 2 5 7L4 11','#ffe2a1',.9);
          stroke('M2 -1L6 -2L8 0L5 2L3 1V-1M3 3V11','#c69b50',.8);
          for(let i=0;i<3;i++) {
            const y=4+i*2.7;
            eye(3.4,y,.66);
            stroke('M-2 '+(y-.7)+'L3.6 '+y,'#2e2415',1.65);
            stroke('M-2 '+(y-1.1)+'L3.6 '+(y-.4),'#b48141',.62);
          }
          rivet(0,-1,1.3);
        });
      });
      bury();
    }
    function mao() {
      anchor('mao');
      group([0,0],.29,()=>{
        haft(30);
        silk(-1,-30,-1);
        group([0,-30],.23,()=>{c.scale(.58,.84);silk(.6,0,1);});
        const blade='M-1.6 -30Q-5.6 -34 -3.4 -39L0 -49Q4 -40 4.1 -36Q4 -32 1.6 -30Z';
        bronze(blade,grade(-4,0,4,0,'#e5c980','#9c9157','#457064','#23352b'),-4,-49,8,19);
        stroke('M-2 -31Q-5 -34 -3 -39L0 -48L-.3 -30M1 -30Q4 -33 4 -36','#ead294',.97);
        stroke('M-2.5 -31H2.5M-2.3 -29H2.3','#eab452',1.1);
        stroke('M-1.8 -28V-25M1.7 -28V-24','#6b452b',.76);
      });
      bury();
    }
    function eye(x,y,r) {
      dot(x+.2,y+.38,r+.35,r+.35,'#d3a355');
      dot(x,y,r,r,'#2d2417');dot(x-.13,y-.05,r*.47,r*.47,'#6b4924');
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
    c.save(); protectGrid(c,cols);
    c.lineJoin='round'; c.lineCap='round';
    group(layout.ge,0,ge);
    group(layout.mao,0,mao);
    for(const [i,p] of layout.scree.entries()) group(p,i%2?-.53:.49,()=>{
      smear(0,2,25,11,'#27190d9f');
      stroke('M-20 5Q-11 0 -5 3L3 -1L19 0M-8 10L4 6L14 8','#301c11a8',1.5);
      stroke('M-20 6Q-11 1 -5 4L3 0L19 1M-8 11L4 7L14 9','#dbb18a52',.85);
      mound(-6,2,5);mound(3,-1,3);grit(-19,-7,36,16,41);
      if(i<2) group([1,-3],.21,()=>arrow(32,true));
    });
    c.restore();
  };

  // A single shallow mesh embeds the foot of each weapon in a cluster of stones.
  window.decorateRelics = function decorateRelics(T,table,w,h) {
    const layout=placement(w,h);
    const positions=[], colors=[];
    function stone(x,y,r,z,color) {
      const sides=6;
      function point(i,d,v) {
        const angle=i/sides*tau+.29;
        const size=r*d*(.96+.2*Math.sin(3.2*i));
        return [x-w/2+size*Math.cos(angle),h/2-y+size*Math.sin(angle)*.77,v];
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
    for(const [x,y] of [layout.ge,layout.mao]) {
      stone(x-4,y+.8,2.55,1.6,0x85694d);
      stone(x+3.3,y+1.6,1.9,1.2,0xa08259);
      stone(x+.1,y+2,1.6,.89,0x6e513a);
    }
    for(const [sx,sy] of layout.scree) {
      stone(sx-5,sy+4,3.5,1.9,0x746350);
      stone(sx-7,sy+1,2,1.1,0x88694b);
      stone(sx+3,sy,2.2,1.3,0x927455);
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
