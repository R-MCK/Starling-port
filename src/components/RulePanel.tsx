import type { Inspection } from "./neighbourView";
import { useState } from "react";
import { defaultRules, type FlightRules } from "./flight";

const controls = [
  {key:"neighbours", name:"Neighbours", min:1, max:defaultRules.neighbours, step:1},
  {key:"alignment", name:"Alignment", min:0, max:200, step:5},
  {key:"spacing", name:"Spacing", min:60, max:145, step:5},
] as const;

type Props = {
  tracking:boolean;
  toggleZoom:()=>void;
  inspection:Inspection;
  refresh:()=>void;
  next:()=>void;
  rules: FlightRules;
  paused: boolean;
  toggle: () => void;
  pulse: () => void;
  done: () => void;
};

export function RulePanel({tracking,toggleZoom,rules,paused,toggle,pulse,done,inspection,refresh,next}:Props) {
  const [values,setValues] = useState({...rules});
  const [mode,setMode] = useState(inspection.mode);
  function update(changes:Partial<FlightRules>) {
    // The simulation reads this object on its next fixed step.
    Object.assign(rules,changes);
    setValues({...rules});
    refresh();
  }
  return <>
    <div className="bird-study">
      <strong ref={el=>{inspection.caption=el;}} />
      <button onClick={toggleZoom}>{tracking ? "Whole flock" : "Zoom in"}</button>
      <button onClick={next}>Pick another ↗</button>
    </div>
    <div className="rule-heading">
      <h2>Flock rules</h2>
      <button onClick={()=>update(defaultRules)}>Reset</button>
      <button onClick={done}>Done</button>
    </div>
    <div className="rule-controls">
      {controls.map(({key,name,min,max,step})=>{
        const value = values[key];
        const text = key==="neighbours" ? String(value) : value+"%";
        return <label key={key} data-active={mode===key}>
          {name} <span>{text}</span>
          <input type="range" name={key} aria-describedby="bird-decision" min={min} max={max} step={step} value={value}
            aria-label={name} aria-valuetext={text} onFocus={()=>{inspection.mode=key;setMode(key);refresh();}}
            onChange={e=>{inspection.mode=key;setMode(key);update({[key]:e.currentTarget.valueAsNumber});}} />
        </label>;
      })}
    </div>
    <div className="rule-footer">
      <p id="bird-decision">{paused && "Paused · "}<span ref={el=>{inspection.explanation=el;}} /></p>
      <button onClick={toggle}>{paused ? "Play" : "Pause"}</button>
      <button disabled={paused} onClick={pulse}>Scatter</button>
    </div>
  </>;
}
