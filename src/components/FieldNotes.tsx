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
      <p>One alarm reached {last.reached.toLocaleString("en-GB")} birds in {last.ms} milliseconds of simulated flight. The gold line follows one route through that wave, linking {events.length} birds and ending at starling #{bird+1}.</p>
      <SignalPath events={events}/>
    </>}] : []),
    {name:"How one bird decides", body:<>
      <p>Starling #{bird+1} {last ? "was tracking" : "is tracking"} {neighbours} {neighbours===1?"neighbour":"neighbours"}. It checks which birds are closest {signal.neighbourChecks} times a second, including those flying in front of it or behind it.</p>
      <p>Each bird has its own wingbeat. Before any bird moves, they all take their cues from the same instant in the simulation.</p>
      <p>Choose a rule to see how it shapes this bird’s flight.</p>
      <div className="decision-links">
        <button onClick={()=>experiment("neighbours")}><strong>Neighbours</strong>Choose how many birds to follow.</button>
        <button onClick={()=>experiment("alignment")}><strong>Alignment</strong>Match their speed and direction.</button>
        <button onClick={()=>experiment("spacing")}><strong>Spacing</strong>Keep close while leaving room to turn.</button>
      </div>
    </>},
    {name:"How a turn spreads", body:<>
      <p>When one bird banks, its neighbours adjust their course. A moment later, their neighbours do the same. I used <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2234121/" target="_blank" rel="noopener">field research on starlings</a> to choose a starting limit of {defaultRules.neighbours} neighbours per bird.</p>
      <p>For the wider sweeps, I stagger the start of a turn across the flock. Watch for a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4564680/" target="_blank" rel="noopener">wave of shadow</a> as the birds bank and show more of their wings.</p>
    </>},
    {name:"How an alarm travels", body:<>
      <p>Flick through the flock to startle a few birds. A nearby bird can pick up the alarm, bank and pass it on. One flick can set off several waves.</p>
      <p>I set four rules for the alarm in this simulation.</p>
      <dl className="signal-facts">
        <dt>{signal.hopMs} ms</dt><dd>The time it takes an alarm to travel from one bird to the next.</dd>
        <dt>{signal.threshold}%</dt><dd>A bird reacts only above this strength. A fresh alarm fades below it in about {signal.heardForMs} ms.</dd>
        <dt>−{signal.lossPerHop}%</dt><dd>Each bird passes on a slightly weaker signal. Even the strongest chain fades after about {signal.longestChain} handoffs.</dd>
        <dt>{signal.recovery} s</dt><dd>After reacting, a bird ignores new alarms for this long. That stops the signal bouncing straight back.</dd>
      </dl>
      <p>I record which neighbour alerted each bird. The replay follows those connections even after the birds have changed places.</p>
      {trace && <div className="decision-links">
        <button onClick={trace}><strong>Trace a turn</strong>Follow one alarm through the flock.</button>
      </div>}
    </>},
    {name:"From a scan to a wingbeat", body:<>
      <p>I started with <a href="/av581.txt" target="_blank" rel="noopener">the Watt Institution’s 3D scan</a> of a perched starling. I reshaped its body for flight and used its feather textures on the wings and tail I built.</p>
      <p>Switch to Mesh and drag the wingbeat slider slowly. Watch how the wrist changes direction just before the feather tips follow.</p>
    </>},
    {name:"How I built this with AI", body:<>
      <p>I brought together biological research, real-time simulation and 3D animation to explore how thousands of individual decisions create collective behaviour.</p>
      <p>I orchestrated Codex, Claude and Gemini across research, development and visual testing, directing the process from the first experiment to the experience you’re seeing now.</p>
    </>},
  ];
  return <div className="notes-layout">
    <form method="dialog"><button aria-label="Close field notes">×</button></form>
    <WingStudy paused={paused}/>
    <div className="notes-copy">
      <div className="notes-kicker">Behind the magic</div>
      <h2 id="field-title">How I built the flock</h2>
      <p className="notes-intro">How do {total.toLocaleString("en-GB")} birds turn together? In my simulation, each starling adjusts its speed and direction in 3D {Math.round(1/step)} times a second.</p>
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
