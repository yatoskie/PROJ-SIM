"use strict";
/**
 * A furnace that draws a heating curve. Melting points come from NASA's phase data, and
 * the boiling point is solved: it's where the vapour pressure equals the chosen pressure.
 */
var Devices;
(function (Devices) {
    var Furnace;
    (function (Furnace) {
        const metal = { solid: "#9aa7b1", liquid: "#c9d3db", vapour: "#9fb4c4" };
        const samples = {
            water: { name: "Water", atoms: { H: 2, O: 1 }, phases: ["H2O(s)", "H2O(L)"], start: 233.15, solid: "#d4ecf8", liquid: "#4fa3e0", vapour: "#cfe6f5" },
            aluminium: { name: "Aluminum", atoms: { Al: 1 }, phases: ["AL(cr)", "AL(L)"], start: 298.15, ...metal },
            bromine: { name: "Bromine", atoms: { Br: 2 }, phases: ["Br2(cr)", "Br2(L)"], start: 223.15, solid: "#7a3b2b", liquid: "#8e2c17", vapour: "#e07030" },
            copper: { name: "Copper", atoms: { Cu: 1 }, phases: ["Cu(cr)", "Cu(L)"], start: 298.15, solid: "#c77b4a", liquid: "#e09058", vapour: "#8fc9b0" },
            iodine: { name: "Iodine", atoms: { I: 2 }, phases: ["I2(cr)", "I2(L)"], start: 298.15, solid: "#4a3b5e", liquid: "#5b2a66", vapour: "#b055e8" },
            iron: { name: "Iron", atoms: { Fe: 1 }, phases: ["Fe(a)", "Fe(c)", "Fe(d)", "Fe(L)"], start: 298.15, ...metal },
            lead: { name: "Lead", atoms: { Pb: 1 }, phases: ["Pb(cr)", "Pb(L)"], start: 298.15, solid: "#77808c", liquid: "#aab3be", vapour: "#9fb4c4" },
            lithium: { name: "Lithium", atoms: { Li: 1 }, phases: ["Li(cr)", "Li(L)"], start: 298.15, ...metal },
            magnesium: { name: "Magnesium", atoms: { Mg: 1 }, phases: ["Mg(cr)", "Mg(L)"], start: 298.15, ...metal },
            mercury: { name: "Mercury", atoms: { Hg: 1 }, phases: ["Hg(cr)", "Hg(L)"], start: 203.15, ...metal },
            nickel: { name: "Nickel", atoms: { Ni: 1 }, phases: ["Ni(cr)", "Ni(L)"], start: 298.15, ...metal },
            potassium: { name: "Potassium", atoms: { K: 1 }, phases: ["K(cr)", "K(L)"], start: 298.15, ...metal },
            silicon: { name: "Silicon", atoms: { Si: 1 }, phases: ["Si(cr)", "Si(L)"], start: 298.15, solid: "#5d6b80", liquid: "#b9c4d0", vapour: "#9fb4c4" },
            sodium: { name: "Sodium", atoms: { Na: 1 }, phases: ["Na(cr)", "Na(L)"], start: 298.15, ...metal },
            salt: { name: "Table salt", atoms: { Na: 1, Cl: 1 }, phases: ["NaCL(s)", "NaCL(L)"], start: 298.15, solid: "#f1f1ec", liquid: "#f7d9a8", vapour: "#e8dcc8" },
            titanium: { name: "Titanium", atoms: { Ti: 1 }, phases: ["Ti(a)", "Ti(b)", "Ti(L)"], start: 298.15, ...metal },
            zinc: { name: "Zinc", atoms: { Zn: 1 }, phases: ["Zn(cr)", "Zn(L)"], start: 298.15, ...metal },
        };
        const gibbs = (s, T) => {
            const p = Chem.properties(s, T);
            return p.h - T * p.s;
        };
        /** Every gas-phase species made of whole copies of the formula, e.g. Na and Na2 for sodium. */
        function vapourSpecies(atoms) {
            const keys = Object.keys(atoms);
            const out = [];
            for (const s of Chem.species) {
                if (!s.gas || Object.keys(s.atoms).length !== keys.length)
                    continue;
                const units = (s.atoms[keys[0]] ?? 0) / atoms[keys[0]];
                if (units < 1 || !Number.isInteger(units))
                    continue;
                if (keys.every((k) => s.atoms[k] === atoms[k] * units))
                    out.push({ s, units });
            }
            return out;
        }
        function curve(id, P) {
            const sample = samples[id];
            const phases = sample.phases.map(Devices.species);
            const tops = phases.map((s) => s.record.r[s.record.r.length - 1]);
            const gases = vapourSpecies(sample.atoms);
            const P0 = 101325;
            const R = Chem.R;
            const kind = (i) => (phases[i].name.includes("(L)") ? "liquid" : "solid");
            const phaseAt = (T) => {
                const i = tops.findIndex((top) => T < top);
                return i < 0 ? phases.length - 1 : i;
            };
            const muCondensed = (T) => gibbs(phases[phaseAt(T)], T);
            const vapourPressure = (T) => {
                const mu = muCondensed(T);
                return gases.reduce((p, { s, units }) => p + P0 * Math.exp((units * mu - gibbs(s, T)) / (R * T)), 0);
            };
            /** Enthalpy per mole of formula for the vapour at T and P, with Na/Na2-type mixing included. */
            const vapourEnthalpy = (T) => {
                const G = gases.map(({ s }) => gibbs(s, T));
                const pressures = (mu) => gases.map(({ units }, i) => P0 * Math.exp((units * mu - G[i]) / (R * T)));
                let lo = -5e6, hi = 5e6;
                for (let i = 0; i < 90; i++) {
                    const mid = (lo + hi) / 2;
                    if (pressures(mid).reduce((a, b) => a + b, 0) > P)
                        hi = mid;
                    else
                        lo = mid;
                }
                const p = pressures(lo);
                let h = 0, units = 0;
                gases.forEach(({ s, units: k }, i) => {
                    h += p[i] * Chem.properties(s, T).h;
                    units += p[i] * k;
                });
                return h / units;
            };
            // At very low pressures some samples would already be gas at the usual starting point.
            let T0 = sample.start;
            while (T0 > Chem.T_MIN && vapourPressure(T0) >= P)
                T0 = Math.max(T0 - 10, Chem.T_MIN);
            if (vapourPressure(T0) >= P) {
                const points = Array.from({ length: 25 }, (_, i) => {
                    const at = T0 + (150 * i) / 24;
                    return { T: at, H: vapourEnthalpy(at) };
                });
                return { segments: [{ label: "Warm the gas", change: false, from: "gas", to: "gas", points }], melts: null, boils: null, sublimes: false, T0, T1: T0 + 150, H0: points[0].H, H1: points[24].H };
            }
            const limit = Math.min(tops[tops.length - 1], 6000);
            let boils = null;
            if (vapourPressure(limit) > P && vapourPressure(T0) < P) {
                let lo = T0, hi = limit;
                for (let i = 0; i < 60; i++) {
                    const mid = (lo + hi) / 2;
                    if (vapourPressure(mid) > P)
                        hi = mid;
                    else
                        lo = mid;
                }
                boils = (lo + hi) / 2;
            }
            const stop = boils ?? limit;
            const segments = [];
            const sample_ = (s, a, b) => Array.from({ length: 25 }, (_, i) => {
                const T = a + ((b - a) * i) / 24;
                return { T, H: Chem.properties(s, T).h };
            });
            let melts = null;
            let T = T0;
            for (let i = phaseAt(T0); i < phases.length; i++) {
                const end = Math.min(tops[i], stop);
                const here = kind(i);
                if (end > T) {
                    segments.push({ label: `Warm the ${here}`, change: false, from: here, to: here, points: sample_(phases[i], T, end) });
                    T = end;
                }
                if (T >= stop || i === phases.length - 1)
                    break;
                const next = kind(i + 1);
                const melting = here === "solid" && next === "liquid";
                if (melting)
                    melts = T;
                segments.push({
                    label: melting ? "Melt it" : "Change its crystal structure", change: true, from: here, to: next,
                    points: [{ T, H: Chem.properties(phases[i], T).h }, { T, H: Chem.properties(phases[i + 1], T).h }],
                });
            }
            let sublimes = false;
            let T1 = T;
            if (boils !== null) {
                const from = kind(phaseAt(boils - 1e-6));
                sublimes = from === "solid";
                T1 = Math.min(boils + Math.max(120, boils * 0.1), 6000);
                segments.push({
                    label: sublimes ? "Sublime it, solid straight to gas" : "Boil it", change: true, from, to: "gas",
                    points: [{ T: boils, H: Chem.properties(phases[phaseAt(boils - 1e-6)], boils).h }, { T: boils, H: vapourEnthalpy(boils) }],
                });
                segments.push({
                    label: "Warm the gas", change: false, from: "gas", to: "gas",
                    points: Array.from({ length: 25 }, (_, i) => {
                        const at = boils + ((T1 - boils) * i) / 24;
                        return { T: at, H: vapourEnthalpy(at) };
                    }),
                });
            }
            const first = segments[0].points[0];
            const lastSegment = segments[segments.length - 1];
            return { segments, melts, boils, sublimes, T0, T1, H0: first.H, H1: lastSegment.points[lastSegment.points.length - 1].H };
        }
        Furnace.curve = curve;
        function glowColour(T) {
            if (T < 800)
                return null;
            const t = Math.min(T, 6600) / 100;
            const green = Math.min(Math.max(99.47 * Math.log(t) - 161.12, 0), 255);
            const blue = t <= 19 ? 0 : Math.min(Math.max(138.52 * Math.log(t - 10) - 305.04, 0), 255);
            return [255, Math.round(green), Math.round(blue)];
        }
        Devices.register({
            id: "furnace",
            name: "Furnace",
            description: "Heats a sample at a steady rate and records its temperature, so you can watch it melt and boil. Change the pressure and the boiling point moves.",
            icon: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 9h8l-1.200 8H9.200zM6 7.500h.01M18 7.500h.01M6 12h.01M18 12h.01M6 16.500h.01M18 16.500h.01"/>',
            build(bench) {
                let id = "water";
                let grams = 100;
                let watts = 1000;
                let kPa = 101.325;
                let data = curve(id, kPa * 1000);
                let progress = 0;
                let running = false;
                Devices.heading(bench.controls, "Furnace");
                Devices.picker(bench.controls, "Sample", Object.entries(samples).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, s]) => [k, s.name]), id, (v) => {
                    id = v;
                    recompute();
                });
                Devices.slider(bench.controls, "Mass", { min: 1, max: 10000, value: grams, log: true, snap: [10, 100, 1000], format: (v) => (v >= 1000 ? `${Devices.fmt(v / 1000, 2)} kg` : `${Devices.fmt(v, 2)} g`) }, (v) => {
                    grams = v;
                    render();
                });
                Devices.slider(bench.controls, "Heater power", { min: 10, max: 100000, value: watts, log: true, snap: [100, 1000, 10000], format: (v) => (v >= 1000 ? `${Devices.fmt(v / 1000, 2)} kW` : `${Devices.fmt(v, 2)} W`) }, (v) => {
                    watts = v;
                    render();
                });
                Devices.slider(bench.controls, "Pressure", { min: 0.1, max: 1000, value: kPa, log: true, snap: [101.325], format: (v) => (v === 101.325 ? "101.3 kPa (sea level)" : `${Devices.fmt(v, 2)} kPa`) }, (v) => {
                    kPa = v;
                    recompute();
                });
                const row = Devices.actions(bench.controls);
                const go = Devices.button(row, "Start heating", () => {
                    if (progress >= 1)
                        progress = 0;
                    running = !running;
                    label();
                }, true);
                Devices.button(row, "Reset", () => {
                    running = false;
                    progress = 0;
                    label();
                });
                function label() {
                    go.textContent = running ? "Pause" : progress > 0 && progress < 1 ? "Resume" : "Start heating";
                }
                function recompute() {
                    data = curve(id, kPa * 1000);
                    running = false;
                    progress = 0;
                    label();
                    render();
                }
                const moles = () => grams / Devices.molarMass(samples[id].atoms);
                function render() {
                    const name = samples[id].name;
                    const n = moles();
                    const pressure = kPa === 101.325 ? "at sea-level pressure" : `at ${Devices.fmt(kPa, 2)} kPa`;
                    let title;
                    if (data.sublimes)
                        title = `${name} goes straight from solid to gas at ${Devices.celsius(data.boils)} ${pressure}`;
                    else if (data.melts !== null && data.boils !== null)
                        title = `${name} melts at ${Devices.celsius(data.melts)} and boils at ${Devices.celsius(data.boils)} ${pressure}`;
                    else if (data.boils !== null)
                        title = `${name} boils at ${Devices.celsius(data.boils)} ${pressure}`;
                    else if (data.segments[0].from === "gas")
                        title = `${name} is already a gas at ${Devices.celsius(data.T0)} ${pressure}`;
                    else
                        title = `${name}${data.melts !== null ? ` melts at ${Devices.celsius(data.melts)} and` : ""} doesn't boil within the range of the data`;
                    const rows = data.segments
                        .map((s) => {
                        const a = s.points[0], b = s.points[s.points.length - 1];
                        const joules = (b.H - a.H) * n;
                        const where = s.change ? Devices.celsius(a.T) : `${Devices.celsius(a.T)} to ${Devices.celsius(b.T)}`;
                        return `<tr><th scope="row">${s.label}</th><td>${where}</td><td>${Devices.fmt(joules / 1000)} kJ</td><td>${Devices.duration(joules / watts)}</td></tr>`;
                    })
                        .join("");
                    const total = (data.H1 - data.H0) * n;
                    bench.results.innerHTML = `
          <h2>${title}</h2>
          <div class="scroll"><table>
            <thead><tr><th scope="col">Step</th><th scope="col">Temperature</th><th scope="col">Heat</th><th scope="col">Time</th></tr></thead>
            <tbody>${rows}<tr><th scope="row">All of it</th><td></td><td>${Devices.fmt(total / 1000)} kJ</td><td>${Devices.duration(total / watts)}</td></tr></tbody>
          </table></div>
          <p class="note">The flat parts of the graph are where the heat goes into breaking the bonds between particles, so the temperature waits. Times assume no heat escapes. Calculated from NASA's thermodynamic data; melting points are fixed at their sea-level values, and boiling points move with pressure.</p>`;
                }
                render();
                function stateAt(Q) {
                    const H = data.H0 + Q * (data.H1 - data.H0);
                    for (const segment of data.segments) {
                        const pts = segment.points;
                        const a = pts[0], b = pts[pts.length - 1];
                        if (H <= b.H || segment === data.segments[data.segments.length - 1]) {
                            const f = Math.min(Math.max((H - a.H) / (b.H - a.H || 1), 0), 1);
                            if (segment.change)
                                return { T: a.T, segment, f };
                            for (let i = 1; i < pts.length; i++) {
                                const p = pts[i - 1], q = pts[i];
                                if (H <= q.H || i === pts.length - 1)
                                    return { T: p.T + (q.T - p.T) * Math.min(Math.max((H - p.H) / (q.H - p.H || 1), 0), 1), segment, f };
                            }
                        }
                    }
                    return { T: data.T0, segment: data.segments[0], f: 0 };
                }
                function drawFurnace(g, x, y, w, h, t) {
                    const sample = samples[id];
                    const now = stateAt(progress);
                    const glow = glowColour(now.T);
                    Devices.roundRect(g, x, y, w, h, 14);
                    g.fillStyle = "#17242f";
                    g.fill();
                    g.strokeStyle = "rgba(255, 255, 255, 0.12)";
                    g.stroke();
                    if (glow) {
                        const rg = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.7);
                        rg.addColorStop(0, Devices.css(glow, Math.min((now.T - 800) / 3000, 0.55)));
                        rg.addColorStop(1, Devices.css(glow, 0));
                        g.fillStyle = rg;
                        g.fill();
                    }
                    // heating coils
                    const coil = glow ?? (running ? [200, 70, 30] : [74, 92, 106]);
                    g.strokeStyle = Devices.css(coil);
                    g.lineWidth = 3;
                    for (const side of [0.11, 0.89]) {
                        g.beginPath();
                        for (let i = 0; i <= 8; i++) {
                            const px = x + w * side + (i % 2 ? 7 : -7);
                            const py = y + h * (0.16 + (0.68 * i) / 8);
                            if (i)
                                g.lineTo(px, py);
                            else
                                g.moveTo(px, py);
                        }
                        g.stroke();
                    }
                    g.lineWidth = 1;
                    // crucible and what's in it
                    const cw = w * 0.5, ch = h * 0.5;
                    const cx = x + (w - cw) / 2, cy = y + h * 0.36;
                    const floor = cy + ch;
                    const phase = now.segment.from, to = now.segment.to;
                    let solid = 0, liquid = 0, gas = 0;
                    const add = (p, amount) => {
                        if (p === "solid")
                            solid += amount;
                        else if (p === "liquid")
                            liquid += amount;
                        else
                            gas += amount;
                    };
                    if (now.segment.change) {
                        add(phase, 1 - now.f);
                        add(to, now.f);
                    }
                    else
                        add(phase, 1);
                    const full = ch * 0.62;
                    const liquidTop = floor - full * (liquid + solid);
                    if (liquid > 0.001) {
                        g.fillStyle = glow && now.T > 900 ? Devices.css(Devices.blend(Devices.hex(sample.liquid), glow, 0.6)) : sample.liquid;
                        g.beginPath();
                        g.moveTo(cx + 3, floor - 3);
                        g.lineTo(cx + 3, liquidTop);
                        for (let px = 0; px <= cw - 6; px += 6)
                            g.lineTo(cx + 3 + px, liquidTop + (Devices.still.matches ? 0 : Math.sin(px / 16 + t * 3) * 2));
                        g.lineTo(cx + cw - 3, floor - 3);
                        g.closePath();
                        g.fill();
                        if (now.segment.to === "gas" && now.segment.change && !Devices.still.matches) {
                            g.fillStyle = "rgba(255, 255, 255, 0.55)";
                            for (let i = 0; i < 16; i++) {
                                const life = (t * (0.7 + (i % 5) * 0.13) + i * 0.37) % 1;
                                const by = floor - 8 - life * Math.max(floor - liquidTop - 12, 0);
                                g.beginPath();
                                g.arc(cx + 12 + ((i * 53) % Math.max(cw - 24, 1)), by, 2 + life * 3, 0, Math.PI * 2);
                                g.fill();
                            }
                        }
                    }
                    if (solid > 0.001) {
                        const side = Math.min(cw * 0.72, full * 1.25) * Math.sqrt(solid);
                        const sh = full * Math.sqrt(solid);
                        Devices.roundRect(g, cx + (cw - side) / 2, floor - 4 - sh, side, sh, 6);
                        g.fillStyle = glow && now.T > 900 ? Devices.css(Devices.blend(Devices.hex(sample.solid), glow, 0.5)) : sample.solid;
                        g.fill();
                        g.strokeStyle = "rgba(0, 0, 0, 0.35)";
                        g.stroke();
                    }
                    if (gas > 0.001) {
                        const c = Devices.hex(sample.vapour);
                        for (let i = 0; i < 34; i++) {
                            const life = Devices.still.matches ? (i + 0.5) / 34 : (t * 0.22 + i * 0.173) % 1;
                            const px = x + w * 0.22 + ((i * 97) % Math.max(w * 0.56, 1)) + Math.sin(t + i) * 6;
                            const py = floor - 16 - life * (floor - y - 26);
                            g.fillStyle = Devices.css(c, gas * 0.7 * (1 - life * 0.75));
                            g.beginPath();
                            g.arc(px, py, 4 + life * 7, 0, Math.PI * 2);
                            g.fill();
                        }
                    }
                    g.strokeStyle = "#c9b59a";
                    g.lineWidth = 4;
                    g.lineJoin = "round";
                    g.beginPath();
                    g.moveTo(cx, cy);
                    g.lineTo(cx, floor);
                    g.lineTo(cx + cw, floor);
                    g.lineTo(cx + cw, cy);
                    g.stroke();
                    g.lineWidth = 1;
                }
                function drawPlot(g, x, y, w, h) {
                    const left = x + 50, right = x + w - 12, top = y + 22, bottom = y + h - 34;
                    const lo = data.T0, hi = data.T1 + (data.T1 - data.T0) * 0.08;
                    const px = (H) => left + ((H - data.H0) / (data.H1 - data.H0 || 1)) * (right - left);
                    const py = (T) => bottom - ((T - lo) / (hi - lo || 1)) * (bottom - top);
                    g.strokeStyle = "rgba(255, 255, 255, 0.25)";
                    g.beginPath();
                    g.moveTo(left, top);
                    g.lineTo(left, bottom);
                    g.lineTo(right, bottom);
                    g.stroke();
                    g.font = "11px system-ui, sans-serif";
                    g.fillStyle = "#8ea0ad";
                    g.textAlign = "right";
                    g.textBaseline = "middle";
                    g.fillText(Devices.celsius(lo), left - 6, bottom);
                    g.fillText(Devices.celsius(data.T1), left - 6, py(data.T1));
                    g.textAlign = "left";
                    g.textBaseline = "alphabetic";
                    g.fillText("Temperature", left - 40, top - 9);
                    g.fillText("0", left, bottom + 16);
                    g.textAlign = "right";
                    g.fillText(Devices.duration(((data.H1 - data.H0) * moles()) / watts), right, bottom + 16);
                    g.textAlign = "center";
                    if (w > 330)
                        g.fillText("time", (left + right) / 2, bottom + 16);
                    const trace = (upTo) => {
                        g.beginPath();
                        let started = false;
                        for (const s of data.segments) {
                            for (let i = 0; i < s.points.length; i++) {
                                let p = s.points[i];
                                let cut = false;
                                if (p.H > upTo) {
                                    const q = s.points[i - 1];
                                    if (q) {
                                        const f = (upTo - q.H) / (p.H - q.H);
                                        p = { T: q.T + (p.T - q.T) * f, H: upTo };
                                    }
                                    cut = true;
                                }
                                if (started)
                                    g.lineTo(px(p.H), py(p.T));
                                else {
                                    g.moveTo(px(p.H), py(p.T));
                                    started = true;
                                }
                                if (cut)
                                    return;
                            }
                        }
                    };
                    g.lineWidth = 2;
                    g.lineJoin = "round";
                    trace(Infinity);
                    g.strokeStyle = "rgba(160, 190, 210, 0.3)";
                    g.stroke();
                    const H = data.H0 + progress * (data.H1 - data.H0);
                    if (progress > 0) {
                        trace(H);
                        g.strokeStyle = "#ff7a45";
                        g.stroke();
                    }
                    g.lineWidth = 1;
                    const now = stateAt(progress);
                    g.fillStyle = "#ff7a45";
                    g.beginPath();
                    g.arc(px(H), py(now.T), 5, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "rgba(255, 255, 255, 0.8)";
                    for (const s of data.segments) {
                        if (!s.change || s.label.startsWith("Change"))
                            continue;
                        const a = s.points[0], b = s.points[1];
                        const text = `${s.to === "liquid" ? "melts" : data.sublimes ? "sublimes" : "boils"} ${Devices.celsius(a.T)}`;
                        const mid = (px(a.H) + px(b.H)) / 2;
                        const half = g.measureText(text).width / 2;
                        g.textAlign = "center";
                        g.fillText(text, Math.min(Math.max(mid, left + half), right - half), Math.max(py(a.T) - 9, top + 10));
                    }
                }
                bench.onFrame((g, w, h, dt, t) => {
                    if (running) {
                        progress = Math.min(progress + dt / (Devices.still.matches ? 6 : 24), 1);
                        if (progress >= 1) {
                            running = false;
                            label();
                        }
                    }
                    if (w >= 560) {
                        drawFurnace(g, 14, 44, w * 0.38, h - 58, t);
                        drawPlot(g, w * 0.38 + 22, 36, w * 0.62 - 30, h - 40);
                    }
                    else {
                        drawFurnace(g, 14, 42, w - 28, h * 0.42, t);
                        drawPlot(g, 8, h * 0.42 + 48, w - 14, h * 0.58 - 48);
                    }
                    const now = stateAt(progress);
                    const elapsed = (progress * (data.H1 - data.H0) * moles()) / watts;
                    const phase = now.segment.change ? (now.f < 0.5 ? now.segment.from : now.segment.to) : now.segment.from;
                    const doing = now.segment.change && progress > 0 && progress < 1
                        ? now.segment.to === "gas" ? (data.sublimes ? "subliming" : "boiling") : now.segment.to === "liquid" ? "melting" : "changing crystal structure"
                        : phase;
                    bench.caption(`${Devices.duration(elapsed)}   ${Devices.celsius(now.T)}   ${doing}`);
                });
            },
        });
    })(Furnace = Devices.Furnace || (Devices.Furnace = {}));
})(Devices || (Devices = {}));
