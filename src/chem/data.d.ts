/** Shapes of the generated files in data/. */

interface ElementInfo {
  z: number;
  s: string;
  name: string;
  weight: number;
  /** true when there is no standard atomic weight and `weight` is a mass number */
  massNumberOnly: boolean;
  group: number | null;
  period: number;
  block: string;
  category: string;
  config: string;
  en: number | null;
  melt: number | null;
  boil: number | null;
  sublimes: number | null;
  density: number | null;
  ox: number[];
  radioactive: boolean;
  color: string;
}

interface SpeciesRecord {
  n: string;
  c: Record<string, number>;
  g: number;
  m: number;
  p: number;
  r: number[];
  k: number[][];
}

declare const ELEMENT_DATA: ElementInfo[];
declare const THERMO_DATA: SpeciesRecord[];
