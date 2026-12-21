/* 绣边军旗与裂帛。每条纵向布带有自己的朝向和受光，旗根钉在枪杆上。
   只使用棋盘边沿和前后空白，旗帜不占棋位。 */
window.createStandards = function(canvas) {
  const W=608, H=672, ratio=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(W*ratio); canvas.height=Math.round(H*ratio);
  const ctx=canvas.getContext('2d'), tau=Math.PI*2;
  const metal=['#482713','#d5a04d','#fff2ac','#ac6b28','#392015'];
  const thread=['#efcc81','#ffce68'];
  function gradient(c,x,y,X,Y,colors) {
    const g=c.createLinearGradient(x,y,X,Y);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function line(c,x,y,X,Y,color,width) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.lineWidth=width;
    c.strokeStyle=color; c.stroke();
  }
  function path(c,d,fill,edge,size=1) {
    const p=new Path2D(d);
    if(fill) {c.fillStyle=fill;c.fill(p);}
    if(edge) {c.strokeStyle=edge;c.lineWidth=size;c.stroke(p);}
  }
  // Draw the fabric and the damaged fly edge once, in unrolled cloth coordinates.
  function cloth(red,reverse,small) {
    const b=document.createElement('canvas');
    const len=small?36:226, ht=small?59:38;
    b.width=len*4;b.height=ht*4;
    const c=b.getContext('2d'); c.scale(4,4);
    let seed=red?3887:1893;
    const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const gold=thread[red];
    c.fillStyle=gradient(c,0,0,0,ht,red?['#651a0d','#b62316','#c83a21','#8c190e','#58120b']:['#0c1824','#263f53','#396485','#233953','#091421']);
    c.fillRect(0,0,len,ht);
    for(let i=0;i<2000;i++) {
      c.fillStyle=rnd()<.5?'#230c063c':'#f4d3a827';
      c.fillRect(rnd()*len,rnd()*ht,rnd()*3+.2,.28);
    }
    for(let y=1;y<ht;y+=1.4) line(c,0,y,len,y,'#2b130f28',.26);
    for(const y of [2,ht-2]) {
      line(c,0,y,len,y,gold,1.25);
      line(c,0,y<4?4:ht-4,len,y<4?4:ht-4,'#ffe6a9ad',.5);
    }
    for(const x of [2,small?len-2:5]) line(c,x,0,x,ht,gold,1.2);
    if(!small) {
      // Paired cloud scrolls taper into flames and the narrow streamers.
      c.save(); c.translate(45,ht/2);
      for(const sign of [1,-1]) {
        c.save(); c.scale(1,sign);
        path(c,'M0 1Q12 -16 31 -11C44 -7 33 1 28 -4C26 -9 34 -9 33 -6Q23 -11 14 -3Q24 -6 36 -1Q54 3 72 -10Q61 1 50 1Q78 4 96 -10Q89 -3 85 -2L126 -6Q99 1 72 2L21 2Q13 -3 0 1Z', '#f2b45699');
        path(c,'M0 0 Q18 -15 31 -11 C49 -7 33 4 28 -4 M37 -11Q55 -2 64 -11 M72 -7L149 -13',null,gold,1.05);
        c.restore();
      }
      c.restore();
      for(let x=45;x<len;x+=10) {
        path(c,'M'+x+' 7 l4 -2 -1 2 -4 2Z',gold);
        path(c,'M'+x+' 31 l4 2 -1 -2 -4 -2Z',gold);
      }
    }
    const x=small?18:25,y=small?23:19;
    c.save();c.translate(x,y);
    if(reverse) c.scale(-1,1);
    c.strokeStyle=gold;c.lineWidth=.85;
    c.beginPath();c.arc(0,0,14,0,tau);c.stroke();
    c.fillStyle=red?'#811b12':'#152737'; c.fill();
    c.fillStyle='#ffe4a2';c.textAlign='center';c.textBaseline='middle';
    c.font='bold 22px "Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC",serif';
    c.fillText(red?'漢':'楚',0,.7);
    c.restore();
    c.globalCompositeOperation='destination-out'; c.fillStyle='#000';
    if(!small) {
      // Ragged swallowtails, slits, weathering and ragged holes along the weave.
      const points=[[218,0],[190,3],[202,4],[153,7],[187,9],[118,11],[160,12],[152,14],[208,16],[183,18],[226,21],[178,22],[134,25],[177,26],[93,28],[141,30],[196,32],[170,34],[214,38]];
      c.beginPath();c.moveTo(len,0);
      for(const [u,v] of points)c.lineTo(u-rnd()*15,v);
      c.lineTo(len,ht);c.closePath();c.fill();
    } else {
      path(c,'M0 53L6 50L9 55L14 40L15 53L19 49L22 59L26 44L27 50L31 49L36 39V60H0Z','#000');
    }
    for(let i=0;i<(small?16:75);i++) {
      const u=small?rnd()*len:42+rnd()*(len-42);
      const v=small?40+rnd()*16:rnd()*ht;
      c.beginPath();c.ellipse(u,v,.5+rnd()*(small?1.5:6),.2+rnd()*.9,-.14,0,tau);c.fill();
    }
    for(let i=0;i<10;i++){
      const u=small?rnd()*len:42+rnd()*(len-42), v=small?ht:(rnd()<.5?0:ht);
      path(c,'M'+u+' '+v+'l'+(-rnd()*13)+' '+((v?-1:1)*rnd()*6)+' L'+(u+3)+' '+v+'Z','#000');
    }
    return b;
  }
  const banners=[0,1].map(red=>[cloth(red,false,false),cloth(red,true,false),cloth(red,false,true),cloth(red,true,true)]);
  function pole(c,top,bottom) {
    c.fillStyle=gradient(c,-2.1,0,2.1,0,['#301a0c','#cb904a','#814720','#341c0c']);
    c.fillRect(-2,top,4,bottom-top);
    c.fillStyle=gradient(c,-3,0,3,0,metal);
    for(const y of [top,top+3,bottom-9,bottom-6]) c.fillRect(-3,y,6,2.3);
    path(c,'M-3.8 '+(top-4)+'L0 '+(top-15)+'L3.8 '+(top-4)+'L0 '+(top+1)+'Z',c.fillStyle,'#452408',.7);
  }
  // Mesh strips stay tied at the hoist. Depth folds compress the visible fabric
  // along the wind direction and change local lighting without sliding the insignia.
  function fly(c,red,reverse,small,t,wind,length,high) {
    const tex=banners[red][(small?2:0)+(reverse?1:0)];
    const n=small?28:112;
    const phase=t*(small?4:4.65)+(red?1.05:3.5)+(small?1.7:0);
    const nodes=[];
    let x=0;
    for(let i=0;i<=n;i++){
      const u=i/n;
      const a=(small?4.9:14)*u-phase+.42*Math.sin(7*u-1.6*t);
      const b=26*u-t*7+Math.sin(3*u+t);
      const bend=(.46*Math.cos(a)+.15*Math.cos(b))*Math.sqrt(u)*wind;
      // Keep the embroidered seal round even on the shorter near-side standard.
      const hoist=small?length:Math.min(length,high*226/38);
      const section=u<.2?hoist:(length-.2*hoist)/.8;
      if(i) x+=section/n*Math.cos(bend);
      const y=wind*(small?2.4:6.6)*u*(Math.sin(a)+.35*Math.sin(b)+.3*Math.sin(3*u-t*2));
      const h=high*(1-.085*u+.055*Math.sin(a+1.3)*u);
      nodes.push({x,y:y+(high-h)/2,h,light:Math.sin(a+.6)*.17+Math.cos(b)*.07-.06+Math.sin(a*.5)*.07});
    }
    for(let i=0;i<n;i++){
      const a=nodes[i], b=nodes[i+1];
      c.save();
      c.translate(a.x,a.y);
      c.transform(1,(b.y-a.y)/(b.x-a.x),0,1,0,0);
      const w=b.x-a.x+.27;
      c.drawImage(tex,i*tex.width/n,0,tex.width/n,tex.height,0,0,w,a.h);
      c.restore();
    }
    // A single lighting pass respects the tears and the transparent gaps.
    c.globalCompositeOperation='source-atop';
    const light=c.createLinearGradient(0,0,x,0);
    for(let i=0;i<=n;i+=2) {
      const q=nodes[i];
      light.addColorStop(q.x/x,q.light>0?'rgba(255,221,139,'+q.light+')':'rgba(16,5,8,'+Math.abs(q.light)*1.4+')');
    }
    c.fillStyle=light;c.fillRect(-1,-14,x+2,high+28);
    c.globalCompositeOperation='source-over';
  }
  const layer=document.createElement('canvas');
  layer.width=540;layer.height=210;
  const clothCtx=layer.getContext('2d');
  function standard(x,y,red,reverse,small,t,len,high,post) {
    const c=ctx;
    c.save();c.translate(x,y);if(reverse)c.scale(-1,1);
    pole(c,0,post);
    for (let i=0;i<2;i++) {
      const a=t*5+i*2+red*2;
      const Y=i*3;
      const tip=(small?len*.86:72)+Math.sin(a)*(small?1.8:4);
      c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(tip*.4,Y-6,tip*.55,Y+5*Math.sin(a),tip,Y+Math.sin(a+1.3)*4);
      c.quadraticCurveTo(tip*.45,Y+4*Math.sin(a)+3,0,3);
      c.fillStyle=i?'#dfac56':red?'#ce3015':'#788c94';c.fill();
    }
    const cloth=clothCtx;
    cloth.setTransform(2,0,0,2,0,32);cloth.clearRect(0,-16,270,105);
    const wind=1+.23*Math.sin(.9*t)+.16*Math.sin(2.17*t+.55);
    fly(cloth,red,reverse,small,t,wind,len,high);
    c.shadowColor='#0a0403ba';c.shadowBlur=4;c.shadowOffsetY=3;
    c.drawImage(layer,0,0,540,210,1,-12,270,105);
    c.shadowBlur=0;c.shadowOffsetY=0;
    for(const v of [6,high-1])line(c,-3,v,4,v,'#e5b565',1.4);
    c.restore();
  }
  let last='', next=0;
  return function paint({w,scale,ct,st},time,reduced,flip){
    const key=[w,scale,ct,flip,reduced].join('/');
    if (key===last && (reduced || time<next)) return;
    last=key;next=time+.038;
    const c=ctx, t=reduced?0:time;
    c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
    c.clearRect(0,0,W,H);
    const left=(W-w*scale)/2, far=H/2-H*scale*ct/2;
    const room=Math.min(far,far+scale*(20*ct-27*st));
    // Leave the playing intersections clear at every pitch and zoom level.
    if(room>29) {
      const ht=Math.min(38,room-19), size=ht/38;
      const x=Math.max(14,left+17), y=Math.min(far-ht-3,far*0.54-ht/2);
      standard(x,Math.max(15,y),flip?1:0,false,false,t,253*Math.sqrt(size),ht,far+12-Math.max(15,y));
      const near=H-far+24*scale*st;
      const ny=near+1;
      const nh=Math.min(38,H-ny-10);
      if(nh>15)standard(W-x,ny,flip?0:1,true,false,t,253*Math.sqrt(nh/38),nh,nh+9);
    }
    if(left+32*scale>=18) {
      const x=Math.max(5,left+5*scale), len=Math.min(32,left+41*scale-x-4);
      const h=Math.min(56,54*ct*scale+7);
      if(len>19) {
        c.save();
        c.beginPath();
        const margin=left+48*scale-9;
        c.rect(0,0,margin,H); c.rect(W-margin,0,margin,H);
        c.clip();
        standard(x,H/2-h*.55,flip?1:0,false,true,t,len,h,h+16);
        standard(W-x,H/2-h*.55,flip?0:1,true,true,t,len,h,h+16);
        c.restore();
      }
    }
  };
};
