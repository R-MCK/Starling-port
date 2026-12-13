type Vector = { x: number; y: number; z: number };
export type Look = { yaw: number; nod: number };
export const forward: Look = { yaw: 0, nod: 0 };

// In the level frame, positive yaw turns the beak towards the right wing.
// Limit the turn so even a close crossing cannot pull the head backwards.
export function glanceAngles(v: Vector, offset: Vector): Look | undefined {
  const h = Math.atan2(v.z, v.x);
  const along = offset.x*Math.cos(h) + offset.z*Math.sin(h);
  const across = offset.z*Math.cos(h) - offset.x*Math.sin(h);
  const range = Math.hypot(along, across, offset.y);
  if (range < .2 || range > 30 || along < -.45*range) return;
  const elevation = Math.atan2(offset.y, Math.hypot(along, across));
  const pitch = Math.atan2(v.y, Math.hypot(v.x, v.z, 8));
  return {
    yaw: .64*Math.tanh(Math.atan2(across, along)*1.1),
    nod: .25*Math.tanh(1.5*(elevation-.6*pitch)),
  };
}

// One short turn, a steady fixation and a slower release. Hold the same
// neighbour through changes in the spatial search and depth ordering.
export class Gaze<T> {
  private target?: T;
  private start = 0;
  private next = 0;
  private last = -1;
  private serial = 0;
  private duration = 0;
  private look = forward;

  update(now: number, phase: number, choose: (previous?: T) => T | undefined,
         track: (target: T) => Look | undefined): Look {
    if (this.last < 0 || now < this.last || now-this.last > .35) {
      this.last = now;
      this.next = now+.16+.54*phase;
      this.target = undefined;
      this.look = forward;
      this.serial = 0;
    }
    const dt = now-this.last;
    this.last = now;
    if (now >= this.next) {
      this.target = choose(this.target);
      const beat = 6.28*phase+2.4*this.serial++;
      this.duration = .41+.10*Math.cos(beat);
      this.start = now;
      this.next = now+1.48+.43*Math.sin(beat);
    }
    const aim = this.target && now-this.start < this.duration ? track(this.target) : undefined;
    const weight = 1-Math.exp(-dt/(aim ? .065 : .115));
    this.look = {
      yaw: this.look.yaw+weight*((aim?.yaw ?? 0)-this.look.yaw),
      nod: this.look.nod+weight*((aim?.nod ?? 0)-this.look.nod),
    };
    return this.look;
  }
}
