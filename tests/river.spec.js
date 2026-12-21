const { test, expect } = require('@playwright/test');

test('河道受冲击后起伏、衰减，减动模式保持静止', async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.goto('/');
  const result = await page.evaluate(() => {
    const table = new THREE.Group();
    const water = createRiver(THREE,table);
    const mesh = table.children[0];
    const displaced = () => mesh.geometry.attributes.position.array.some((x,i) => i%3===2 && Math.abs(x)>.001);
    water.update({width:512,time:0});
    water.impulse(0,32,1.6);
    water.update({width:512,time:.08});
    const wake = displaced();
    for (let i=1; i<=80; i++) water.update({width:384,time:.08+i*.04});
    const settled = !displaced();
    water.update({width:640,time:3.32,reduce:true});
    const phase = mesh.material.uniforms.phase.value;
    water.impulse(0,0,2);
    water.update({width:640,time:3.4,reduce:true});
    const quiet = !displaced() && phase === mesh.material.uniforms.phase.value;
    water.dispose();
    const cv = document.createElement('canvas');
    cv.width=512; cv.height=60;
    const c=cv.getContext('2d');
    c.translate(256,30);
    function paint(t, reduced) {
      c.clearRect(-256,-30,512,60);
      paintRiver2D(c,512,t,reduced);
      return cv.toDataURL();
    }
    return { wake, settled, quiet, released:table.children.length===0,
      animated:paint(0,false)!==paint(.3,false), still:paint(0,true)===paint(.5,true) };
  });
  expect(result).toEqual({wake:true,settled:true,quiet:true,released:true,animated:true,still:true});
});
