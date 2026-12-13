import {expect,it} from "vitest";
import {advance,makeFlock,prepareNeighbours} from "./flight";
import {explainDecision,inspectionCamera,neighbourhood,openingBird,pickBird} from "./neighbourView";

it("previews real neighbours before playback and excludes a bird projected from far behind",()=>{
  const f=makeFlock(4,3);
  f.birds.forEach((b,i)=>Object.assign(b,{x:[0,4,10,0][i],y:0,z:i===3?30:0}));
  prepareNeighbours(f);
  expect(f.tick).toBe(0);
  const view=neighbourhood(f,0);
  expect(view.links.map(p=>p.other.id)).toEqual([1,2]);
  expect(view.links.map(p=>p.inside)).toEqual([true,false]);
  f.rules.spacing=145;
  expect(neighbourhood(f,0).links.every(p=>p.inside)).toBe(true);
  f.rules.neighbours=1;
  expect(neighbourhood(f,0).links.map(p=>p.other.id)).toEqual([1]);
  advance(f);
  expect(f.birds[0].degree).toBe(1);
  f.birds[1].x=120;
  for(let i=0;i<3;i++) advance(f);
  expect(neighbourhood(f,0).links.map(p=>p.other.id)).toEqual([2]);
});

it("selects the closest projected bird and ignores empty sky",()=>{
  const f=makeFlock(2,4);
  f.birds[1].screenX=17;
  expect(pickBird(f,14,1)).toBe(1);
  expect(pickBird(f,200,200)).toBe(-1);
});

it("frames the full neighbour search above the controls",()=>{
  for (const [width,bottom] of [[320,355],[390,510],[844,218],[1440,640]]) {
    const {cx,cy,scale}=inspectionCamera(width,bottom);
    expect(cx-16*scale).toBeGreaterThan(0);
    expect(cx+16*scale).toBeLessThan(width);
    expect(cy+16*scale).toBeLessThan(bottom);
    expect(cy-16*scale).toBeGreaterThan(0);
  }
});

it("starts with a connected bird instead of an isolated one",()=>{
  const f=makeFlock(3,3);
  f.birds.forEach((b,i)=>Object.assign(b,{x:[0,50,55][i],y:0,z:0,screenX:200,screenY:200}));
  prepareNeighbours(f);
  expect(openingBird(f,400,500)).not.toBe(0);
});

it("prefers a highlighted neighbour over a background bird under the pointer",()=>{
  const f=makeFlock(3,5);
  f.birds[0].near[0]=1;
  f.birds[0].available=1;
  f.birds[1].screenX=102;
  f.birds[2].screenX=100;
  expect(pickBird(f,100,0,32,0)).toBe(1);
  expect(pickBird(f,100,0)).toBe(2);
});

it("explains the selected bird's real spacing and alignment settings",()=>{
  const f=makeFlock(3,3);
  f.birds.forEach((b,i)=>Object.assign(b,{x:0,y:0,z:i*6}));
  prepareNeighbours(f);
  const explain=(mode:"spacing"|"alignment")=>explainDecision(mode,f.rules,neighbourhood(f,0).links);
  expect(explain("spacing")).toContain("1 neighbour is");
  f.rules.spacing=145;
  expect(explain("spacing")).toContain("2 neighbours are");
  f.rules.neighbours=1;
  expect(explain("spacing")).toContain("1 neighbour is");
  f.rules.spacing=60;
  expect(explain("spacing")).toContain("outside");
  f.rules.alignment=0;
  expect(explain("alignment")).toContain("Alignment is off");
  expect(explainDecision("spacing",f.rules,[])).toContain("No neighbours");
});
