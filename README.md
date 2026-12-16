# Earth Sim

A test range for simulated machines. TypeScript, no libraries.

- **Atmosphere**: Earth's air from sea level to 1,000 km, with a drop test.
- **Elements**: the periodic table, colored by category or by state at any temperature.
- **Lab**: combine elements at a chosen temperature and pressure and calculate what they turn into.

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
| `src/main.ts` | The Atmosphere tab: loop, controls, readouts. |
| `src/elements.ts` | The Elements tab. |
| `src/lab.ts` | The Lab tab. |
| `src/chamber.ts` | The particle animation in the Lab. |
| `src/chem/equilibrium.ts` | The chemistry solver. `Chem.equilibrate({ H: 4, O: 2 }, 298.15, 101325)`. |
| `src/chem/names.ts` | Readable names and formulas for substances. |
| `src/router.ts` | Switches between the tabs. |
| `data/` | Element properties and NASA thermodynamic data. Generated, no need to edit. |

## Add a machine

1. Copy `src/machines/drop-test.ts` to, say, `src/machines/wind-turbine.ts`.
2. Change what's inside `reset`, `step`, `draw` and `readouts`.
3. Compile, then add one line to `index.html`, above `dist/main.js`:

   ```html
   <script src="dist/machines/wind-turbine.js"></script>
   ```

It shows up under Simulations by itself. Physics runs at a fixed 240 steps per simulated second.

## Where the numbers come from

**Atmosphere**

- 0 to 86 km: U.S. Standard Atmosphere 1976, solved from its equations.
- 86 to 1,000 km: the same standard's temperature equations, with pressure and density
  interpolated from the `ussa1976` reference implementation.
- Checked against `ussa1976`: within 0.07% below 86 km, within 1.3% up to 1,000 km.
- CO₂ 426.69 ppm (Mauna Loa, Oct 2026), CH₄ 1936.37 ppb and N₂O 340.02 ppb (global, Aug 2026), NOAA GML.

**Elements**

- The `mendeleev` dataset (MIT), with melting/boiling points filled in for a few elements that have several allotropes.

**Lab**

- NASA thermodynamic polynomials (McBride, Gordon & Reno, NASA TM-4513), as shipped with Cantera 3.2.
  972 substances covering 40 elements.
- Method: Gibbs free energy minimization, the same approach as NASA CEA and Cantera.
- Checked against Cantera 3.2 on 14 gas-phase cases, including four flame temperatures. Same answers.
  Reactions with solids and liquids were checked against known values (water, salt, rust, limestone and others).

## What it doesn't model yet

- **Atmosphere:** weather, wind, humidity, latitude or season. This is average dry air.
  Solar activity can change density above ~150 km several times over.
- **Drop test:** drag coefficient is constant (in reality it changes with Mach number) and there is no heating.
- **Lab:**
  - Equilibrium only: where a mix ends up, not how fast it gets there or whether it needs a spark.
  - Ideal gases, and pure solids and liquids. No alloys, nothing dissolved in water, no electrochemistry.
  - Only the 40 elements NASA's data covers. The rest get possible formulas, not a calculation.
  - Valid from −73 °C to 5,727 °C. No nuclear reactions.
