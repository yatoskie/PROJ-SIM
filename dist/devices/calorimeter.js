"use strict";
/** A bomb calorimeter. Heats of combustion come from the equilibrium solver and NASA's data. */
var Devices;
(function (Devices) {
    var Calorimeter;
    (function (Calorimeter) {
        const fuels = {
            aluminium: { name: "Aluminum", species: "AL(cr)", atoms: { Al: 1 }, oxygen: 0.75, grams: 0.5, textbook: -837.8 },
            calcium: { name: "Calcium", species: "Ca(a)", atoms: { Ca: 1 }, oxygen: 0.5, grams: 1, textbook: -634.9 },
            carbon: { name: "Carbon (graphite)", species: "C(gr)", atoms: { C: 1 }, oxygen: 1, grams: 1, textbook: -393.5 },
            hydrogen: { name: "Hydrogen", species: "H2", atoms: { H: 2 }, oxygen: 0.5, grams: 0.1, textbook: -285.8 },
            iron: { name: "Iron", species: "Fe(a)", atoms: { Fe: 1 }, oxygen: 0.75, grams: 2, textbook: -412.1 },
            magnesium: { name: "Magnesium", species: "Mg(cr)", atoms: { Mg: 1 }, oxygen: 0.5, grams: 1, textbook: -601.6 },
            methane: { name: "Methane", species: "CH4", atoms: { C: 1, H: 4 }, oxygen: 2, grams: 0.3, textbook: -890.6 },
            propane: { name: "Propane", species: "C3H8", atoms: { C: 3, H: 8 }, oxygen: 5, grams: 0.3, textbook: -2219.2 },
            silicon: { name: "Silicon", species: "Si(cr)", atoms: { Si: 1 }, oxygen: 1, grams: 0.5, textbook: -910.7 },
            titanium: { name: "Titanium", species: "Ti(a)", atoms: { Ti: 1 }, oxygen: 1, grams: 0.8, textbook: -944.0 },
        };
        const T = 298.15;
        const BOMB_J_PER_K = 800;
        const WATER_J_PER_KG_K = 4181;
        const cache = new Map();
        function burn(id) {
            let out = cache.get(id);
            if (out)
                return out;
            const f = fuels[id];
            const fuel = Devices.species(f.species);
            const o2 = f.oxygen * 1.5;
            const atoms = { ...f.atoms, O: (f.atoms["O"] ?? 0) + 2 * o2 };
            const before = Chem.properties(fuel, T).h + o2 * Chem.properties(Devices.species("O2"), T).h;
            const state = Chem.equilibrate(atoms, T, 3e6);
            const gasAfter = state.amounts.reduce((n, a) => n + (a.species.gas ? a.moles : 0), 0);
            const gasBefore = o2 + (fuel.gas ? 1 : 0);
            const dH = state.H - before;
            out = { dH: dH / 1000, dU: (dH - (gasAfter - gasBefore) * Chem.R * T) / 1000, products: state.amounts };
            cache.set(id, out);
            return out;
        }
        Calorimeter.burn = burn;
        Devices.register({
            id: "calorimeter",
            name: "Bomb calorimeter",
            description: "Burns a sample in a sealed steel vessel of oxygen, sunk in water. How much the water warms up tells you how much energy was in the sample.",
            icon: '<path d="M4 7v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7M4 10.500c2.700 1.500 5.300-1.500 8 0s5.300 1.500 8 0"/><rect x="9" y="13" width="6" height="6" rx="2"/><path d="M12 13V3.500"/>',
            build(bench) {
                let id = "magnesium";
                let grams = fuels[id].grams;
                let litres = 2;
                /** Seconds since ignition, or null before it. */
                let since = null;
                let reported = false;
                Devices.heading(bench.controls, "Calorimeter");
                Devices.picker(bench.controls, "Sample", Object.entries(fuels).map(([k, f]) => [k, f.name]), id, (v) => {
                    id = v;
                    grams = fuels[id].grams;
                    mass.set(grams);
                    reset();
                });
                const mass = Devices.slider(bench.controls, "Sample mass", { min: 0.05, max: 5, value: grams, log: true, snap: [0.1, 0.5, 1, 2], format: (v) => `${Devices.fmt(v, 2)} g` }, (v) => {
                    grams = v;
                    reset();
                });
                Devices.slider(bench.controls, "Water around the bomb", { min: 0.5, max: 5, step: 0.1, value: litres, format: (v) => `${Devices.fixed(v, 1)} kg` }, (v) => {
                    litres = v;
                    reset();
                });
                const row = Devices.actions(bench.controls);
                Devices.button(row, "Ignite", () => {
                    since = 0;
                    reported = false;
                    bench.results.innerHTML = `<h2>Burning…</h2><p>Waiting for the water temperature to level off.</p>`;
                }, true);
                Devices.button(row, "Reset", reset);
                function reset() {
                    since = null;
                    reported = false;
                    const f = fuels[id];
                    bench.results.innerHTML = `
          <h2>Ready to burn ${Devices.fmt(grams, 2)} g of ${f.name.toLowerCase()}</h2>
          <p>The bomb is loaded with 50% more oxygen than the sample needs, and the water is at 25.00 °C. Press Ignite.</p>`;
                }
                reset();
                function rise() {
                    const f = fuels[id];
                    return (-burn(id).dU * 1000 * (grams / Devices.molarMass(f.atoms))) / (litres * WATER_J_PER_KG_K + BOMB_J_PER_K);
                }
                function report() {
                    reported = true;
                    const f = fuels[id];
                    const b = burn(id);
                    const moles = grams / Devices.molarMass(f.atoms);
                    const heat = -b.dU * moles;
                    const total = b.products.reduce((n, a) => n + a.moles, 0);
                    const rows = b.products
                        .filter((a) => a.moles / total > 1e-4)
                        .map((a) => {
                        const d = Names.describe(a.species);
                        return `<tr><th scope="row">${d.name ? `${d.name}<small>${d.formula}</small>` : d.formula}</th><td>${d.phase}</td><td>${Devices.fmt(a.moles * moles * Devices.molarMass(a.species.atoms))} g</td></tr>`;
                    })
                        .join("");
                    bench.results.innerHTML = `
          <h2>The water warmed by ${Devices.fmt(rise())} °C</h2>
          <dl>
            <dt>Heat released</dt><dd>${Devices.fmt(heat)} kJ</dd>
            <dt>Per gram of sample</dt><dd>${Devices.fmt(heat / grams)} kJ/g</dd>
            <dt>Per mole, sealed (ΔU)</dt><dd>${Devices.fixed(b.dU, 1)} kJ/mol</dd>
            <dt>Per mole, in open air (ΔH)</dt><dd>${Devices.fixed(b.dH, 1)} kJ/mol</dd>
            <dt>Reference table value (ΔH)</dt><dd>${Devices.fixed(f.textbook, 1)} kJ/mol</dd>
          </dl>
          <div class="scroll"><table>
            <thead><tr><th scope="col">Left in the bomb</th><th scope="col">State</th><th scope="col">Amount</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <p class="note">The heat is calculated from NASA's data, assuming the sample burns completely and everything cools back to 25 °C. The temperature rise includes ${BOMB_J_PER_K} J/°C for the steel vessel and stirrer. Leftover oxygen is listed with the products.</p>`;
                }
                bench.onFrame((g, w, h, dt, t) => {
                    if (since !== null)
                        since += dt * (Devices.still.matches ? 4 : 1);
                    const SETTLE = 7;
                    const lag = since === null ? 0 : Math.max(since - 0.7, 0);
                    const progress = since === null ? 0 : since >= SETTLE ? 1 : (1 - Math.exp(-lag / 1.25)) / (1 - Math.exp(-(SETTLE - 0.7) / 1.25));
                    if (since !== null && since >= SETTLE && !reported)
                        report();
                    const dT = since === null ? 0 : rise() * progress;
                    const clock = Devices.still.matches ? 0 : t;
                    const s = Math.min(h / 330, w / 390);
                    const cx = w / 2 - 30 * s, cy = h / 2 + 14 * s;
                    const tw = 250 * s, th = 245 * s;
                    const x = cx - tw / 2, y = cy - th / 2;
                    // jacket and water
                    Devices.roundRect(g, x - 16 * s, y - 6 * s, tw + 32 * s, th + 22 * s, 18 * s);
                    g.fillStyle = "#1b2a36";
                    g.fill();
                    g.strokeStyle = "rgba(255, 255, 255, 0.14)";
                    g.stroke();
                    const level = y + 40 * s;
                    const warm = Math.min(dT / 8, 1);
                    g.beginPath();
                    g.moveTo(x, y + th);
                    g.lineTo(x, level);
                    for (let px = 0; px <= tw; px += 8)
                        g.lineTo(x + px, level + Math.sin(px / 24 + clock * 2.4) * 3 * s);
                    g.lineTo(x + tw, y + th);
                    g.closePath();
                    g.fillStyle = Devices.css(Devices.blend([43, 111, 158], [196, 92, 60], warm), 0.6);
                    g.fill();
                    // stirrer
                    g.strokeStyle = "#9fb0bc";
                    g.lineWidth = 3 * s;
                    const sx = x + 34 * s, sy = y + th - 40 * s;
                    g.beginPath();
                    g.moveTo(sx, y - 2 * s);
                    g.lineTo(sx, sy);
                    const blade = 22 * s * Math.abs(Math.cos(clock * (since !== null ? 7 : 3))) + 4 * s;
                    g.moveTo(sx - blade, sy);
                    g.lineTo(sx + blade, sy);
                    g.stroke();
                    // the bomb
                    const bw = 104 * s, bh = 150 * s;
                    const bx = cx - bw / 2, by = y + th - bh - 22 * s;
                    Devices.roundRect(g, bx, by, bw, bh, 26 * s);
                    const steel = g.createLinearGradient(bx, 0, bx + bw, 0);
                    steel.addColorStop(0, "#66747f");
                    steel.addColorStop(0.4, "#b9c5cd");
                    steel.addColorStop(1, "#4d5a64");
                    g.fillStyle = steel;
                    g.fill();
                    Devices.roundRect(g, bx + 14 * s, by + 34 * s, bw - 28 * s, bh - 54 * s, 16 * s);
                    g.fillStyle = "#0a1016";
                    g.fill();
                    g.fillStyle = "#8796a1";
                    g.fillRect(cx - 24 * s, by - 16 * s, 48 * s, 20 * s);
                    // fuse and crucible
                    const pan = by + bh - 42 * s;
                    g.strokeStyle = since !== null && since < 1.2 ? "#ffd27a" : "#7b8a95";
                    g.lineWidth = 1.5 * s;
                    g.beginPath();
                    g.moveTo(cx - 18 * s, by + 38 * s);
                    g.lineTo(cx - 18 * s, pan - 22 * s);
                    g.lineTo(cx, pan - 8 * s);
                    g.lineTo(cx + 18 * s, pan - 22 * s);
                    g.lineTo(cx + 18 * s, by + 38 * s);
                    g.stroke();
                    g.fillStyle = "#c9b59a";
                    Devices.roundRect(g, cx - 26 * s, pan, 52 * s, 14 * s, 6 * s);
                    g.fill();
                    const burning = since !== null && since > 0.35 && since < 2.6;
                    if (since === null || since < 1.6) {
                        g.fillStyle = "#e7ecef";
                        Devices.roundRect(g, cx - 16 * s, pan - 9 * s, 32 * s, 10 * s, 4 * s);
                        g.fill();
                    }
                    if (burning) {
                        const k = Math.sin(((since - 0.35) / 2.25) * Math.PI);
                        const r = 66 * s * (0.55 + k * 0.7);
                        const fire = g.createRadialGradient(cx, pan - 14 * s, 0, cx, pan - 14 * s, r);
                        fire.addColorStop(0, `rgba(255, 246, 214, ${0.95 * k})`);
                        fire.addColorStop(0.35, `rgba(255, 164, 60, ${0.75 * k})`);
                        fire.addColorStop(1, "rgba(255, 90, 20, 0)");
                        g.fillStyle = fire;
                        g.beginPath();
                        g.arc(cx, pan - 14 * s, r, 0, Math.PI * 2);
                        g.fill();
                    }
                    // thermometer
                    const mx = x + tw + 56 * s, my = y + 6 * s, mh = th - 46 * s;
                    Devices.roundRect(g, mx - 8 * s, my, 16 * s, mh, 8 * s);
                    g.fillStyle = "#e9eef2";
                    g.fill();
                    const top = Math.max(2, rise() * 1.15);
                    const fill = 0.08 + 0.84 * (dT / top);
                    g.fillStyle = "#e0442c";
                    Devices.roundRect(g, mx - 4 * s, my + mh - mh * fill, 8 * s, mh * fill, 4 * s);
                    g.fill();
                    g.beginPath();
                    g.arc(mx, my + mh + 12 * s, 19 * s, 0, Math.PI * 2);
                    g.fill();
                    g.strokeStyle = "#9fb0bc";
                    g.lineWidth = 2 * s;
                    g.beginPath();
                    g.moveTo(mx - 8 * s, my + 30 * s);
                    g.lineTo(x + tw - 24 * s, my + 30 * s);
                    g.lineTo(x + tw - 24 * s, y + th - 70 * s);
                    g.stroke();
                    bench.caption(`Water at ${Devices.fixed(25 + dT, 2)} °C`);
                });
            },
        });
    })(Calorimeter = Devices.Calorimeter || (Devices.Calorimeter = {}));
})(Devices || (Devices = {}));
