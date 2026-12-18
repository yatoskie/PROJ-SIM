# Earth Sim

A test range for simulated machines. TypeScript, no libraries.

- **Atmosphere**: Earth's air from sea level to 1,000 km, with a drop test.
- **Elements**: the periodic table, colored by category or by state at any temperature.
- **Lab**: a bench of equipment. Pick a device from the row at the top; hover it for a description.
  - Reaction chamber: combine elements at a chosen temperature and pressure and calculate what they turn into.
  - Bunsen burner: air valve, flame temperature, flame tests with and without cobalt glass.
  - Spectroscope: emission lines of 19 elements, a mystery-lamp game.
  - Furnace: heating curves with melting and boiling, at any pressure.
  - Bomb calorimeter: heat of combustion from the temperature rise of the water.
  - Electrolysis cell: minimum voltages and Faraday's-law yields.
  - Mass spectrometer: isotope peaks for 84 elements, with Cl₂ and Br₂ patterns.
  - Geiger counter: 15 radioactive isotopes, shielding, distance, half-lives.

A device has its own address, so `index.html#lab/geiger` opens the Geiger counter directly.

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
| `src/lab.ts` | The reaction chamber's controls and results. |
| `src/chamber.ts` | The reaction chamber's particle animation. |
| `src/devices/kit.ts` | The device selector, plus helpers every device uses: sliders, pickers, number formatting, wavelength-to-colour. |
| `src/devices/*.ts` | One file per device: `bunsen`, `spectroscope`, `furnace`, `calorimeter`, `electrolysis`, `mass-spec`, `geiger`. |
| `src/chem/equilibrium.ts` | The chemistry solver. `Chem.equilibrate({ H: 4, O: 2 }, 298.15, 101325)`. |
| `src/chem/names.ts` | Readable names and formulas for substances. |
| `src/router.ts` | Switches between the tabs, and between devices in the Lab. |
| `data/` | Element properties, NASA thermodynamic data, emission lines and isotopes. Generated, no need to edit. |

## Add a machine

1. Copy `src/machines/drop-test.ts` to, say, `src/machines/wind-turbine.ts`.
2. Change what's inside `reset`, `step`, `draw` and `readouts`.
3. Compile, then add one line to `index.html`, above `dist/main.js`:

   ```html
   <script src="dist/machines/wind-turbine.js"></script>
   ```

It shows up under Simulations by itself. Physics runs at a fixed 240 steps per simulated second.

## Add a device

1. Copy `src/devices/geiger.ts` (the simplest to follow is `src/devices/mass-spec.ts`) and rename it.
2. Change the `register({...})` call: give it an `id`, `name`, `description` (shown on hover), an `icon`
   (SVG shapes on a 24 × 24 grid) and a `build(bench)` function.
3. In `build`, fill `bench.controls` with the helpers from `kit.ts` (`picker`, `slider`, `choices`, `check`, `button`),
   write results into `bench.results`, and draw the canvas with `bench.onFrame((g, w, h, dt, t) => { ... })`.
   The frame callback only runs while the device is on screen.
4. Compile, then add one line to `index.html`, above `dist/router.js`:

   ```html
   <script src="dist/devices/your-device.js"></script>
   ```

Devices appear in the selector in the order of those script tags.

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

**Devices**

- Spectroscope: wavelengths and relative intensities of neutral-atom lines from the NIST Handbook of Basic
  Atomic Spectroscopic Data (visible range, air wavelengths).
- Mass spectrometer: isotope masses and natural abundances from `mendeleev` (IUPAC and AME values).
- Geiger counter: half-lives from NUBASE (via `mendeleev`). Radiation energies, emission probabilities and the
  NIST gamma attenuation coefficients for aluminum and lead were typed in by hand from standard tables, not
  downloaded, so check them against a source before relying on them.
- Furnace, calorimeter, electrolysis cell and Bunsen flame temperatures all come from the same NASA data and
  solver as the reaction chamber. Boiling points are solved: the temperature where the vapor pressure equals the
  chosen pressure.
- Checked: melting points of 17 samples within 3 °C of reference values; boiling points within 1% except
  silicon, salt and titanium (1.5 to 2.5% off); heats of combustion of all ten fuels within 1 kJ/mol of
  reference tables; water electrolysis 1.229 V; chlorine's 9 : 6 : 1 and bromine's 1 : 2 : 1 mass spectra;
  isotope averages match atomic weights (lithium differs by 0.4% because its natural ratio varies).

## What it doesn't model yet

- **Atmosphere:** weather, wind, humidity, latitude or season. This is average dry air.
  Solar activity can change density above ~150 km several times over.
- **Drop test:** drag coefficient is constant (in reality it changes with Mach number) and there is no heating.
- **Lab:**
  - Equilibrium only: where a mix ends up, not how fast it gets there or whether it needs a spark.
  - Ideal gases, and pure solids and liquids. No alloys, nothing dissolved in water, no electrochemistry.
  - Only the 40 elements NASA's data covers. The rest get possible formulas, not a calculation.
  - Valid from −73 °C to 5,727 °C. No nuclear reactions.
- **Devices:**
  - Bunsen flame colors are drawn to match what's usually seen, not computed from the chemistry. Temperatures are
    for a flame that loses no heat.
  - Spectroscope: neutral atoms only. Molecular bands and ion lines aren't shown.
  - Furnace: pure substances, melting points at sea level, no heat loss.
  - Calorimeter and electrolysis: ideal yields, no side reactions or electrode overpotential.
  - Mass spectrometer: whole ions only, no fragments.
  - Geiger counter: one decay step per isotope, shown with its main radiation. Shielding and tube response are
    standard approximations, so counts are realistic rather than exact.
