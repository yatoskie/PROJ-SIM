/**
 * The contract every simulated machine follows.
 * To add one: make a file in src/machines/, call registerMachine({...}),
 * and add its compiled script to index.html. It will appear in the list.
 */

/** How the canvas is currently framed. Use y() to place things by altitude. */
interface View {
  width: number;
  height: number;
  /** altitude at the top of the canvas range, m */
  top: number;
  /** altitude in metres to a y position in CSS pixels */
  y(altitude: number): number;
}

interface Control {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

interface Readout {
  label: string;
  value: string;
}

type Values = Record<string, number>;

interface Machine {
  name: string;
  description: string;
  controls: Control[];
  presets?: { name: string; values: Values }[];
  /** Put the machine back at its starting state. */
  reset(values: Values): void;
  /** Advance the physics by dt seconds. Return false once the run is over. */
  step(dt: number): boolean;
  /** Where the machine is now, m. The air readout follows this while it runs. */
  altitude(): number;
  draw(ctx: CanvasRenderingContext2D, view: View): void;
  readouts(): Readout[];
}

const machines: Machine[] = [];

function registerMachine(machine: Machine): void {
  machines.push(machine);
}
