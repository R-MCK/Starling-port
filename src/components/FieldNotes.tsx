import { useState } from "react";
import { defaultRules, signalFacts, step, type FlightRules } from "./flight";
import type { Moment } from "./trace";
import { WingStudy } from "./WingStudy";

function SignalPath({events}:Pick<Moment,"events">) {
  const xs = events.map(p=>p.x), ys = events.map(p=>p.y);
  const x0=Math.min(...xs), y0=Math.min(...ys);
  const dx=Math.max(...xs)-x0, dy=Math.max(...ys)-y0;
  // Give a steep path a taller chart instead of shrinking it to fit a strip.
  const height=Math.round(Math.max(76,Math.min(190,340*dy/Math.max(dx,1)+22)));
  const scale=Math.min(340/Math.max(dx,1),(height-22)/Math.max(dy,1));
  const points=events.map(p=>({x:180+(p.x-x0-dx/2)*scale,y:height/2+(p.y-y0-dy/2)*scale}));
  return <svg className="signal-path" viewBox={"0 0 360 "+height} role="img" aria-label="Signal path from first contact to last response">
    <polyline fill="none" stroke="currentColor" strokeOpacity=".55" points={points.map(p=>p.x+","+p.y).join(" ")} />
    {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={i===0 ? 5 : 2.6} opacity={.5+.5*i/points.length}/>)}
    <circle cx={points.at(-1)?.x} cy={points.at(-1)?.y} r="7" stroke="currentColor" fill="none"/>
  </svg>;
}

type Props = {experiment:(mode:keyof FlightRules)=>void; moment:Moment; fly:()=>void; trace?:()=>void; inFlight:boolean; paused:boolean};

export function FieldNotes({moment, fly, trace, inFlight, experiment, paused}:Props) {
  const signal = signalFacts();
  const {events, bird, neighbours, total} = moment;
  const last = events.at(-1);
  const [section, open] = useState(0);
  const chapters = [
    ...(last ? [{name:"Your turn, traced", body:<>
      <p>One alarm reached {last.reached.toLocaleString("en-GB")} birds in {last.ms} milliseconds of simulated flight. The gold path connects {events.length} of them, ending at starling #{bird+1}.</p>
      <SignalPath events={events}/>
    </>}] : []),
    {name:"How one bird decides", body:<>
      <p>No bird sees the whole flock. Each one keeps its own position, velocity and wingbeat, and reads only its nearest neighbours in 3D. It re-checks who they are {signal.neighbourChecks} times a second.</p>
      <p>Every bird reads the same snapshot before any of them moves, and a small random nudge keeps two birds from flying alike.</p>
      <p>Starling #{bird+1} {last ? "had" : "has"} {neighbours} {neighbours===1?"neighbour":"neighbours"} {last ? "in the replay" : "in its group"}. Pick a rule to see it in action.</p>
      <div className="decision-links">
        <button onClick={()=>experiment("neighbours")}><strong>Neighbours</strong>Watch the closest birds.</button>
        <button onClick={()=>experiment("alignment")}><strong>Alignment</strong>Match their speed and direction.</button>
        <button onClick={()=>experiment("spacing")}><strong>Spacing</strong>Stay close, but steer away if crowded.</button>
      </div>
    </>},
    {name:"How a turn spreads", body:<p>I used <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121/" target="_blank" rel="noopener">field research</a> to set a starting limit of {defaultRules.neighbours} neighbours. When one bird turns, others adjust to its new direction. Their neighbours follow in turn. I also send a turning cue across the flock to shape the big sweeping banks.</p>},
    {name:"How an alarm travels", body:<>
      <p>Flick through the flock and the birds you touch raise an alarm. Nothing tells the rest. A calm bird picks it up only when one of its own neighbours is carrying it. Then it banks and passes it on.</p>
      <dl className="signal-facts">
        <dt>{signal.hopMs} ms</dt><dd>One link per simulation step. All birds listen first, then all react.</dd>
        <dt>{signal.threshold}%</dt><dd>The strength a neighbour’s alarm needs to be heard. A fresh one fades below this in about {signal.heardForMs} ms.</dd>
        <dt>−{signal.lossPerHop}%</dt><dd>Lost at each handoff, so one chain fades out after about {signal.longestChain} handoffs.</dd>
        <dt>{signal.recovery} s</dt><dd>Recovery. A bird that has reacted ignores new alarms, so the wave cannot bounce back.</dd>
      </dl>
      <p>Listening runs one way. A bird can follow a neighbour that is not following it. Each alarm stores the bird it came from, so the gold path in a trace is the recorded chain of cause.</p>
      {trace && <div className="decision-links">
        <button onClick={trace}><strong>Trace a turn</strong>Watch one alarm cross the flock.</button>
      </div>}
    </>},
    {name:"From a scan to a wingbeat", body:<p>I reshaped a perched starling from <a href="/av581.txt" target="_blank" rel="noopener">the Watt Institution</a> for flight. I built moving wings and a tail using its feather textures. Pause the wingbeat and drag the slider to see the tips bend after the wrist turns.</p>},
    {name:"What I changed after testing", body:<p>I built the simulation with Codex and used Claude and Gemini to review flight studies. I softened a stiff wrist and cut a gold shimmer. Now a bank reveals more wing, sending <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/" target="_blank" rel="noopener">a shadow through the flock</a>.</p>},
  ];
  return <div className="notes-layout">
    <form method="dialog"><button aria-label="Close field notes">×</button></form>
    <WingStudy paused={paused}/>
    <div className="notes-copy">
      <div className="notes-kicker">Behind the magic</div>
      <h2 id="field-title">How I built the flock</h2>
      <p className="notes-intro">I simulate {total.toLocaleString("en-GB")} individual birds in 3D. Each one adjusts its speed and direction {Math.round(1/step)} times a second.</p>
      <div className="chapters">
        {chapters.map(({name,body},i)=><div key={name}>
          <button aria-expanded={section===i} aria-controls={"chapter-"+i} onClick={()=>open(section===i ? -1 : i)}>
            <span aria-hidden="true">0{i+1}</span>{name}<span aria-hidden="true">{section===i?"−":"+"}</span>
          </button>
          <div className="chapter" id={"chapter-"+i} hidden={section!==i}>{body}</div>
        </div>)}
      </div>
      <div className="notes-actions">
        <button className="experiment" onClick={()=>experiment("neighbours")}>Play with the rules <span aria-hidden="true">↗</span></button>
        <button className="notes-fly" onClick={fly}>{inFlight ? "Return to flight" : "Fly as starling #"+(bird+1)} <span aria-hidden="true">↗</span></button>
      </div>
    </div>
  </div>;
}
