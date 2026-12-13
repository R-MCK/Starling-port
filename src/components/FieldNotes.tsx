import type { Moment } from "./trace";
import { flightProfile } from "./flightProfile";

// Render with the same projection and wing motion as the live middle ranks.
function drawStudy(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return;
  ctx.save();
  ctx.clearRect(0, 0, 800, 160);
  ctx.scale(2,2);
  [0, .21, .49, .76].forEach((phase, i) =>
    flightProfile(ctx, 50+100*i, 40, 46, 27, 6, -81, phase, .48, 0, 600, 1)
  );
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#f4c197";
  ctx.fillRect(0,0,400,80);
  ctx.restore();
}

export function FieldNotes({moment, fly, inFlight, experiment}: {experiment:()=>void; moment: Moment; fly:()=>void; inFlight:boolean}) {
  const {events, bird, neighbours, total} = moment;
  const last = events[events.length-1];
  const xs = events.map(p=>p.x), ys = events.map(p=>p.y);
  const x0=Math.min(...xs), y0=Math.min(...ys);
  const dx=Math.max(...xs)-x0, dy=Math.max(...ys)-y0;
  const scale=Math.min(340/Math.max(dx,1),74/Math.max(dy,1));
  const points=events.map(p=>({x:180+(p.x-x0-dx/2)*scale,y:50+(p.y-y0-dy/2)*scale}));
  return <>
    <div className="notes-head">
      <span>Behind the magic</span>
      <form method="dialog"><button aria-label="Close field notes">×</button></form>
    </div>
    <h2 id="field-title">{last ? "How the turn travelled" : "How I built the flock"}</h2>
    <button className="experiment" onClick={experiment}>Play with the rules <span aria-hidden="true">↗</span></button>
    {last ? <>
      <p>In your last trace, the signal passed through {events.length} birds in {last.ms} milliseconds of simulated flight. It reached starling #{bird+1} last.</p>
      <figure>
        <svg viewBox="0 0 360 100" role="img" aria-label="Positions of the birds as each received the signal, in sequence">
          <polyline fill="none" stroke="currentColor" strokeOpacity=".55" points={points.map(p=>p.x+","+p.y).join(" ")} />
          {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={i===0 ? 5 : 2.6} opacity={.5+.5*i/points.length}/>)}
          <circle cx={points[points.length-1]?.x} cy={points[points.length-1]?.y} r="7" stroke="currentColor" fill="none"/>
        </svg>
        <figcaption>Signal path · first contact to last response</figcaption>
      </figure>
    </> : <>
      <p>How do thousands of birds turn together when each can only follow a few neighbours?</p>
      <p className="sample">Starling #{bird+1} · {neighbours} {neighbours===1?"neighbour":"neighbours"} · {total.toLocaleString("en-GB")} birds in this flock</p>
    </>}
    <p>I used <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121/" target="_blank" rel="noopener">field research on starlings</a> to choose a starting limit of seven neighbours. My replay remembers who influenced whom, even after they swap places.</p>
    <h3>The flash I took out</h3>
    <p>I cut a gold shimmer that looked artificial. Now the wings turn towards you and send <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/" target="_blank" rel="noopener">a shadow through the flock</a>.</p>
    <figure className="wing-study">
      <canvas ref={drawStudy} width="800" height="160" role="img" aria-label="Four positions of a banking starling from extension to recovery" />
      <figcaption>One wingbeat · four frames from the simulation</figcaption>
    </figure>
    <p>I built this with Codex. When Claude and Gemini flagged a stiff wrist in the wingbeat studies, I made the feathers trail the shoulder. Watch the tips on a close pass.</p>
    <button className="notes-fly" onClick={fly}>{inFlight ? "Return to flight" : "Fly as starling #"+(bird+1)+" ↗"}</button>
  </>;
}
