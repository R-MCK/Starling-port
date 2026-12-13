import type { Replay } from "./trace";

type Props = {
  replay:Replay;
  seek:(index:number)=>void;
  toggle:()=>void;
  exit:()=>void;
  fly:(id:number)=>void;
  notes:()=>void;
};

export function TurnReplay({replay,seek,toggle,exit,fly,notes}:Props) {
  const {index,paused,moment:{events},demo}=replay;
  const event=events[index], previous=events[index-1];
  const last=index===events.length-1;
  const action=last ? "Replay" : paused ? "Play" : "Pause";
  return <section className="turn-replay" aria-label="Turn replay">
    <div className="turn-top">
      <span>Escape signal</span>
      <span>{event.ms} ms · {event.reached.toLocaleString("en-GB")} {event.reached===1?"bird":"birds"} reached</span>
      <button onClick={exit}>Back to sky ×</button>
    </div>
    <h2>{previous ? <>Bird #{previous.bird+1} alerted #{event.bird+1}</> :
      demo ? <>A test signal starts at #{event.bird+1}</> : <>Your movement startled bird #{event.bird+1}</>}</h2>
    <p>{last ? `Tap any of the ${events.length} birds on the gold path. Teal birds picked up the same alarm.` :
      previous ? "The circled bird picked up a neighbour’s alarm. Teal birds show how far it spread." :
      "Watch one alarm spread. The gold line follows a single path through the flock."}</p>
    <div className="turn-timeline">
      <button onClick={toggle}>{action}</button>
      <button disabled={!index} aria-label="Previous bird" onClick={()=>seek(index-1)}>←</button>
      <input type="range" min={0} max={events.length-1} value={index}
        aria-label="Signal path" aria-valuetext={`Bird ${index+1} of ${events.length}, ${event.ms} milliseconds`}
        onPointerDown={()=>{if(!paused) toggle();}} onChange={e=>seek(e.target.valueAsNumber)}/>
      <button disabled={last} aria-label="Next bird" onClick={()=>seek(index+1)}>→</button>
      <span>{index+1} / {events.length}</span>
    </div>
    <div className="turn-options">
      <button onClick={notes}>Behind the magic</button>
      <button onClick={()=>fly(event.bird)}>Fly as #{event.bird+1} ↗</button>
    </div>
  </section>;
}
