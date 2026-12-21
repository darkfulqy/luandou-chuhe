// The tabletop is the XY plane. A right-handed +Z axis points out of the ground.
// Board coordinates stay in logical pixels, so the same projection works for touch and mouse.
window.createBoard3D = function createBoard3D(canvas, T, width, height) {
  if (!T) return null;
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, preserveDrawingBuffer:true });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:true, preserveDrawingBuffer:true });
  renderer.setPixelRatio(Math.min(2, Math.max(1, window.devicePixelRatio || 1)));
  renderer.setSize(width, height, false);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,1,3000);
  camera.position.z = 1500;
  const pitch = new T.Group(), table = new T.Group();
  scene.add(pitch); pitch.add(table);
  scene.add(new T.HemisphereLight(0xffefd8,0x8e93b2,1.45));
  const sun = new T.DirectionalLight(0xffecd1,2.25);
  sun.position.set(-480,350,670); scene.add(sun);
  const rim = new T.DirectionalLight(0xffce85,1.3);
  rim.position.set(540,-220,150); scene.add(rim);
  const materials = new Map(), shapes = new Map();
  function paint(color,metal=false) {
    const key = color+':'+metal;
    if (!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({
      color, metalness:metal ? .56 : .08, roughness:metal ? .34 : .51,
    }));
    return materials.get(key);
  }
  function add(parent, shape, mat, x,y,z) {
    const obj = new T.Mesh(shape,mat); obj.position.set(x,y,z); parent.add(obj); return obj;
  }
  function shape(key, make) {
    if (!shapes.has(key)) shapes.set(key,make());
    return shapes.get(key);
  }
  function box(w,h,d,z,mat) {
    const m=add(table,shape('cube',()=>new T.BoxGeometry()),mat,0,0,z);
    m.scale.set(w,h,d); return m;
  }
  function texture(c) {
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return map;
  }
  const gold=paint(0xe6b662,true), base=paint(0x391b10), ebony=paint(0x20120e);
  const edges=[
    box(width-10,height-10,10,-24,ebony), box(width-7,height-7,2,-18,gold),
    box(width-4,height-4,13,-11,base), box(width,height,2,-4,gold),
    box(width,height,3,-1.6,paint(0x704026)),
  ];
  const plane = shape('plane',()=>new T.PlaneGeometry());
  const surface = add(table,plane,new T.MeshBasicMaterial(),0,0,0);
  const water = window.createRiver(T,table);
  const standards = window.FieldStandards.create(T,table);
  // Keep text, marks and selectable cells legible above even the highest crest.
  const banks = add(table,plane,new T.MeshBasicMaterial({transparent:true,depthWrite:false}),0,0,5.55);
  banks.renderOrder=-1;
  let ground, removeScenery, removeRelics;
  let nextTick=0, waterWidth=0, strip=0;
  // Keeping the frame buffer allows a scissored refresh of just the waves.
  // Skip all pieces away from the animated strip rather than submitting their meshes every tick.
  let cadence=1/25;
  function tick(time, reduced) {
    if (reduced || !ground || time<nextTick) return;
    const late=time-nextTick;
    cadence=late>.048 ? Math.min(.16,cadence+.025) : Math.max(.04,cadence-.003);
    nextTick=time+cadence;
    water.update({width:waterWidth,time});
    standards(time);
    for(const b of batches) b.mesh.count=b.near;
    renderer.setScissor(0,height/2-strip,width,strip*2);
    renderer.setScissorTest(true);
    renderer.render(scene,camera);
    renderer.setScissorTest(false);
    for(const b of batches) b.mesh.count=b.total;
  }

  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=96;
  const ctx=shadowCanvas.getContext('2d'), shade=ctx.createRadialGradient(48,48,16,48,48,48);
  shade.addColorStop(0,'#080301e8'); shade.addColorStop(.58,'#0b0503ae'); shade.addColorStop(1,'#09050300');
  ctx.fillStyle=shade;ctx.fillRect(0,0,96,96);
  const shadow=new T.MeshBasicMaterial({map:texture(shadowCanvas),transparent:true,depthWrite:false});
  // Bodies share the same geometry. One instanced draw per material layer,
  // plus one per distinct face, replaces eight individual draws per piece.
  const rocks=[], faces=new Map(), batches=[];
  const matrix=new T.Matrix4(), vector=new T.Vector3(), ink=new T.Color();
  const capacity=110; // 11 files x 10 ranks
  function batch(geo,material,colored=false) {
    const mesh=new T.InstancedMesh(geo,material,capacity);
    mesh.frustumCulled=false;
    mesh.count=0;
    table.add(mesh);
    const b={mesh,near:0,total:0};
    batches.push(b);
    b.write=(at,near,color)=>{
      const i=b.total++;
      mesh.setMatrixAt(i,at);
      if(colored) mesh.setColorAt(i,ink.setHex(color));
      if(near) b.near++;
    };
    return b;
  }
  function coin(r1,r2,z,h,closed=false) {
    return new T.CylinderGeometry(r1,r2,h,36,1,!closed).rotateX(Math.PI/2).translate(0,0,z);
  }
  const shadows=batch(plane,shadow);
  const foot=batch(coin(26,24,2.1,4),paint(0xffffff),true);
  const stripe=batch(coin(26.4,26,4.8,1.4),gold);
  const barrel=batch(coin(26,26.4,9,7),paint(0xffffff),true);
  const trim=batch(coin(26.4,26,13,1.5),gold);
  const lip=batch(coin(24,26.4,15,3,true),paint(0xffffff),true);
  const rimBatch=batch(new T.TorusGeometry(24.8,.86,5,40).translate(0,0,16.6),paint(0xffffff,true),true);
  const top=new T.CircleGeometry(25,40).translate(0,0,16.6);
  function arrange(tokens,faceFor,tilt,scale) {
    for(const b of batches) b.near=b.total=0;
    const limit=strip/scale, ct=Math.cos(tilt);
    // Put the pieces touching the animated band first. On idle ticks only that
    // prefix is drawn, including extra height for lifted and giant pieces.
    const near=[],far=[];
    for(const p of tokens) {
      const distance=Math.abs(height/2-p.y)*ct;
      (distance<=limit+50*p.scale+1.3*p.lift?near:far).push(p);
    }
    for(const list of [near,far]) for(const p of list) {
      const visible=list===near, x=p.x-width/2, y=height/2-p.y;
      const red=p.side==='r', color=p.gold?0xa45a0d:red?0x9f1b13:0x263446;
      const radius=77*p.scale+p.lift*.28;
      matrix.makeScale(radius,radius,1).setPosition(x+3+p.lift*.18,y-4-p.lift*.24,.45);
      shadows.write(matrix,visible);
      matrix.makeRotationZ(-p.rot).scale(vector.set(p.scale*Math.abs(p.sx),p.scale,p.scale)).setPosition(x,y,p.lift);
      foot.write(matrix,visible,red?0x59120d:0x141b23);
      stripe.write(matrix,visible);
      barrel.write(matrix,visible,color);
      trim.write(matrix,visible);
      lip.write(matrix,visible,color);
      rimBatch.write(matrix,visible,p.size===1?0xffdd54:p.size===-1?0x6af9e3:red?0xffce78:0xb5d3e5);
      if(!faces.has(p.key)) {
        const face=batch(top,new T.MeshBasicMaterial({map:texture(faceFor(p)),transparent:true}));
        face.mesh.renderOrder=1;
        faces.set(p.key,face);
      }
      faces.get(p.key).write(matrix,visible);
    }
    for(const {mesh,total} of batches) {
      mesh.visible=total>0;
      mesh.count=total;
      if(!total) continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  }
  function mountain() {
    const group=new T.Group();table.add(group);
    for(const [x,y,r,h,color] of [[0,4,21,42,0x557b80],[-14,-6,13,22,0x8cabaa],[12,-8,12,29,0x487074]]) {
      const cone=shape('rock',()=>new T.ConeGeometry(1,1,6));
      const peak=add(group,cone,paint(color),x,y,h/2);
      peak.rotation.x=Math.PI/2;peak.scale.set(r,h,r);
      const snow=add(group,cone,paint(0xddeae6),x,y,h*.865);
      snow.rotation.x=Math.PI/2;snow.scale.set(r*.29,h*.29,r*.29);
    }
    return group;
  }
  function render(frame) {
    const { w, tilt, yaw, scale, board, dirty, tokens, hills, faceFor } = frame;
    pitch.rotation.x=-tilt; pitch.scale.setScalar(scale); table.rotation.z=-yaw;
    waterWidth=w-96;
    strip=Math.ceil((78*Math.cos(tilt)+44*Math.sin(tilt)+5)*scale)+2;
    water.update({width:waterWidth,time:frame.time,reduce:frame.reduced});
    standards(frame.reduced ? 0 : frame.time,frame);
    nextTick=frame.time+cadence;
    banks.position.y=-banks.position.z*Math.tan(tilt);
    if (board !== ground) {
      removeScenery?.(); removeRelics?.();
      removeScenery=window.ChuheTerrain.decorate(T,table,w,height);
      removeRelics=window.decorateRelics?.(T,table,w,height);
      banks.material.map?.dispose();
      banks.material.map=texture(frame.labels);
      banks.material.needsUpdate=true;
      banks.scale.set(waterWidth+4,60,1);
      surface.material.map?.dispose();
      surface.material.map=texture(board); surface.material.needsUpdate=true;
      surface.scale.set(w,height,1); ground=board;
      edges.forEach((edge,i)=>{ edge.scale.x=w-[10,7,4,0,0][i]; });
    } else if (dirty) {
      surface.material.map.needsUpdate=true;
      banks.material.map.needsUpdate=true;
    }
    arrange(tokens,faceFor,tilt,scale);
    for(let i=0;i<Math.max(hills.length,rocks.length);i++) {
      const m=rocks[i] ||= mountain(); m.visible=!!hills[i];
      if(m.visible) m.position.set(hills[i].x-width/2,height/2-hills[i].y,1);
    }
    renderer.render(scene,camera);
  }
  function clearFaces() {
    for (const b of faces.values()) {
      table.remove(b.mesh); b.mesh.dispose();
      b.mesh.material.map.dispose(); b.mesh.material.dispose();
      batches.splice(batches.indexOf(b),1);
    }
    faces.clear();
  }
  return { render, clearFaces, tick, impulse:water.impulse };
};
