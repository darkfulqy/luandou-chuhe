const { test, expect } = require('@playwright/test');

test('战旗会随风起伏，减动模式静止，长兵器和旗帜避开落点', async ({page}) => {
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  await page.goto('/');
  const results=await page.evaluate(()=>{
    const canvas=document.querySelector('#standards');
    const draw=createStandards(canvas);
    const c=canvas.getContext('2d',{willReadFrequently:true});
    const ratio=canvas.width/608;
    const film=(x,y,w,h)=>c.getImageData(x,y,w,h).data;
    const hasInk=data=>data.some((value,i)=>i%4===3 && value>0);
    const result=[];
    for (const cols of [7,9,11]) {
      const w=96+(cols-1)*64, h=672, ct=Math.cos(.56), st=Math.sin(.56);
      const scale=Math.min(603/w,568/(h*ct)), lens={w,scale,ct,st};
      const ground=document.createElement('canvas');
      ground.width=w;ground.height=h;
      const g=ground.getContext('2d',{willReadFrequently:true});
      paintRelics(g,w,h,cols);
      const shot=(t,reduce)=>{
        draw(lens,t,reduce,false);
        return canvas.toDataURL();
      };
      const first=shot(0,false);
      const banner=hasInk(film(0,0,canvas.width,Math.round((336-336*ct*scale)*ratio)));
      const moving=first!==shot(.4,false);
      const still=shot(.5,true)===shot(.9,true);
      let covered=[];
      for(let r=0;r<10;r++) for(let col=0;col<cols;col++) {
        const px=48+col*64,py=48+64*r;
        const x=Math.round((304+(px-w/2)*scale)*ratio);
        const y=Math.round((336+(py-h/2)*ct*scale)*ratio);
        if(hasInk(film(x-3,y-3,7,7)) || hasInk(g.getImageData(px-3,py-3,7,7).data)) covered.push({r,col,x,y,flag:hasInk(film(x-3,y-3,7,7)),relic:hasInk(g.getImageData(px-3,py-3,7,7).data)});
      }
      result.push({banner,moving,still,covered});
    }
    return result;
  });
  for (const result of results) expect(result).toEqual({banner:true,moving:true,still:true,covered:[]});
  await expect(page.locator('#standards')).toHaveCSS('pointer-events','none');
});
