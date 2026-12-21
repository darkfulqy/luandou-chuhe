const { test, expect } = require('@playwright/test');

test('小旗插在两岸，旗根固定、旗尾随风，减动模式静止，避开落点', async ({page}) => {
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  await page.goto('/');
  const results=await page.evaluate(()=>{
    const hasInk=data=>data.some((value,i)=>i%4===3 && value>0);
    const result=[];
    for (const cols of [7,9,11]) {
      const w=96+(cols-1)*64, h=672;
      const ground=document.createElement('canvas');
      ground.width=w;ground.height=h;
      const g=ground.getContext('2d',{willReadFrequently:true});
      const shot=t=>{
        g.clearRect(0,0,w,h);paintRelics(g,w,h,cols);
        g.save();g.translate(w/2,h/2);
        FieldStandards.bases(g);FieldStandards.flat(g,t,false,[],[]);
        g.restore();
        return ground.toDataURL();
      };
      const first=shot(0);
      const moving=first!==shot(.4), still=shot(0)===first;
      const table=new THREE.Group(), update=FieldStandards.create(THREE,table);
      const frame={hills:[],tokens:[],flip:false};
      update(0,frame);
      const positions=()=>table.children.map(flag=>Array.from(flag.children.at(-1).geometry.attributes.position.array));
      const before=positions();
      update(1,frame);
      const after=positions();
      const tied=after.every((v,i)=>v.slice(0,3).every((n,k)=>n===before[i][k]));
      const waving=after.every((v,i)=>v.some((n,k)=>n!==before[i][k]));
      const banks=table.children.map(flag=>Math.sign(flag.position.y)).sort();
      const compact=after.every(v=>v.every(n=>Math.abs(n)<42));
      let covered=0;
      for(let r=0;r<10;r++) for(let col=0;col<cols;col++) {
        if(hasInk(g.getImageData(45+col*64,45+r*64,7,7).data)) covered++;
      }
      result.push({banks,tied,waving,compact,moving,still,covered});
    }
    return result;
  });
  for (const result of results) expect(result).toEqual({
    banks:[-1,1],tied:true,waving:true,compact:true,moving:true,still:true,covered:0
  });
});
