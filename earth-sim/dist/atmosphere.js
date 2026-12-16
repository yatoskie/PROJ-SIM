"use strict";
/**
 * Earth's atmosphere from sea level to 1000 km.
 *
 *   0 to 86 km     U.S. Standard Atmosphere 1976, solved from its defining equations,
 *                  using today's gas mix.
 *   86 to 1000 km  U.S. Standard Atmosphere 1976 temperature equations. Pressure and
 *                  density are interpolated from a table computed with the `ussa1976`
 *                  reference implementation.
 *
 * Everything is in SI units (m, K, Pa, kg/m³). Altitude is height above mean sea level.
 * Use it from anywhere:  const air = Atmosphere.at(12_000);
 */
var Atmosphere;
(function (Atmosphere) {
    // The three that change noticeably year to year. Edit when NOAA publishes new values.
    const CO2 = 426.69e-6; // Mauna Loa monthly mean, October 2026
    const CH4 = 1936.37e-9; // global monthly mean, August 2026
    const N2O = 340.02e-9; // global monthly mean, August 2026
    const withoutOxygen = [
        { formula: "N₂", name: "Nitrogen", fraction: 0.78084, molarMass: 28.0134 },
        { formula: "Ar", name: "Argon", fraction: 0.00934, molarMass: 39.948 },
        { formula: "CO₂", name: "Carbon dioxide", fraction: CO2, molarMass: 44.0095 },
        { formula: "Ne", name: "Neon", fraction: 18.18e-6, molarMass: 20.1797 },
        { formula: "He", name: "Helium", fraction: 5.24e-6, molarMass: 4.0026 },
        { formula: "CH₄", name: "Methane", fraction: CH4, molarMass: 16.0425 },
        { formula: "Kr", name: "Krypton", fraction: 1.14e-6, molarMass: 83.798 },
        { formula: "H₂", name: "Hydrogen", fraction: 0.55e-6, molarMass: 2.01588 },
        { formula: "N₂O", name: "Nitrous oxide", fraction: N2O, molarMass: 44.0128 },
        { formula: "Xe", name: "Xenon", fraction: 0.087e-6, molarMass: 131.293 },
    ];
    // Oxygen is the remainder, so the mix always adds up to 100%.
    const O2 = 1 - withoutOxygen.reduce((sum, g) => sum + g.fraction, 0);
    Atmosphere.gases = [
        ...withoutOxygen,
        { formula: "O₂", name: "Oxygen", fraction: O2, molarMass: 31.9988 },
    ].sort((a, b) => b.fraction - a.fraction);
    /** Mean molar mass of dry air, kg/mol */
    Atmosphere.MOLAR_MASS = Atmosphere.gases.reduce((sum, g) => sum + g.fraction * g.molarMass, 0) / 1000;
    Atmosphere.EARTH_RADIUS = 6_356_766; // m, the radius USSA-1976 uses
    Atmosphere.MAX_ALTITUDE = 1_000_000; // m
    const G0 = 9.80665;
    const R = 8.31432; // J/(mol·K), the value USSA-1976 uses
    const bands = [];
    {
        const spec = [
            [0, -0.0065],
            [11_000, 0],
            [20_000, 0.001],
            [32_000, 0.0028],
            [47_000, 0],
            [51_000, -0.0028],
            [71_000, -0.002],
        ];
        let T = 288.15;
        let P = 101_325;
        spec.forEach(([base, lapse], i) => {
            bands.push({ base, lapse, T, P });
            const next = spec[i + 1];
            if (next) {
                P = pressureIn(bands[i], next[0]);
                T = T + lapse * (next[0] - base);
            }
        });
    }
    function pressureIn(b, H) {
        if (b.lapse === 0)
            return b.P * Math.exp((-G0 * Atmosphere.MOLAR_MASS * (H - b.base)) / (R * b.T));
        const T = b.T + b.lapse * (H - b.base);
        return b.P * Math.pow(T / b.T, (-G0 * Atmosphere.MOLAR_MASS) / (R * b.lapse));
    }
    // [km, Pa, kg/m³]
    const upper = [
        [86, 3.73376e-01, 6.95775e-06],
        [88, 2.61736e-01, 4.87514e-06],
        [90, 1.83607e-01, 3.41645e-06],
        [92, 1.28902e-01, 2.39287e-06],
        [94, 9.06069e-02, 1.67037e-06],
        [96, 6.38284e-02, 1.16261e-06],
        [98, 4.51318e-02, 8.07839e-07],
        [100, 3.20942e-02, 5.61226e-07],
        [102, 2.32177e-02, 3.94200e-07],
        [104, 1.69517e-02, 2.77502e-07],
        [106, 1.25181e-02, 1.95912e-07],
        [108, 9.37730e-03, 1.38630e-07],
        [110, 7.15709e-03, 9.74909e-08],
        [112, 5.60279e-03, 6.87197e-08],
        [114, 4.49094e-03, 5.00378e-08],
        [116, 3.67075e-03, 3.74410e-08],
        [118, 3.05028e-03, 2.86702e-08],
        [120, 2.57079e-03, 2.23931e-08],
        [125, 1.76141e-03, 1.30266e-08],
        [130, 1.27179e-03, 8.23875e-09],
        [135, 9.53435e-04, 5.53065e-09],
        [140, 7.35312e-04, 3.88253e-09],
        [145, 5.79785e-04, 2.82210e-09],
        [150, 4.65358e-04, 2.10921e-09],
        [155, 3.79095e-04, 1.61308e-09],
        [160, 3.12512e-04, 1.25681e-09],
        [165, 2.60250e-04, 9.94791e-10],
        [170, 2.18755e-04, 7.98567e-10],
        [175, 1.85243e-04, 6.48455e-10],
        [180, 1.57972e-04, 5.32156e-10],
        [185, 1.35502e-04, 4.40618e-10],
        [190, 1.16867e-04, 3.67821e-10],
        [195, 1.01273e-04, 3.09253e-10],
        [200, 8.81400e-05, 2.61693e-10],
        [210, 6.75318e-05, 1.90605e-10],
        [220, 5.24268e-05, 1.41553e-10],
        [230, 4.11506e-05, 1.06842e-10],
        [240, 3.26083e-05, 8.17746e-11],
        [250, 2.60522e-05, 6.33444e-11],
        [260, 2.09632e-05, 4.95818e-11],
        [270, 1.69740e-05, 3.91645e-11],
        [280, 1.38198e-05, 3.11853e-11],
        [290, 1.13072e-05, 2.50096e-11],
        [300, 9.29268e-06, 2.01856e-11],
        [320, 6.34702e-06, 1.33628e-11],
        [340, 4.39207e-06, 9.00893e-12],
        [360, 3.07247e-06, 6.16313e-12],
        [380, 2.16978e-06, 4.26705e-12],
        [400, 1.54570e-06, 2.98429e-12],
        [420, 1.10989e-06, 2.10449e-12],
        [440, 8.03379e-07, 1.49510e-12],
        [460, 5.86113e-07, 1.06888e-12],
        [480, 4.31322e-07, 7.68894e-13],
        [500, 3.20343e-07, 5.56298e-13],
        [550, 1.59371e-07, 2.53939e-13],
        [600, 8.57093e-08, 1.20653e-13],
        [650, 5.04759e-08, 6.02968e-14],
        [700, 3.26331e-08, 3.21563e-14],
        [750, 2.29253e-08, 1.85613e-14],
        [800, 1.71755e-08, 1.16707e-14],
        [850, 1.34705e-08, 7.96700e-15],
        [900, 1.08911e-08, 5.82391e-15],
        [950, 8.98313e-09, 4.48071e-15],
        [1000, 7.50936e-09, 3.57186e-15],
    ];
    function upperTemperature(km) {
        if (km <= 91)
            return 186.8673;
        if (km <= 110)
            return 263.1905 - 76.3232 * Math.sqrt(1 - ((km - 91) / -19.9429) ** 2);
        if (km <= 120)
            return 240 + 12 * (km - 110);
        const r = Atmosphere.EARTH_RADIUS / 1000;
        const xi = ((km - 120) * (r + 120)) / (r + km);
        return 1000 - 640 * Math.exp(-0.01875 * xi);
    }
    function upperPressureDensity(km) {
        let i = 1;
        while (i < upper.length - 1 && upper[i][0] < km)
            i++;
        const [z0, p0, d0] = upper[i - 1];
        const [z1, p1, d1] = upper[i];
        const t = (km - z0) / (z1 - z0);
        // Pressure and density fall off roughly exponentially, so interpolate in log space.
        return [p0 * Math.pow(p1 / p0, t), d0 * Math.pow(d1 / d0, t)];
    }
    function layerAt(altitude) {
        if (altitude < 11_000)
            return "Troposphere";
        if (altitude < 50_000)
            return "Stratosphere";
        if (altitude < 86_000)
            return "Mesosphere";
        if (altitude < 600_000)
            return "Thermosphere";
        return "Exosphere";
    }
    Atmosphere.layerAt = layerAt;
    function at(altitude) {
        const z = Math.min(Math.max(altitude, 0), Atmosphere.MAX_ALTITUDE);
        const gravity = G0 * (Atmosphere.EARTH_RADIUS / (Atmosphere.EARTH_RADIUS + z)) ** 2;
        const layer = layerAt(z);
        if (z >= 86_000) {
            const [pressure, density] = upperPressureDensity(z / 1000);
            return {
                altitude: z, layer, gravity, pressure, density,
                temperature: upperTemperature(z / 1000),
                oxygenPressure: null, speedOfSound: null, viscosity: null,
            };
        }
        const H = (Atmosphere.EARTH_RADIUS * z) / (Atmosphere.EARTH_RADIUS + z); // geometric to geopotential
        let b = bands[0];
        for (const candidate of bands)
            if (H >= candidate.base)
                b = candidate;
        const temperature = b.T + b.lapse * (H - b.base);
        const pressure = pressureIn(b, H);
        return {
            altitude: z, layer, gravity, temperature, pressure,
            density: (pressure * Atmosphere.MOLAR_MASS) / (R * temperature),
            oxygenPressure: pressure * O2,
            speedOfSound: Math.sqrt((1.4 * R * temperature) / Atmosphere.MOLAR_MASS),
            viscosity: (1.458e-6 * temperature ** 1.5) / (temperature + 110.4), // Sutherland's law
        };
    }
    Atmosphere.at = at;
})(Atmosphere || (Atmosphere = {}));
