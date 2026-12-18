"use strict";
/** Electrolysis. Minimum voltages come from Gibbs energies, product amounts from Faraday's laws. */
var Devices;
(function (Devices) {
    var Electrolysis;
    (function (Electrolysis) {
        const F = 96485.33212;
        const cells = {
            water: {
                name: "Water, 25 °C", kelvin: 298.15, electrons: 4,
                takes: [{ species: "H2O(L)", moles: 2, formula: "H₂O" }],
                cathode: { species: "H2", moles: 2, formula: "H₂" }, anode: { species: "O2", moles: 1, formula: "O₂" },
                equation: "2 H₂O(l) → 2 H₂(g) + O₂(g)", does: "Splitting water into hydrogen and oxygen", volts: 2, liquid: "#2d6f9e",
            },
            steam: {
                name: "Steam, 800 °C", kelvin: 1073.15, electrons: 4,
                takes: [{ species: "H2O", moles: 2, formula: "H₂O" }],
                cathode: { species: "H2", moles: 2, formula: "H₂" }, anode: { species: "O2", moles: 1, formula: "O₂" },
                equation: "2 H₂O(g) → 2 H₂(g) + O₂(g)", does: "Splitting steam into hydrogen and oxygen", volts: 1.3, liquid: "#52687a",
            },
            salt: {
                name: "Molten table salt, 850 °C", kelvin: 1123.15, electrons: 2,
                takes: [{ species: "NaCL(L)", moles: 2, formula: "NaCl" }],
                cathode: { species: "Na(L)", moles: 2, formula: "Na" }, anode: { species: "CL2", moles: 1, formula: "Cl₂" },
                equation: "2 NaCl(l) → 2 Na(l) + Cl₂(g)", does: "Splitting salt into sodium and chlorine", volts: 4.5, liquid: "#b8642a", metal: "floats",
            },
            lithium: {
                name: "Molten lithium chloride, 650 °C", kelvin: 923.15, electrons: 2,
                takes: [{ species: "LiCL(L)", moles: 2, formula: "LiCl" }],
                cathode: { species: "Li(L)", moles: 2, formula: "Li" }, anode: { species: "CL2", moles: 1, formula: "Cl₂" },
                equation: "2 LiCl(l) → 2 Li(l) + Cl₂(g)", does: "Splitting lithium chloride into lithium and chlorine", volts: 5, liquid: "#9c4f25", metal: "floats",
            },
            magnesium: {
                name: "Molten magnesium chloride, 750 °C", kelvin: 1023.15, electrons: 2,
                takes: [{ species: "MgCL2(L)", moles: 1, formula: "MgCl₂" }],
                cathode: { species: "Mg(L)", moles: 1, formula: "Mg" }, anode: { species: "CL2", moles: 1, formula: "Cl₂" },
                equation: "MgCl₂(l) → Mg(l) + Cl₂(g)", does: "Splitting magnesium chloride into magnesium and chlorine", volts: 3.6, liquid: "#a9582a", metal: "floats",
            },
            alumina: {
                name: "Alumina, inert anode, 960 °C", kelvin: 1233.15, electrons: 12,
                takes: [{ species: "AL2O3(a)", moles: 2, formula: "Al₂O₃" }],
                cathode: { species: "AL(L)", moles: 4, formula: "Al" }, anode: { species: "O2", moles: 3, formula: "O₂" },
                equation: "2 Al₂O₃(s) → 4 Al(l) + 3 O₂(g)", does: "Splitting alumina into aluminum and oxygen", volts: 3.2, liquid: "#c2702c", metal: "sinks",
            },
            hall: {
                name: "Alumina, carbon anode (Hall–Héroult), 960 °C", kelvin: 1233.15, electrons: 12,
                takes: [{ species: "AL2O3(a)", moles: 2, formula: "Al₂O₃" }, { species: "C(gr)", moles: 3, formula: "C" }],
                cathode: { species: "AL(L)", moles: 4, formula: "Al" }, anode: { species: "CO2", moles: 3, formula: "CO₂" },
                equation: "2 Al₂O₃(s) + 3 C(s) → 4 Al(l) + 3 CO₂(g)", does: "Making aluminum the way smelters do", volts: 4.2, liquid: "#c2702c", metal: "sinks",
            },
        };
        /** Minimum voltage (ΔG/nF) and thermoneutral voltage (ΔH/nF) for a cell. */
        function voltages(id) {
            const c = cells[id];
            let H = 0, G = 0;
            const add = (p, sign) => {
                const q = Chem.properties(Devices.species(p.species), c.kelvin);
                H += sign * p.moles * q.h;
                G += sign * p.moles * (q.h - c.kelvin * q.s);
            };
            for (const p of c.takes)
                add(p, -1);
            add(c.cathode, 1);
            add(c.anode, 1);
            return { minimum: G / (c.electrons * F), thermoneutral: H / (c.electrons * F) };
        }
        Electrolysis.voltages = voltages;
        const times = { minute: 60, hour: 3600, day: 86400 };
        const spanWords = { minute: "one minute", hour: "one hour", day: "one day" };
        Devices.register({
            id: "electrolysis",
            name: "Electrolysis cell",
            description: "Pushes electricity through a compound to pull it apart into its elements. Below a certain voltage, nothing happens at all.",
            icon: '<path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M4 12h16M8.500 17V3.500M15.500 17V3.500M6.500 6h4M13.500 6h4M15.500 4v4"/>',
            build(bench) {
                let id = "water";
                let volts = cells[id].volts;
                let amps = 10;
                let span = "hour";
                let limits = voltages(id);
                Devices.heading(bench.controls, "Cell");
                Devices.picker(bench.controls, "What's in it", Object.entries(cells).map(([k, c]) => [k, c.name]), id, (v) => {
                    id = v;
                    limits = voltages(id);
                    volts = cells[id].volts;
                    voltage.set(volts);
                    render();
                });
                const voltage = Devices.slider(bench.controls, "Voltage", { min: 0, max: 8, step: 0.01, value: volts, format: (v) => `${Devices.fixed(v, 2)} V` }, (v) => {
                    volts = v;
                    render();
                });
                Devices.slider(bench.controls, "Current", { min: 0.1, max: 1000, value: amps, log: true, snap: [1, 10, 100], format: (v) => `${Devices.fmt(v, 2)} A` }, (v) => {
                    amps = v;
                    render();
                });
                Devices.choices(bench.controls, "Run it for", [["minute", "1 minute"], ["hour", "1 hour"], ["day", "1 day"]], span, (v) => {
                    span = v;
                    render();
                });
                function render() {
                    const c = cells[id];
                    const running = volts > limits.minimum;
                    const seconds = times[span];
                    const turns = running ? (amps * seconds) / (c.electrons * F) : 0;
                    const kWh = running ? (volts * amps * seconds) / 3.6e6 : 0;
                    const row = (where, p) => {
                        const s = Devices.species(p.species);
                        const moles = p.moles * turns;
                        const litres = s.gas ? `${Devices.fmt((moles * Chem.R * 298.15) / 101.325)} L` : "";
                        return `<tr><th scope="row">${p.formula}<small>${where}</small></th><td>${Devices.fmt(moles * Devices.molarMass(s.atoms))} g</td><td>${litres}</td></tr>`;
                    };
                    let explain;
                    if (!running)
                        explain = `${Devices.fixed(volts, 2)} V isn't enough energy per electron to break the bonds, so essentially no current flows. Turn the voltage up past ${Devices.fixed(limits.minimum, 2)} V.`;
                    else if (volts < limits.thermoneutral)
                        explain = "Enough voltage to run, but not enough to cover all the energy the reaction needs. The cell makes up the rest by drawing heat from its surroundings, so it cools down unless you heat it.";
                    else
                        explain = `Enough voltage to run without outside heat.${volts > limits.thermoneutral * 1.02 ? ` The extra above ${Devices.fixed(limits.thermoneutral, 2)} V comes out as heat in the cell.` : ""}`;
                    bench.results.innerHTML = `
          <h2>${running ? c.does : `Nothing happens below ${Devices.fixed(limits.minimum, 2)} V`}</h2>
          <p class="equation">${c.equation}</p>
          <p>${explain}</p>
          <dl>
            <dt>Minimum voltage (ΔG ÷ nF)</dt><dd>${Devices.fixed(limits.minimum, 2)} V</dd>
            <dt>No outside heat needed above (ΔH ÷ nF)</dt><dd>${Devices.fixed(limits.thermoneutral, 2)} V</dd>
            ${running ? `<dt>Electricity used in ${spanWords[span]}</dt><dd>${Devices.fmt(kWh)} kWh</dd>` : ""}
          </dl>
          ${running ? `<div class="scroll"><table>
            <thead><tr><th scope="col">After ${spanWords[span]}, you have</th><th scope="col">Mass</th><th scope="col">Volume at 25 °C</th></tr></thead>
            <tbody>${row("cathode, −", c.cathode)}${row("anode, +", c.anode)}</tbody>
          </table></div>` : ""}
          <p class="note">Voltages are calculated from NASA's data with pure reactants and products at 1 atmosphere. Amounts assume every electron does the intended job. A real cell needs extra voltage for its electrodes and resistance.</p>`;
                }
                render();
                bench.onFrame((g, w, h, _dt, now) => {
                    const c = cells[id];
                    const running = volts > limits.minimum;
                    const t = Devices.still.matches ? 0 : now;
                    const s = Math.min(h / 320, w / 380);
                    const cx = w / 2;
                    const vw = Math.min(w - 40, 460 * s), vh = h * 0.6;
                    const x = cx - vw / 2, y = h - vh - 38 * s;
                    const surface = y + vh * 0.16;
                    const ex = [x + vw * 0.27, x + vw * 0.73];
                    const eTop = y - 22 * s, eBottom = y + vh * 0.84;
                    const hot = c.kelvin > 800;
                    // liquid
                    if (hot) {
                        const glow = g.createRadialGradient(cx, y + vh / 2, 0, cx, y + vh / 2, vw * 0.8);
                        glow.addColorStop(0, "rgba(255, 140, 50, 0.22)");
                        glow.addColorStop(1, "rgba(255, 140, 50, 0)");
                        g.fillStyle = glow;
                        g.fillRect(0, 0, w, h);
                    }
                    Devices.roundRect(g, x, surface, vw, y + vh - surface, 12);
                    g.fillStyle = Devices.css(Devices.hex(c.liquid), 0.55);
                    g.fill();
                    // ions
                    for (let i = 0; i < 26; i++) {
                        const positive = i % 2 === 0;
                        const speed = running ? 0.05 + 0.04 * Math.log10(amps * 10) : 0;
                        let u = ((i * 0.618) % 1 + t * speed * (positive ? -1 : 1) * (0.7 + (i % 3) * 0.2)) % 1;
                        if (u < 0)
                            u += 1;
                        const px = ex[0] + 16 * s + u * (ex[1] - ex[0] - 32 * s);
                        const py = surface + 18 * s + ((i * 0.377) % 1) * (eBottom - surface - 30 * s) + Math.sin(t * 2 + i) * 3;
                        g.beginPath();
                        g.arc(px, py, 7 * s, 0, Math.PI * 2);
                        g.fillStyle = positive ? "rgba(255, 122, 89, 0.85)" : "rgba(110, 190, 255, 0.85)";
                        g.fill();
                        g.fillStyle = "#0d1720";
                        g.fillRect(px - 3.5 * s, py - 0.9 * s, 7 * s, 1.8 * s);
                        if (positive)
                            g.fillRect(px - 0.9 * s, py - 3.5 * s, 1.8 * s, 7 * s);
                    }
                    // products
                    const rate = running ? Math.min(6 + 7 * Math.log10(amps * 10), 34) : 0;
                    const bubbles = (electrode, share, colour) => {
                        const n = Math.round(rate * share);
                        for (let i = 0; i < n; i++) {
                            const life = Devices.still.matches ? (i + 0.5) / n : (t * (0.35 + (i % 4) * 0.06) + i / n) % 1;
                            const from = surface + (eBottom - surface) * (0.35 + ((i * 0.41) % 0.65));
                            const py = from - (from - surface) * life;
                            const px = ex[electrode] + Math.sin(i * 5 + t * 3) * (12 + 12 * life) * s;
                            g.beginPath();
                            g.arc(px, py, (2.5 + 3 * life) * s, 0, Math.PI * 2);
                            g.fillStyle = colour;
                            g.fill();
                        }
                    };
                    const gasColour = c.anode.formula === "Cl₂" ? "rgba(206, 236, 110, 0.8)" : "rgba(225, 242, 255, 0.75)";
                    bubbles(1, c.anode.moles >= c.cathode.moles ? 1 : 0.6, gasColour);
                    if (!c.metal)
                        bubbles(0, 1, "rgba(225, 242, 255, 0.75)");
                    else if (running) {
                        g.fillStyle = "rgba(225, 232, 240, 0.95)";
                        if (c.metal === "sinks") {
                            Devices.roundRect(g, x + 8, y + vh - 20 * s, vw * 0.5, 14 * s, 7 * s);
                            g.fill();
                        }
                        else {
                            Devices.roundRect(g, x + 10, surface - 3 * s, vw * 0.4, 10 * s, 5 * s);
                            g.fill();
                        }
                        for (let i = 0; i < 7; i++) {
                            const life = Devices.still.matches ? (i + 0.5) / 7 : (t * 0.3 + i / 7) % 1;
                            const end = c.metal === "sinks" ? y + vh - 14 * s : surface + 4 * s;
                            const from = surface + (eBottom - surface) * 0.6;
                            g.beginPath();
                            g.arc(ex[0] + Math.sin(i * 3) * 16 * s, from + (end - from) * life, 4.5 * s, 0, Math.PI * 2);
                            g.fill();
                        }
                    }
                    // vessel and electrodes
                    g.strokeStyle = hot ? "#c9b59a" : "rgba(200, 225, 240, 0.75)";
                    g.lineWidth = 3;
                    g.lineJoin = "round";
                    g.beginPath();
                    g.moveTo(x, y);
                    g.lineTo(x, y + vh);
                    g.lineTo(x + vw, y + vh);
                    g.lineTo(x + vw, y);
                    g.stroke();
                    for (let i = 0; i < 2; i++) {
                        Devices.roundRect(g, ex[i] - 9 * s, eTop, 18 * s, eBottom - eTop, 5 * s);
                        g.fillStyle = i === 1 && id === "hall" ? "#2c343b" : "#98a6b1";
                        g.fill();
                        g.lineWidth = 1;
                        g.strokeStyle = "rgba(255, 255, 255, 0.35)";
                        g.stroke();
                    }
                    // power supply and wires
                    const bw = 128 * s, bh = 46 * s, by = Math.max(eTop - bh - 26 * s, 36);
                    const wire = [[ex[1], eTop], [ex[1], by + bh / 2], [cx + bw / 2, by + bh / 2], [cx - bw / 2, by + bh / 2], [ex[0], by + bh / 2], [ex[0], eTop]];
                    g.strokeStyle = "#c9772f";
                    g.lineWidth = 2.5;
                    g.beginPath();
                    wire.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
                    g.stroke();
                    if (running) {
                        let length = 0;
                        const lengths = wire.slice(1).map((p, i) => {
                            const d = Math.hypot(p[0] - wire[i][0], p[1] - wire[i][1]);
                            length += d;
                            return d;
                        });
                        g.fillStyle = "#ffe08a";
                        for (let k = 0; k < 14; k++) {
                            let d = (((k / 14 + t * 0.09) % 1) + 1) % 1 * length;
                            let i = 0;
                            while (i < lengths.length - 1 && d > lengths[i])
                                d -= lengths[i++];
                            const f = d / (lengths[i] || 1);
                            const a = wire[i], b = wire[i + 1];
                            const px = a[0] + (b[0] - a[0]) * f, py = a[1] + (b[1] - a[1]) * f;
                            if (Math.abs(px - cx) < bw / 2 && Math.abs(py - (by + bh / 2)) < bh / 2)
                                continue;
                            g.beginPath();
                            g.arc(px, py, 3.2 * s, 0, Math.PI * 2);
                            g.fill();
                        }
                    }
                    Devices.roundRect(g, cx - bw / 2, by, bw, bh, 9 * s);
                    g.fillStyle = "#1b2a36";
                    g.fill();
                    g.strokeStyle = "rgba(255, 255, 255, 0.3)";
                    g.lineWidth = 1;
                    g.stroke();
                    g.fillStyle = running ? "#7dffb0" : "#ff8f6b";
                    g.font = `600 ${Math.round(23 * s + 2)}px Bahnschrift, "DIN Alternate", system-ui, sans-serif`;
                    g.textAlign = "center";
                    g.textBaseline = "middle";
                    g.fillText(`${Devices.fixed(volts, 2)} V`, cx, by + bh / 2 + 1);
                    g.font = `${Math.round(11 * s + 2)}px system-ui, sans-serif`;
                    g.fillStyle = "#c2d0da";
                    g.fillText(`− cathode  ${c.cathode.formula}`, ex[0], y + vh + 20 * s);
                    g.fillText(`+ anode  ${c.anode.formula}`, ex[1], y + vh + 20 * s);
                    bench.caption(running ? `Running at ${Devices.fmt(amps, 2)} A` : "Not enough voltage");
                });
            },
        });
    })(Electrolysis = Devices.Electrolysis || (Devices.Electrolysis = {}));
})(Devices || (Devices = {}));
