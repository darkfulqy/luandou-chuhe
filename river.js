// The board uses 64 world units per square. The river flows along +X.
(() => {
  'use strict';
  const span = 640, half = 30;
  const tau = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // A small, seamless noise tile for the foam, current and fine capillary waves.
  // Generate once, without advancing the game's random streams.
  let detail, detailPixels;
  function noiseTile() {
    if (detail) return detail;
    const n = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const c = canvas.getContext('2d'), img = c.createImageData(n, n);
    const h = new Float32Array(n*n);
    let seed = 21827;
    const smooth = t => t*t*(3-2*t);
    for (let size = 4, amp = .53; size <= 64; size *= 2, amp *= .59) {
      const values = new Float32Array(size*size);
      for (let i = 0; i < values.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        values[i] = seed / 4294967296 - .5;
      }
      for (let y = 0; y < n; y++) {
        const v = y*size/n, sy = smooth(v % 1);
        const j = Math.floor(v)*size, k = (j+size) % values.length;
        for (let x = 0; x < n; x++) {
          const u = x*size/n, sx = smooth(u % 1), a = Math.floor(u), b = (a+1) % size;
          h[y*n+x] += amp*((1-sy)*((1-sx)*values[j+a]+sx*values[j+b])
                            + sy*((1-sx)*values[k+a]+sx*values[k+b]));
        }
      }
    }
    for (let i = 0; i < h.length; i++) {
      const x = i % n, row = i - x;
      img.data[4*i] = 128 + 290*h[i];
      img.data[4*i+1] = 128 + 800*(h[row+(x+1)%n] - h[row+(x+n-1)%n]);
      img.data[4*i+2] = 128 + 800*(h[(i+n)%h.length] - h[(i+h.length-n)%h.length]);
      img.data[4*i+3] = 255;
    }
    c.putImageData(img,0,0);
    detailPixels=img.data;
    return detail = canvas;
  }

  const vertexShader = `
    uniform float phase;
    varying vec2 river;
    varying vec3 wave;
    // A travelling wave and its two partial derivatives. Vary the apparent
    // wavelengths and propagation speeds to avoid a rigid scrolling texture.
    vec3 swell(vec2 p, vec2 k, float speed, float strength) {
      float angle = dot(p,k) - phase * speed;
      return strength * vec3(sin(angle), k*cos(angle));
    }
    void main() {
      river = position.xy;
      wave = swell(river, vec2(.084,.151), 3.7, .57)
           + swell(river, vec2(.125,-.117), 4.9, .43)
           + swell(river, vec2(.053,.248), 4.3, .28)
           + swell(river, vec2(.195,.071), 6.9, .18)
           + vec3(position.z, normal.xy);
      float shore = smoothstep(0.,6.,30.-abs(river.y));
      float z = mix(.18, clamp(1.55+wave.x, .18, 3.35), shore);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(river,z,1.);
    }
  `;
  const fragmentShader = `
    uniform sampler2D detail;
    uniform float phase;
    varying vec2 river;
    varying vec3 wave;
    vec3 turbulence(vec2 p) {
      // Derive LOD from continuous coordinates rather than the tile seam.
      return textureGrad(detail, fract(p), dFdx(p), dFdy(p)).rgb-.5;
    }
    void main() {
      float bank = abs(river.y)/30.;
      vec2 p = river;
      p.y += 2.4*sin(.063*p.x-phase*2.) + 1.8*sin(.105*p.x+.12*p.y-phase*3.1);
      vec3 eddy = turbulence(vec2(p.x-phase*27.,p.y)/vec2(178.,81.));
      p += vec2(19.,12.)*eddy.r;
      vec3 seam = turbulence(vec2(p.x-phase*39.,p.y)/vec2(102.,32.));
      vec3 fine = turbulence(vec2(p.x-phase*51.,p.y+seam.r*2.)/vec2(39.,15.));
      vec2 slope = wave.yz + .16*eddy.gb + .24*seam.gb + .15*fine.gb;
      float crest = wave.x + 1.3*eddy.r + 1.9*seam.r + .82*fine.r;
      float light = dot(slope, vec2(.55,-.83));
      float spec = smoothstep(.125,.30,light);
      float spray = turbulence(vec2(p.x-phase*43.,p.y)/vec2(18.,11.)).r;
      float foam = smoothstep(1.08,1.65,crest + light*1.45 + spray*.97);
      // Short, broken crests where the current strikes either bank.
      float lip = bank + .12*eddy.r + .10*seam.r + .08*fine.r;
      foam += smoothstep(.80,.99,lip) * smoothstep(-.16,.25,seam.r+fine.r+.28*crest);
      vec3 water = mix(vec3(.024,.140,.178),vec3(.09,.49,.49),
                       smoothstep(-1.45,1.6,crest+light*1.8));
      water += vec3(.10,.22,.20)*smoothstep(.018,.145,light);
      water += vec3(.23,.34,.32)*spec;
      water = mix(water,vec3(.88,.95,.88),min(1.,foam)*.86);
      // Air pockets swept downstream linger on the shoulders of each crest.
      float bubbles = smoothstep(.25,.39,spray+.19*fine.r);
      water += vec3(.50,.53,.45)*bubbles*smoothstep(.0,.65,crest+bank);
      water *= 1. - .32*smoothstep(.90,1.,bank);
      // Use sRGB palette values directly on the display framebuffer.
      gl_FragColor = vec4(water,1.);
    }
  `;

  window.createRiver = (T, table) => {
    const nx = 161, ny = 16, count = nx*ny, step = 1/48;
    const geometry = new T.PlaneGeometry(span, 2*half, nx-1, ny-1);
    const texture = new T.CanvasTexture(noiseTile());
    const uniforms = { phase: {value:0}, detail:{value:texture} };
    const material = new T.ShaderMaterial({vertexShader,fragmentShader,uniforms});
    const water = new T.Mesh(geometry, material);
    table.add(water);
    const {position,normal} = geometry.attributes;
    const height = new Float32Array(count), velocity = new Float32Array(count);
    // 4-unit cells, wave speed 78 units/s. Courant number 0.406 per
    // dimension stays below the two-dimensional stability limit.
    const c2dt = (78/4)**2 * step;
    let lastTime, remaining=0, wake=0, phase=0, reduced=false;
    function advance() {
      for (let j=0;j<ny;j++) for (let i=j*nx;i<(j+1)*nx;i++) {
        const x=i%nx;
        const lap = height[i-(x ? 1:0)] + height[i+(x<nx-1 ? 1:0)]
                  + height[i-(j ? nx:0)] + height[i+(j<ny-1 ? nx:0)] - 4*height[i];
        const damping = x<2 || x>=nx-2 ? .68 : j===0 || j===ny-1 ? .89 : .971;
        velocity[i] = (velocity[i] + c2dt*lap)*damping;
      }
      for (let i=0;i<count;i++) height[i] += velocity[i]*step;
    }
    function upload() {
      for (let i=0;i<count;i++) {
        position.setZ(i,height[i]);
        const dx = i%nx===0 || i%nx===nx-1 ? 0 : (height[i+1]-height[i-1])/8;
        // PlaneGeometry row zero lies at the top (+Y).
        const dy = i<nx || i>=count-nx ? 0 : (height[i-nx]-height[i+nx])/8;
        normal.setXY(i,dx,dy);
      }
      position.needsUpdate=normal.needsUpdate=true;
    }
    function update({width,time=0,flow=1,reduce=false}) {
      const dt=lastTime===undefined ? 0 : clamp(time-lastTime,0,.125);
      lastTime=time;
      reduced=reduce;
      water.scale.x=width/span;
      if(!reduced) phase+=dt*flow;
      uniforms.phase.value=phase;
      if(wake<=0) return;
      remaining+=dt;
      while(remaining>=step) { advance(); remaining-=step; }
      wake-=dt;
      if(wake<=0 || reduced) {
        height.fill(0); velocity.fill(0); wake=remaining=0;
      }
      upload();
    }
    function impulse(x,y,strength=1) {
      if(reduced || Math.abs(y)>140) return;
      const power=clamp(strength,0,2)*Math.exp(-Math.max(0,Math.abs(y)-32)/43);
      const cx=(x/water.scale.x+span/2)/4, cy=clamp((half-y)/4,1,ny-2);
      for(let j=Math.max(0,Math.floor(cy)-6);j<=Math.min(ny-1,Math.ceil(cy)+6);j++) {
        for(let i=Math.max(0,Math.floor(cx)-6);i<=Math.min(nx-1,Math.ceil(cx)+6);i++) {
          const d2=((i-cx)**2+(j-cy)**2)/5;
          // The raised centre and depressed rim displace equal water volume.
          velocity[j*nx+i]+=power * 105 * (1-d2)*Math.exp(-d2);
        }
      }
      wake=2.6;
    }
    function dispose() {
      table.remove(water);
      geometry.dispose(); material.dispose(); texture.dispose();
    }
    return {update,impulse,dispose};
  };
  // The flat view uses two independently moving, seamless layers. Each layer
  // is rasterised only once, including on devices without WebGL.
  let layers;
  function riverLayer(foamOnly) {
    const canvas=document.createElement('canvas');
    const w=canvas.width=640, h=canvas.height=120;
    const c=canvas.getContext('2d'), img=c.createImageData(w,h);
    noiseTile();
    const sample=(x,y)=>detailPixels[4*((x&127)+128*(y&127))]/255-.5;
    const offset=foamOnly?49:0;
    for(let j=0;j<h;j++) {
      const y=j/2, bank=Math.abs(y-30)/30;
      for(let i=0;i<w;i++) {
        const x=i*tau/w, idx=4*(i+j*w);
        const swirl=sample(i*.4+offset,j*.9);
        const u=j+swirl*20+4*Math.sin(4*x);
        const fine=sample(i+offset,u*2), fleck=sample(i*3,u*4+offset);
        const h1=Math.sin(x*4+.081*u), h2=Math.sin(x*7-.050*u);
        const crest=.57*h1+.53*h2+swirl+1.9*fine+fleck;
        const surf=clamp((crest-.97)*1.9,0,1);
        const edge=clamp((bank-.77+fine*.28)*4,0,1)*clamp(.5+swirl+fine,0,1);
        const foam=clamp(surf+edge,0,1);
        const tint=clamp(.42+.28*crest+.32*swirl,0,1);
        const streak=sample(i*1.8,u*6+offset);
        const sparkle=clamp((streak-.16)*5.5,0,1)*clamp(tint+.15,0,1);
        const shine=foamOnly ? .86 : foam*.77+sparkle*.56;
        img.data[idx]=6+tint*23+shine*163;
        img.data[idx+1]=35+tint*92+shine*110;
        img.data[idx+2]=44+tint*89+shine*96;
        img.data[idx+3]=foamOnly ? foam*115+sparkle*96 : 255;
      }
    }
    c.putImageData(img,0,0);
    return canvas;
  }
  window.paintRiver2D = (c,width,time,reduce) => {
    layers ||= [riverLayer(false),riverLayer(true)];
    c.save();
    c.beginPath(); c.rect(-width/2,-half,width,half*2); c.clip();
    for(let i=0;i<2;i++) {
      const speed=i===0?31:49;
      const phase=reduce?0:(time*speed)%320;
      for(let x=phase-640;x<width/2;x+=320) {
        if(x+320>-width/2) c.drawImage(layers[i],x,-half,320.6,half*2);
      }
    }
    c.restore();
  };
})();
