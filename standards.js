// Two small field standards, one per bank. The socket sits between four intersections.
// Units match the 64-unit grid. Positive local y is towards the far bank.
window.FieldStandards = (() => {
  'use strict';
  const spots=[{x:96,y:64,lean:-1},{x:-96,y:-64,lean:1}];
  const silk=[];
  function fabric(red) {
    if(silk[+red]) return silk[+red];
    const tex=document.createElement('canvas');
    tex.width=256;tex.height=160;
    const g=tex.getContext('2d');
    const border=red?'#edbb6e':'#e2c284';
    const grad=g.createLinearGradient(0,0,0,160);
    const colors=red?['#811408','#bd3121','#a92111','#59100a']:['#192a34','#3e5861','#263947','#101a24'];
    colors.forEach((col,i)=>grad.addColorStop(i/3,col));
    g.fillStyle=grad;
    g.fillRect(0,0,256,160);
    for(let i=0;i<160;i+=4) {g.fillStyle='#fff8c418';g.fillRect(0,i,256,1);}
    g.strokeStyle=border;g.lineWidth=6;g.strokeRect(7,7,255,146);
    g.lineWidth=2;g.strokeRect(14,14,245,132);
    g.beginPath();g.arc(85,78,60,0,2*Math.PI);g.stroke();
    g.fillStyle='#ffde92';g.textAlign='center';g.textBaseline='middle';
    g.font='bold 103px "Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC",serif';
    g.fillText(red?'漢':'楚',85,82);
    g.globalCompositeOperation='destination-out';
    const tears=new Path2D('M218 0L209 7 239 11 223 20 252 19 221 31 235 36 180 48 212 52 189 62 242 66 198 83 209 88 164 91 193 97 256 105 221 110 186 122 225 121 184 143 194 147 143 154 141 160H256V0Z');
    g.fill(tears);
    for(let i=0;i<21;i++) {
      g.beginPath();g.ellipse(159+i*13%74,5+i*29%149,1+i%7,1+i%3,-.22,0,2*Math.PI);g.fill();
    }
    silk[+red]=tex;return tex;
  }

  function soil(c) {
    const shade=c.createRadialGradient(1,1,0,1,1,12);
    shade.addColorStop(0,'#120801ed'); shade.addColorStop(.6,'#1b0a0296'); shade.addColorStop(1,'#13060100');
    c.fillStyle=shade;c.fillRect(-12,-12,26,26);
    c.strokeStyle='#21100894';c.lineWidth=2.1;
    c.beginPath();c.moveTo(0,0);c.lineTo(12,8);c.stroke();
    c.fillStyle='#26140d52';c.fill(new Path2D('M7 5L21 1L28 6L12 9Z'));
    c.fillStyle='#21110c';c.beginPath();c.ellipse(0,0,5.8,2.3,-.04,0,Math.PI*2);c.fill();
    for(const [x,y,r] of [[-5,0,3],[4,2,2.7],[-1,3,2],[1,2,2.4],[-7,3,1.3],[8,-1,1.4],[5,5,1.2],[-4,5,1]]) {
      c.fillStyle='#4b2e19';c.beginPath();c.ellipse(x,y,r*1.3,r,.3,0,Math.PI*2);c.fill();
      c.fillStyle='#a98351';c.beginPath();c.ellipse(x-.45,y-.7,r*.94,r*.62,.3,0,Math.PI*2);c.fill();
    }
    for(let i=0;i<6;i++) {
      c.strokeStyle=i%2?'#a99b4f':'#66672e';c.lineWidth=.72;
      c.beginPath();c.moveTo(-6+i*.6,1);c.lineTo(-11+1.75*i,-3-i%4);c.stroke();
    }
  }
  function bases(c) {
    for(const {x,y} of spots) {
      c.save();c.translate(x-9,-y+12);soil(c);c.restore();
    }
  }
  // The pinned edge moves with the leaning mast. Wind travels to the two torn tails.
  function point(u,v,t,lean) {
    const phase=u*7.8-t*4.25+lean*1.65;
    const fold=Math.sin(phase+v*.7), gust=Math.sin(u*13.4-t*6.6+lean);
    const z=34-v*20+u*(2.2*fold+gust-1.3);
    const x=lean*.1*z+29*u+u*(.7*fold+.4*gust);
    const y=.25*z+u*(2.6*fold+.72*gust);
    return [x,y,z];
  }
  function create(T,table) {
    const maps=[false,true].map(red=>{
      const map=new T.CanvasTexture(fabric(red)); map.colorSpace=T.SRGBColorSpace;return map;
    });
    const wood=new T.MeshStandardMaterial({color:0x75462b,roughness:.8});
    const brass=new T.MeshStandardMaterial({color:0xcc9c52,metalness:.46,roughness:.45});
    const flags=spots.map(({x,y,lean})=>{
      const group=new T.Group(); group.position.set(x-9,y-12,0);table.add(group);
      const axis=group.position.clone().set(lean*.1,.25,1);
      const len=axis.length();axis.normalize();
      function mount(geo,mat,h) {
        const obj=new T.Mesh(geo,mat);
        obj.position.copy(axis).multiplyScalar(h*len);
        obj.quaternion.setFromUnitVectors(axis.clone().set(0,1,0),axis);
        group.add(obj);
      }
      mount(new T.CylinderGeometry(.81,1.27,37*len,9),wood,18.5);
      mount(new T.ConeGeometry(1.92,6,7),brass,39.5);
      for(const h of [2,13,35]) mount(new T.CylinderGeometry(1.45,1.45,1.5,8),brass,h);
      const geo=new T.PlaneGeometry(29,20,20,4);
      const mat=new T.MeshStandardMaterial({map:maps[0],side:T.DoubleSide,roughness:.98,alphaTest:.4});
      const flag=new T.Mesh(geo,mat);
      flag.frustumCulled=false;group.add(flag);
      return {group,geo,mat,lean,x,y};
    });
    let last;
    return function update(t,frame) {
      for(const {group,geo,mat,lean,x,y} of flags) {
        if(frame) {
          mat.map=maps[+((y<0) !== frame.flip)];
          const blocks=p=>Math.abs(p.x-304-x)<32 && Math.abs(336-p.y-y)<32;
          group.visible=!frame.hills.some(blocks) && !frame.tokens.some(p=>p.size===1 && blocks(p));
        }
        if (!group.visible || t===last) continue;
        const {position,uv}=geo.attributes;
        for(let i=0;i<position.count;i++) position.setXYZ(i,...point(uv.getX(i),1-uv.getY(i),t,lean));
        position.needsUpdate=true;geo.computeVertexNormals();
      }
      last=t;
    };
  }
  function flat(c,time,flip,tokens,hills) {
    for(const {x,y,lean} of spots) {
      const blocks=p=>Math.abs(p.x-304-x)<32 && Math.abs(336-p.y-y)<32;
      if(hills.some(blocks)||tokens.some(p=>p.size===1&&blocks(p))) continue;
      c.save();c.translate(x-9,-y+12);
      c.strokeStyle='#341d10';c.lineWidth=2.3;
      c.beginPath();c.moveTo(0,0);c.lineTo(lean*3.6,-31);c.stroke();
      c.strokeStyle='#d9ac66';c.lineWidth=1;c.stroke();
      c.fillStyle='#d9b372';c.beginPath();c.moveTo(lean*4,-37);c.lineTo(lean*3.5-2,-30);c.lineTo(lean*3.5+2,-30);c.fill();
      const tex=fabric((y<0) !== flip);
      for(let i=0;i<24;i++) {
        const [u,v,z]=point(i/24,0,time,lean);
        const [nx]=point((i+1)/24,0,time,lean);
        c.drawImage(tex,tex.width*i/24,0,tex.width/24,160,u,-v-z*.6,nx-u+.35,17);
      }
      c.restore();
    }
  }
  return {create,flat,bases};
})();
