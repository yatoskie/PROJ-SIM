# Earth Sim

A test range for simulated machines, inside today's atmosphere. TypeScript, no libraries.

## Run it

Double-click `index.html`. The compiled JavaScript is already in `dist/`.

## Edit it

The code is in `src/`. After changing a `.ts` file, compile:

```sh
npx -p typescript tsc            # once
npx -p typescript tsc --watch    # or recompile on every save
```

Then refresh the page.

## What's where

| File | What it does |
|---|---|
| `src/atmosphere.ts` | The physics of the air. `Atmosphere.at(metres)` gives temperature, pressure, density, gravity and more. |
| `src/sky.ts` | Draws the atmosphere on the canvas. |
| `src/machine.ts` | The interface every machine follows. |
| `src/machines/drop-test.ts` | An example machine. Copy this to start your own. |
| `src/main.ts` | The loop, the controls and the readouts. |

## Add a machine

1. Copy `src/machines/drop-test.ts` to, say, `src/machines/wind-turbine.ts`.
2. Change what's inside `reset`, `step`, `draw` and `readouts`.
3. Compile, then add one line to `index.html`, above `dist/main.js`:

   ```html
   <script src="dist/machines/wind-turbine.js"></script>
   ```

It shows up under Simulations by itself. Physics runs at a fixed 240 steps per simulated second.

## Where the numbers come from

- 0 to 86 km: U.S. Standard Atmosphere 1976, solved from its equations.
- 86 to 1000 km: the same standard's temperature equations, with pressure and density
  interpolated from the `ussa1976` reference implementation.
- Checked against `ussa1976`: within 0.07% below 86 km, within 1.3% up to 1000 km.
- CO₂ 426.69 ppm (Mauna Loa, Oct 2026), CH₄ 1936.37 ppb and N₂O 340.02 ppb (global, Aug 2026), NOAA GML.

## What it doesn't model yet

- Weather, wind, humidity, latitude or season. This is average dry air.
- Solar activity, which can change density above ~150 km several times over.
- In the drop test, drag coefficient is constant (in reality it changes with Mach number)
  and there is no heating.
