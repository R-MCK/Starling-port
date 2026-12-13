import { useEffect, useRef, useState } from "react";
import { studyRenderer } from "./model";
import { flightProfile } from "./flightProfile";

export function WingStudy({paused}: {paused:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mesh, setMesh] = useState(false);
  const [available, setAvailable] = useState(false);
  const [playing, play] = useState(!paused && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [angle, rotate] = useState(52);
  const [phase, seek] = useState(23);
  const drag = useRef<{x:number; angle:number} | null>(null);

  useEffect(() => {
    let active = true;
    studyRenderer()?.ready.then(ok => { if (active) setAvailable(!!ok); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let id = 0, last = performance.now();
    function step(now:number) {
      if (now-last >= 32) {
        const delta = Math.min(80,now-last);
        last = now;
        seek(t => (t+delta/32)%100);
      }
      id = requestAnimationFrame(step);
    }
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const yaw = angle*Math.PI/180;
    const vx = 90*Math.cos(yaw), vz = 90*Math.sin(yaw);
    const gl = available && studyRenderer();
    ctx.clearRect(0,0,900,720);
    if (gl) {
      gl.begin(900,720,1900,false,1,mesh);
      gl.draw(450,360,365,12,vx,-6,vz,phase/100,.39,1,.35,900,720);
      ctx.drawImage(gl.canvas,0,0,900,720);
    } else {
      flightProfile(ctx,450,360,365,vx,-6,vz,phase/100,.39,.35,1900,1);
    }
  }, [phase,angle,mesh,available]);

  const stroke = phase < 47 ? "Downstroke" : "Upstroke";
  return <figure className="wing-study">
    <div className="study-modes">
      <button aria-pressed={!mesh} onClick={()=>setMesh(false)}>Plumage</button>
      <button aria-pressed={mesh} disabled={!available} onClick={()=>setMesh(true)}>Mesh</button>
    </div>
    <canvas width="900" height="720" ref={canvas} role="slider" tabIndex={0}
      aria-label="Rotate starling" aria-valuemin={0} aria-valuemax={359} aria-valuenow={angle}
      aria-valuetext={angle+" degrees"}
      onKeyDown={e=>{
        const keys:Record<string,number> = {ArrowLeft:-5,ArrowDown:-5,ArrowUp:5,ArrowRight:5,Home:-angle,End:359-angle};
        if (!(e.key in keys)) return;
        e.preventDefault();
        rotate((angle+keys[e.key]+360)%360);
      }}
      onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {x:e.clientX,angle};
      }}
      onLostPointerCapture={()=>{drag.current=null;}}
      onPointerMove={e=>{
        if (!drag.current) return;
        const degrees = (e.clientX-drag.current.x)*360/e.currentTarget.clientWidth;
        rotate((Math.round(drag.current.angle+degrees)%360+360)%360);
      }} />
    <figcaption>
      <span className="rotate-hint">↔ &nbsp; Drag to rotate</span>
      <div className="beat">
        <button aria-label={playing?"Pause wingbeat":"Play wingbeat"} onClick={()=>play(!playing)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <path d={playing?"M3 2h3v12H3zM10 2h3v12h-3z":"M3 1l11 7-11 7z"}/>
          </svg>
        </button>
        <input type="range" min="0" max="100" value={Math.round(phase)} aria-label="Wingbeat position" aria-valuetext={stroke+", "+Math.round(phase)+"%"}
          onPointerDown={()=>play(false)} onChange={e=>{play(false);seek(e.target.valueAsNumber);}}/>
        <span>{stroke}</span>
      </div>
      <a href="/av581.txt" target="_blank" rel="noopener">AV581 · The Watt Institution ↗</a>
    </figcaption>
  </figure>;
}
