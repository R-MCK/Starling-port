import { loadSpecimen } from "./specimen";
import { heading, landscape } from "./camera";
import { drawInspection, neighbourhood, openingBird, pickBird, type Inspection } from "./neighbourView";
import { Density, Horizon, population } from "./density";
import { TrackingCamera } from "./trackingCamera";
import { RulePanel } from "./RulePanel";
import { FieldNotes } from "./FieldNotes";
import { TurnReplay } from "./TurnReplay";
import { Trace, type Moment, type Replay } from "./trace";
import { closeUpRenderer } from "./model";
import { chooseBird, follow, lagged, makeFlock, paint, prepareNeighbours, scatter, step, Stroke, type Sample } from "./flight";
import { useEffect, useRef, useState } from "react";

const motionQuery = "(prefers-reduced-motion: reduce)";

export function Murmuration() {
  const showTurn = new URLSearchParams(window.location.search).get("turn") !== "0";
  const invitation = "Trace a turn";
  const [label, setLabel] = useState(invitation);
  const notes = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const notesButton = useRef<HTMLButtonElement>(null);
  const [editing,setEditing] = useState(false);
  const [replay,setReplay] = useState<Replay>();
  const transport = useRef<{seek:(i:number)=>void; toggle:()=>void; exit:()=>void} | null>(null);
  const lastTrace = useRef<Moment | undefined>(undefined);
  const [moment,setMoment] = useState<Moment>();
  const [view,setView] = useState<"sky"|"eyes"|"zoom">("sky");
  const inspection = useRef<Inspection>({id:-1, camera:new TrackingCamera(), mode:"neighbours", tracking:true, bottom:0, caption:null});
  const [tracking,setTracking] = useState(true);
  const track = (value:boolean) => {
    inspection.current.tracking=value;
    setTracking(value);
  };
  const actions = useRef<{refresh:()=>void; next:()=>void; fly:(id?:number)=>void; notes:()=>void; trace:()=>void; experiment:(id:number,mode:Inspection["mode"])=>void; pulse:()=>void}>(null);
  const traceButton = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [credit, setCredit] = useState(false);
  const zoomed = useRef(false);
  const horizon = useRef<Horizon|null>(null);
  const density = useRef(new Density());
  const simulation = useRef<ReturnType<typeof makeFlock> | null>(null);
  useEffect(() => {
    actions.current?.refresh();
    if (!editing) return;
    const controls=panel.current!;
    const measure=()=>{
      inspection.current.bottom=controls.getBoundingClientRect().top-8;
      actions.current?.refresh();
    };
    const observer=new ResizeObserver(measure);
    observer.observe(controls);
    window.addEventListener("resize",measure);
    measure();
    controls.querySelector<HTMLInputElement>('input[name="'+inspection.current.mode+'"]')?.focus({preventScroll:true});
    return () => {
      observer.disconnect();
      window.removeEventListener("resize",measure);
      notesButton.current?.focus({preventScroll:true});
    };
  }, [editing]);
  const [paused, setPaused] = useState(() => window.matchMedia?.(motionQuery).matches ?? true);

  useEffect(() => {
    const query = window.matchMedia?.(motionQuery);
    const update = () => setPaused(query.matches);
    query?.addEventListener("change", update);
    return () => query?.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !window.ResizeObserver) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;

    const motionReduced=window.matchMedia(motionQuery);
    let frame = 0;
    let last = 0;
    // Smoothed milliseconds between screen refreshes.
    let cadence = 16;
    let skipped = true;
    let visible = false;
    const counts=population(el.clientWidth);
    const flock = simulation.current ??= makeFlock(counts.main, undefined, showTurn);
    const distant=horizon.current ??= new Horizon(counts.horizon);
    setReplay(undefined);
    const trace = showTurn && !paused ? new Trace(flock) : undefined;
    setLabel(zoomed.current ? "" : invitation);
    let pending = 0;
    // Until this run has taken a step there is no earlier state to draw from.
    let stepped = false;
    let width = 0, height = 0;
    let previous: Sample | undefined;
    let latest: Sample | undefined;
    let stroke = new Stroke();
    let down: Sample | undefined;
    let dragged = false;
    const clearPointer = () => {
      previous = latest = undefined;
      stroke = new Stroke();
    };
    const move = (event: PointerEvent) => {
      if (notes.current?.open || flock.eyes || trace?.busy || paused || !event.isPrimary || document.hidden) return;
      // Hovering to choose a neighbour must not scatter it before the click.
      if ((panel.current && inspection.current.tracking && !event.buttons) ||
          (event.target instanceof Element && event.target.closest(".rule-panel"))) {
        clearPointer();
        return;
      }
      const rect = el.getBoundingClientRect();
      const point = { x: (event.clientX - rect.left)*width/rect.width,
        y: (event.clientY - rect.top)*height/rect.height, time: event.timeStamp };
      if (event.type === "pointerdown") {
        clearPointer();
        down = point;
        dragged = false;
      }
      if (down && event.buttons && Math.hypot(point.x-down.x,point.y-down.y)>8) dragged = true;
      if (trace && !flock.close && previous && point.time-(latest ?? previous).time>140) clearPointer();
      previous ??= point;
      latest = point;
    };
    const request = (event?: MouseEvent) => {
      if (panel.current || !trace || zoomed.current || flock.close) return;
      clearPointer();
      const rect = el.getBoundingClientRect();
      const point = event ? {x:event.clientX-rect.left, y:event.clientY-rect.top} : undefined;
      if (trace.busy) {
        if(point && trace.replay) {
          if(trace.pick(point)) sync();
          return;
        }
        trace.cancel();
        setReplay(undefined);
        sync();
        setLabel(invitation);
        return;
      }
      if (point && !flock.birds.some(b => Math.hypot(b.screenX-point.x,b.screenY-point.y)<55)) return;
      trace.request(point);
      if (trace.busy) setLabel(trace.playing ? "Stepping back" : "Starting a signal…");
    };
    const click = (event: MouseEvent) => {
      if (notes.current?.open || (event.target instanceof Element && event.target.closest(".turn-replay,dialog"))) return;
      if (panel.current) {
        if ((!paused && dragged && event.detail>0) || flock.close || !(event.target instanceof Element) ||
            event.target.closest("a,button,.rule-panel,dialog")) return;
        const rect=el.getBoundingClientRect();
        const view=inspection.current;
        const id=pickBird(flock,(event.clientX-rect.left)*width/rect.width,
          (event.clientY-rect.top)*height/rect.height,32,view.camera.zoom>.7 ? view.id : -1);
        if (id!==-1) { inspection.current.id=id; track(true); clearPointer(); if(paused) draw(); }
        return;
      }
      if (dragged && !trace?.busy) return;
      if (!(event.target instanceof Element) || event.target.closest("a,button")) return;
      request(event);
    };
    const autoTrace = () => request();
    const button = traceButton.current;
    button?.addEventListener("click", autoTrace);
    if (showTurn) window.addEventListener("click", click);
    const stage = el.closest("main");
    let overlay: HTMLCanvasElement | undefined;
    let tilted = true;
    const draw = (behind = 0) => {
      const { close, cameraTime: t, eyes } = lagged(flock, behind);
      if (close) {
        const mix=close**2*(3-2*close);
        const drift=3.5*mix*Math.cos(t*.53);
        const lift=2*mix*Math.sin(t*.64);
        stage?.style.setProperty("--flight-view",eyes ? landscape(eyes,mix,width,height) :
          `translate(${drift}%,${lift}%) scale(${1+.19*mix}) rotate(${-1.8*mix*Math.sin(t*.53)}deg)`);
        tilted = true;
      } else if (tilted && !(panel.current && inspection.current.camera.zoom>0 && !motionReduced.matches)) {
        stage?.style.removeProperty("--flight-view");
        tilted = false;
      }
      if (!close && !zoomed.current) flock.focus = -1;
      // Keep moving models on the GPU. A paused view needs only one static frame.
      const inspect=panel.current && !close;
      const camera=inspection.current.camera;
      if (inspect && (paused || motionReduced.matches)) {
        camera.advance(inspection.current.id,inspection.current.tracking,0,true);
      }
      if (inspect && camera.zoom>0 && !motionReduced.matches) {
        stage?.style.setProperty("--flight-view","scale("+(1+.1*camera.zoom)+")");
        tilted=true;
      }
      const models = inspect && camera.zoom>0 ? undefined :
        paint(ctx, flock, width, height, behind, showTurn);
      if (inspect) drawInspection(ctx,flock,inspection.current,width,height,behind);
      if (close<.4) distant.draw(ctx,width,height,behind,
        Math.max(0,1-close*2.5)*(inspect ? Math.max(0,1-camera.zoom*3) : 1),flock.quality);
      const next = paused ? undefined : models;
      if (next !== overlay) {
        overlay?.remove();
        overlay = next;
        if (overlay) el.after(overlay);
      }
      if (paused && models) ctx.drawImage(models, 0, 0, width, height);
    };
    let active = true;
    const prepareScan = () => {
      closeUpRenderer()?.ready.then(loaded => {
        if (!active || !zoomed.current) return;
        if (paused) draw();
        setCredit(!!loaded);
      });
    };
    // Warm the scan after the sky has painted, without creating a GPU layer.
    const warmScan = window.setTimeout(() => {
      void loadSpecimen().catch(() => {}); // Retry on entry if offline.
    }, 800);
    if (zoomed.current) prepareScan();
    const dialog = notes.current;
    const changeView = (eyes:boolean, id?:number) => {
      const entering = !zoomed.current;
      const fromReplay=trace?.playing;
      zoomed.current = entering;
      trace?.reset();
      setReplay(undefined);
      setLabel(entering ? "" : invitation);
      if (fromReplay) sync();
      setView(entering ? (eyes ? "eyes" : "zoom") : "sky");
      if (entering) {
        chooseBird(flock,latest ?? previous ?? {x:width*.5,y:height*.42},width,height,eyes);
        if (eyes && id !== undefined) flock.focus = id;
        flock.eyes = eyes ? heading(flock.birds[flock.focus]) : undefined;
        prepareScan();
      } else setCredit(false);
      clearPointer();
      if (paused || window.matchMedia(motionQuery).matches) {
        flock.close = Number(entering);
        if (!entering) flock.eyes = undefined;
        stepped = false;
        draw();
      }
    };
    const key = (event: KeyboardEvent) => {
      if (dialog?.open) return;
      if (event.key==="Escape" && trace?.busy) return request();
      if (panel.current) {
        if (event.key === "Escape") setEditing(false);
        return;
      }
      if (event.repeat || event.defaultPrevented || event.isComposing || event.altKey ||
          event.ctrlKey || event.metaKey || event.shiftKey ||
          (event.target instanceof HTMLElement && (event.target.isContentEditable ||
            event.target.matches("input,textarea,select")))) return;
      if (event.key.toLowerCase() === "t" && trace) return request();

      if (showTurn && event.key.toLowerCase() === "e") return actions.current?.fly(trace?.replay?.moment.events[trace.replay.index].bird);
      if (event.key.toLowerCase() === "z" || (event.key === "Escape" && zoomed.current)) changeView(false);
    };
    const tick = (now: number) => {
      if (trace?.playing) {
        if (trace.moment) lastTrace.current = trace.moment;
        const state = trace.draw(ctx,width,height,last ? Math.min(75,now-last) : 0,distant);
        last = now;
        setReplay(state);
        setLabel(trace.playing ? "Stepping back" : invitation);
        if (trace.playing) {
          if (!state?.paused) frame = requestAnimationFrame(tick);
          return;
        }
      }
      if (last) {
        // Preserve the fixed steering step while slowing the inspector clock.
        const dt=Math.min(.075,(now-last)/1000);
        const view=inspection.current;
        const inspecting=panel.current && !flock.close;
        if(inspecting) view.camera.advance(view.id,view.tracking,dt,motionReduced.matches);
        pending += dt*(inspecting ? 1-.65*view.camera.zoom : 1);
        density.current.sample(dt);
        flock.quality+=(density.current.quality-flock.quality)*dt*2;
        cadence += (Math.min(50, now-last) - cadence) * .1;
      }
      last = now;
      if (pending >= step) {
        if (latest && previous) {
          const radius = Math.max(65, Math.min(155, Math.min(width, height) * .17));
          const gesture = trace && !flock.close && !zoomed.current
            ? stroke.sample(previous, latest, width) : "scatter";
          if (gesture !== "idle") scatter(flock, previous, latest, radius, gesture === "guide");
          previous = latest;
          latest = undefined;
        }
        while (pending >= step) {
          follow(flock, zoomed.current);
          distant.step();
          pending -= step;
          if (trace && !flock.close) {
            const waiting = trace.busy;
            trace.record();
            if (waiting && !trace.busy) setLabel(invitation);
            if (trace.playing) break;
          }
        }
        stepped = true;
      }
      // Draw part of the way from the previous step to the latest. Screens
      // faster than 100 Hz get every second frame, which halves the drawing.
      skipped = cadence < 10 && !skipped;
      if (!skipped) draw(stepped ? 1 - pending/step : 0);
      frame = requestAnimationFrame(tick);
    };
    const sizeCanvas = () => {
      if(width===el.clientWidth && height===el.clientHeight) return;
      const wasPlaying=trace?.playing;
      clearPointer();
      trace?.reset();
      setReplay(undefined);
      setLabel(zoomed.current ? "" : invitation);
      width = Math.max(1,el.clientWidth);
      height = Math.max(1,el.clientHeight);
      const scale = Math.min(2, window.devicePixelRatio);
      el.width = Math.round(width * scale);
      el.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw();
      if(wasPlaying) sync();
    };
    const resize = new ResizeObserver(sizeCanvas);
    const sync = () => {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden) clearPointer();
      last = 0;
      if (visible && !paused && !document.hidden && !dialog?.open) frame = requestAnimationFrame(tick);
    };
    transport.current = {
      seek: index=>{trace?.seek(index);sync();},
      toggle: ()=>{trace?.toggle();sync();},
      exit: ()=>request(),
    };
    actions.current = {
      refresh: () => { if (paused) draw(); },
      next: () => {
        const view=inspection.current;
        for(let i=1;i<flock.birds.length;i++) {
          const selected=flock.birds[view.id];
          const other=flock.birds[view.tracking && i<=selected.degree ?
            selected.near[i-1] : (view.id+i)%flock.birds.length];
          if(other.available && (view.tracking || (other.screenX>20 && other.screenX<width-20 &&
            other.screenY>height*.18 && other.screenY<height*.6))) {
            view.id=other.id;
            track(true);
            if(paused) draw();
            break;
          }
        }
      },
      fly: (id) => changeView(true,id ?? lastTrace.current?.bird),
      // Closing the notes resumes flight. An open replay simply comes back.
      trace: () => { dialog?.close(); if (!trace?.busy) request(); },
      experiment: (id,mode) => {
        const view=inspection.current;
        view.camera.reset();
        view.mode=mode;
        track(true);
        view.id=id;
        trace?.reset();
        setReplay(undefined);
        clearPointer();
        if (zoomed.current) changeView(false);
        setLabel(invitation);
        dialog?.close();
        setEditing(true);
      },
      pulse: () => {
        const centre=flock.birds[inspection.current.id];
        const point = {x:centre.screenX, y:centre.screenY};
        scatter(flock, point, point, Math.min(width,height)*.22);
      },
      notes: () => {
        if (!dialog) return;
        const chosen = trace?.moment ?? lastTrace.current;
        prepareNeighbours(flock);
        if (chosen) setMoment(chosen);
        else {
          const bird = flock.birds[flock.focus] ?? flock.birds[openingBird(flock,width,height)];
          setMoment({bird:bird.id, neighbours:neighbourhood(flock,bird.id).links.length, total:flock.birds.length, events:[]});
        }
        clearPointer();
        dialog.showModal();
        sync();
      }
    };
    dialog?.addEventListener("close",sync);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    if (paused) flock.close = Number(zoomed.current);
    // A keypress can arrive before the first ResizeObserver callback.
    // Project the flock before any input can pick a camera bird.
    sizeCanvas();
    resize.observe(el);
    window.addEventListener("keydown", key);
    observer.observe(el);
    if (trace) {
      window.addEventListener("pointerdown", move, { passive: true });
      window.addEventListener("pointercancel", clearPointer);
    }
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", clearPointer);
    document.documentElement.addEventListener("pointerleave", clearPointer);
    document.addEventListener("visibilitychange", sync);
    return () => {
      dialog?.removeEventListener("close",sync);
      transport.current = null;
      actions.current = null;
      button?.removeEventListener("click", autoTrace);
      window.removeEventListener("click", click);
      active = false;
      window.clearTimeout(warmScan);
      cancelAnimationFrame(frame);
      overlay?.remove();
      window.removeEventListener("keydown", key);
      resize.disconnect();
      observer.disconnect();
      window.removeEventListener("pointerdown", move);
      window.removeEventListener("pointercancel", clearPointer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", clearPointer);
      document.documentElement.removeEventListener("pointerleave", clearPointer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [paused]);

  return <>
    <div className="sky" data-view={view} aria-hidden="true"><canvas ref={canvas} /></div>
    {credit && <a className="scan-credit" href="/av581.txt" target="_blank" rel="noopener">
      3D scan · The Watt Institution
    </a>}
    {showTurn && <div className="flight-tools">
    {!paused && <button ref={traceButton} className="trace" hidden={!label}
      title={label === invitation ? "Click a bird or press T" : "Return to live flight (Esc)"}>
      {label}
    </button>}
    <button onClick={()=>actions.current?.fly()} title="Toggle bird view (E)">
      {view==="sky" ? "Through their eyes" : "Back to sky"}
    </button>
    <button ref={notesButton} onClick={()=>actions.current?.notes()}>Behind the magic</button>
    </div>}
    {replay && <TurnReplay replay={replay}
      toggle={()=>transport.current?.toggle()} seek={i=>transport.current?.seek(i)}
      exit={()=>transport.current?.exit()} fly={id=>actions.current?.fly(id)}
      notes={()=>actions.current?.notes()}/>}
    {showTurn && <dialog ref={notes} onClose={()=>setMoment(undefined)} className="field-notes" aria-labelledby="field-title">
      {moment && <FieldNotes paused={paused} trace={!paused && view==="sky" ? ()=>actions.current?.trace() : undefined} experiment={mode=>actions.current?.experiment(moment.bird,mode)} moment={moment} inFlight={view!=="sky"} fly={()=>{
        notes.current?.close();
        if (view==="sky") actions.current?.fly(moment.bird);
      }}/>}
    </dialog>}
    {editing && simulation.current && <section className="rule-panel" ref={panel} aria-label="Flock rules">
      <RulePanel tracking={tracking} toggleZoom={()=>{track(!tracking);actions.current?.refresh();}} inspection={inspection.current} refresh={()=>actions.current?.refresh()}
        next={()=>actions.current?.next()} rules={simulation.current.rules} paused={paused}
        toggle={()=>setPaused(value=>!value)} pulse={()=>actions.current?.pulse()}
        done={()=>setEditing(false)} />
    </section>}
    <button className="motion" aria-label={paused ? "Play murmuration" : "Pause murmuration"}
      onClick={() => setPaused(!paused)}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path fill="currentColor" d={paused ? "M4 2L14 8L4 14Z" : "M4 2H6.5V14H4ZM9.5 2H12V14H9.5Z"} />
      </svg>
    </button>
  </>;
}
