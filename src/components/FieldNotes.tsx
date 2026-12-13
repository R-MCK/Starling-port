import { useState } from "react";
import type { Moment } from "./trace";
import { WingStudy } from "./WingStudy";

function SignalPath({events}:Pick<Moment,"events">) {
  const xs = events.map(p=>p.x), ys = events.map(p=>p.y);
  const x0=Math.min(...xs), y0=Math.min(...ys);
  const dx=Math.max(...xs)-x0, dy=Math.max(...ys)-y0;
  const scale=Math.min(340/Math.max(dx,1),54/Math.max(dy,1));
  const points=events.map(p=>({x:180+(p.x-x0-dx/2)*scale,y:38+(p.y-y0-dy/2)*scale}));
  return <svg className="signal-path" viewBox="0 0 360 76" role="img" aria-label="Signal path from first contact to last response">
    <polyline fill="none" stroke="currentColor" strokeOpacity=".55" points={points.map(p=>p.x+","+p.y).join(" ")} />
    {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={i===0 ? 5 : 2.6} opacity={.5+.5*i/points.length}/>)}
    <circle cx={points.at(-1)?.x} cy={points.at(-1)?.y} r="7" stroke="currentColor" fill="none"/>
  </svg>;
}

type Props = {experiment:()=>void; moment:Moment; fly:()=>void; inFlight:boolean; paused:boolean};

export function FieldNotes({moment, fly, inFlight, experiment, paused}:Props) {
  const {events, bird, neighbours, total} = moment;
  const last = events.at(-1);
  const [section, open] = useState(0);
  const chapters = [
    {name:last ? "Your turn, traced" : "How a turn spreads", body:last ? <>
      <p>The signal passed through {events.length} birds in {last.ms} milliseconds of simulated flight. It reached starling #{bird+1} last.</p>
      <SignalPath events={events}/>
    </> : <p>Starling #{bird+1} follows {neighbours} {neighbours===1?"neighbour":"neighbours"}. Based on <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121/" target="_blank" rel="noopener">field research</a>, I set the limit at seven. Try {neighbours===1?"raising it to seven":"lowering it to one"} and scatter the flock.</p>},
    {name:"From a scan to a wingbeat", body:<p>I reshaped a perched starling from <a href="/av581.txt" target="_blank" rel="noopener">the Watt Institution</a> for flight. I built moving wings and a tail using its feather textures. Pause the wingbeat and drag the slider to see the tips bend after the wrist turns.</p>},
    {name:"What I changed after testing", body:<p>I built the simulation with Codex and used Claude and Gemini to review flight studies. I softened a stiff wrist and cut a gold shimmer. Now a bank reveals more wing, sending <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/" target="_blank" rel="noopener">a shadow through the flock</a>.</p>},
  ];
  return <div className="notes-layout">
    <form method="dialog"><button aria-label="Close field notes">×</button></form>
    <WingStudy paused={paused}/>
    <div className="notes-copy">
      <div className="notes-kicker">Behind the magic</div>
      <h2 id="field-title">How I built the flock</h2>
      <p className="notes-intro">I built a flock of {total.toLocaleString("en-GB")} birds. Every turn starts with a handful of neighbours.</p>
      <div className="chapters">
        {chapters.map(({name,body},i)=><div key={name}>
          <button aria-expanded={section===i} aria-controls={"chapter-"+i} onClick={()=>open(section===i ? -1 : i)}>
            <span aria-hidden="true">0{i+1}</span>{name}<span aria-hidden="true">{section===i?"−":"+"}</span>
          </button>
          <div className="chapter" id={"chapter-"+i} hidden={section!==i}>{body}</div>
        </div>)}
      </div>
      <div className="notes-actions">
        <button className="experiment" onClick={experiment}>Play with the rules <span aria-hidden="true">↗</span></button>
        <button className="notes-fly" onClick={fly}>{inFlight ? "Return to flight" : "Fly as starling #"+(bird+1)} <span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </div>;
}
