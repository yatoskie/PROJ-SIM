"use strict";
/** A mass spectrometer, using the natural isotope abundances in data/isotopes.js. */
var Devices;
(function (Devices) {
    var MassSpec;
    (function (MassSpec) {
        const ELECTRON = 0.00054858;
        const PAIRED = ["H", "N", "O", "F", "Cl", "Br", "I"];
        function peaks(symbol, molecule, charge) {
            const isotopes = ISOTOPE_DATA[symbol];
            const plus = charge === 1 ? "⁺" : "²⁺";
            if (!molecule) {
                return isotopes.map(([a, mass, pct]) => ({ mz: (mass - charge * ELECTRON) / charge, share: pct / 100, label: `${Devices.superscript(a)}${symbol}${plus}` }));
            }
            const groups = new Map();
            for (let i = 0; i < isotopes.length; i++) {
                for (let j = i; j < isotopes.length; j++) {
                    const [a1, m1, p1] = isotopes[i], [a2, m2, p2] = isotopes[j];
                    const share = (p1 / 100) * (p2 / 100) * (i === j ? 1 : 2);
                    const label = i === j ? `${Devices.superscript(a1)}${symbol}₂${plus}` : `${Devices.superscript(a1)}${symbol}${Devices.superscript(a2)}${symbol}${plus}`;
                    const g = groups.get(a1 + a2) ?? { mass: 0, share: 0, labels: [] };
                    g.mass += (m1 + m2) * share;
                    g.share += share;
                    g.labels.push(label);
                    groups.set(a1 + a2, g);
                }
            }
            return [...groups.values()]
                .map((g) => ({ mz: (g.mass / g.share - charge * ELECTRON) / charge, share: g.share, label: g.labels.join(" and ") }))
                .sort((x, y) => x.mz - y.mz);
        }
        MassSpec.peaks = peaks;
        const shortcuts = [
            { name: "Chlorine gas", symbol: "Cl", molecule: true },
            { name: "Bromine gas", symbol: "Br", molecule: true },
            { name: "Tin", symbol: "Sn", molecule: false },
            { name: "Lead", symbol: "Pb", molecule: false },
        ];
        const hue = (i) => `hsl(${(190 + i * 67) % 360} 82% 66%)`;
        Devices.register({
            id: "mass-spectrometer",
            name: "Mass spectrometer",
            description: "Weighs atoms. It gives them a charge, bends them with a magnet and counts where they land, so every isotope of an element shows up as its own peak.",
            icon: '<path d="M4 20V11a7 7 0 0 1 14 0v9M9 20v-9a2.500 2.500 0 0 1 5 0v9M2 20.500h20"/>',
            build(bench) {
                let symbol = "Cl";
                let molecule = true;
                let charge = 1;
                let list = peaks(symbol, molecule, charge);
                let ions = [];
                let owed = 0;
                Devices.heading(bench.controls, "Sample");
                const options = ELEMENT_DATA.filter((e) => ISOTOPE_DATA[e.s]).map((e) => [e.s, `${e.z}  ${e.name} (${e.s})`]);
                const select = Devices.picker(bench.controls, "Element", options, symbol, (v) => {
                    symbol = v;
                    molecule = false;
                    recompute();
                });
                const form = Devices.choices(bench.controls, "Measure it as", [["atoms", "Single atoms"], ["molecules", "Two-atom molecules"]], molecule ? "molecules" : "atoms", (v) => {
                    molecule = v === "molecules";
                    recompute();
                });
                Devices.choices(bench.controls, "Charge on each ion", [["1", "1+"], ["2", "2+"]], "1", (v) => {
                    charge = Number(v);
                    recompute();
                });
                const row = document.createElement("div");
                row.className = "ctl";
                row.innerHTML = `<span class="ctl-label">Good ones to try</span><div class="choices"></div>`;
                bench.controls.append(row);
                for (const s of shortcuts) {
                    Devices.button(row.querySelector(".choices"), s.name, () => {
                        symbol = s.symbol;
                        molecule = s.molecule;
                        select.value = symbol;
                        recompute();
                    });
                }
                function recompute() {
                    const canPair = PAIRED.includes(symbol);
                    if (!canPair)
                        molecule = false;
                    form.root.hidden = !canPair;
                    form.set(molecule ? "molecules" : "atoms");
                    list = peaks(symbol, molecule, charge);
                    ions = [];
                    render();
                }
                function render() {
                    const e = Devices.element(symbol);
                    const most = Math.max(...list.map((p) => p.share));
                    const what = molecule ? `${e.name} as ${symbol}₂` : e.name;
                    const rows = [...list]
                        .map((p) => `<tr><th scope="row">${Devices.fixed(p.mz, 3)}</th><td>${p.label}</td><td>${p.share * 100 < 0.001 ? "under 0.001%" : `${Devices.fmt(p.share * 100)}%`}</td><td>${p.share / most < 0.001 ? "under 0.1" : Devices.fmt((100 * p.share) / most)}</td></tr>`)
                        .join("");
                    let explain = "";
                    if (!molecule && charge === 1) {
                        const average = ISOTOPE_DATA[symbol].reduce((sum, [, mass, pct]) => sum + (mass * pct) / 100, 0);
                        explain = list.length === 1
                            ? `<p>${e.name} has only one natural isotope here, so you get a single peak.</p>`
                            : `<p>Average the peaks, weighted by how common each is, and you get ${Devices.fixed(average, 3)} u. The atomic weight on the periodic table is ${e.weight}. That average is where the number comes from.${Math.abs(average - e.weight) / e.weight > 0.003 ? ` It doesn't match exactly because ${e.name.toLowerCase()}'s isotope mix varies from one natural sample to another, so the table gives a typical value.` : ""}</p>`;
                    }
                    else if (symbol === "Cl" && molecule) {
                        explain = `<p>About three in four chlorine atoms are chlorine-35. Pair them up at random and you get 35+35, 35+37 and 37+37 in a ratio of roughly 9 : 6 : 1.</p>`;
                    }
                    else if (symbol === "Br" && molecule) {
                        explain = `<p>Bromine's two isotopes are almost equally common. Pair them up at random and the mixed molecule can form two ways, so the peaks come out close to 1 : 2 : 1.</p>`;
                    }
                    if (charge === 2)
                        explain += `<p>A spectrometer measures mass divided by charge. With two charges, every ion lands where something half as heavy would.</p>`;
                    bench.results.innerHTML = `
          <h2>${what}: ${list.length} ${list.length === 1 ? "peak" : "peaks"}</h2>
          ${explain}
          <div class="scroll"><table>
            <thead><tr><th scope="col">m/z</th><th scope="col">Ion</th><th scope="col">Share of ions</th><th scope="col">Peak height</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <p class="note">Masses and natural abundances are from the mendeleev database (IUPAC and AME values). Only whole, unbroken ions are shown; a real instrument also sees fragments. The gap between paths in the drawing is stretched so you can tell them apart.</p>`;
                }
                recompute();
                bench.onFrame((g, w, h, dt) => {
                    const wide = w >= 560;
                    const area = wide ? { x: 0, y: 40, w: w * 0.5, h: h - 40 } : { x: 0, y: 40, w, h: h * 0.48 - 30 };
                    const plot = wide ? { x: w * 0.5, y: 28, w: w * 0.5, h: h - 28 } : { x: 0, y: h * 0.48 + 10, w, h: h * 0.52 - 10 };
                    // flight paths
                    const base = area.y + area.h - 34;
                    const rMax = Math.min((area.w - 70) / 2, area.h - 62);
                    const rMin = rMax * 0.52;
                    const sx = area.x + (area.w - 2 * rMax) / 2;
                    const lo = Math.sqrt(list[0].mz), hi = Math.sqrt(list[list.length - 1].mz);
                    const radius = (mz) => (hi - lo < 1e-9 ? (rMin + rMax) / 2 : rMin + ((Math.sqrt(mz) - lo) / (hi - lo)) * (rMax - rMin));
                    g.beginPath();
                    g.arc(sx + rMax, base, rMax + 14, Math.PI, Math.PI * 2);
                    g.closePath();
                    g.fillStyle = "rgba(140, 175, 205, 0.09)";
                    g.fill();
                    g.fillStyle = "rgba(160, 190, 215, 0.35)";
                    g.font = "13px system-ui, sans-serif";
                    g.textAlign = "center";
                    g.textBaseline = "middle";
                    for (let gx = sx + 8; gx < sx + 2 * rMax; gx += 34) {
                        for (let gy = base - 16; gy > base - rMax; gy -= 34) {
                            if (Math.hypot(gx - sx - rMax, gy - base) < rMax)
                                g.fillText("×", gx, gy);
                        }
                    }
                    list.forEach((p, i) => {
                        const r = radius(p.mz);
                        g.beginPath();
                        g.arc(sx + r, base, r, Math.PI, Math.PI * 2);
                        g.strokeStyle = hue(i);
                        g.globalAlpha = 0.28;
                        g.stroke();
                        g.globalAlpha = 1;
                    });
                    g.fillStyle = "#8796a1";
                    g.fillRect(sx - 15, base, 30, 24);
                    g.fillStyle = "#c2d0da";
                    g.fillRect(sx + rMin * 2 - 12, base + 2, 2 * (rMax - rMin) + 24, 5);
                    g.font = "11px system-ui, sans-serif";
                    g.fillText("ion source", sx + 4, base + 31);
                    g.fillText("detector", sx + rMin + rMax, base + 19);
                    if (!Devices.still.matches) {
                        owed += dt * 46;
                        while (owed >= 1) {
                            owed -= 1;
                            let pick = Math.random(), index = 0;
                            while (index < list.length - 1 && pick > list[index].share)
                                pick -= list[index++].share;
                            ions.push({ peak: index, u: 0 });
                        }
                    }
                    ions = ions.filter((ion) => (ion.u += dt * 0.55) < 1);
                    for (const ion of ions) {
                        const p = list[ion.peak];
                        if (!p)
                            continue;
                        const r = radius(p.mz);
                        const a = Math.PI * (1 + ion.u);
                        g.beginPath();
                        g.arc(sx + r + r * Math.cos(a), base + r * Math.sin(a), 3.4, 0, Math.PI * 2);
                        g.fillStyle = hue(ion.peak);
                        g.fill();
                    }
                    // spectrum
                    const left = plot.x + 34, right = plot.x + plot.w - 20, top = plot.y + 34, bottom = plot.y + plot.h - 38;
                    const first = list[0].mz, last = list[list.length - 1].mz;
                    const pad = Math.max((last - first) * 0.18, 1.5 / charge);
                    const px = (mz) => left + ((mz - first + pad) / (last - first + 2 * pad)) * (right - left);
                    const most = Math.max(...list.map((p) => p.share));
                    g.strokeStyle = "rgba(255, 255, 255, 0.25)";
                    g.beginPath();
                    g.moveTo(left, top - 8);
                    g.lineTo(left, bottom);
                    g.lineTo(right, bottom);
                    g.stroke();
                    let free = -Infinity;
                    list.forEach((p, i) => {
                        const x = px(p.mz);
                        const bar = Math.max((p.share / most) * (bottom - top), 1.5);
                        g.fillStyle = hue(i);
                        g.fillRect(x - 3, bottom - bar, 6, bar);
                        if (x > free && p.share / most >= 0.01) {
                            const text = Devices.fixed(p.mz, p.mz < 10 ? 1 : 0);
                            const half = g.measureText(text).width / 2;
                            if (x - half > free || free === -Infinity) {
                                g.fillStyle = "#c2d0da";
                                g.fillText(text, x, bottom + 13);
                                free = x + half + 6;
                            }
                        }
                    });
                    g.fillStyle = "#8ea0ad";
                    g.fillText("m/z", (left + right) / 2, bottom + 29);
                    g.textAlign = "right";
                    g.fillText("100", left - 6, top);
                    g.fillText("0", left - 6, bottom);
                    bench.caption(`${Devices.element(symbol).name}${molecule ? ` (${symbol}₂)` : ""}, ${charge}+ ions`);
                });
            },
        });
    })(MassSpec = Devices.MassSpec || (Devices.MassSpec = {}));
})(Devices || (Devices = {}));
