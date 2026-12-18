"use strict";
/** A Geiger counter. Half-lives are measured values; shielding uses standard approximations. */
var Devices;
(function (Devices) {
    var Geiger;
    (function (Geiger) {
        const alpha = (MeV, per = 1) => ({ kind: "alpha", MeV, per });
        const beta = (MeV, per = 1) => ({ kind: "beta", MeV, per });
        const gamma = (MeV, per = 1) => ({ kind: "gamma", MeV, per });
        const sources = {
            "Cs-137": { name: "Cesium-137", decay: "Beta, then gamma", into: "Barium-137 (stable)", emits: [beta(0.514, 0.947), beta(1.176, 0.053), gamma(0.662, 0.851)] },
            "Am-241": { name: "Americium-241 (smoke alarms)", decay: "Alpha, with soft gamma", into: "Neptunium-237", emits: [alpha(5.486), gamma(0.0595, 0.359)] },
            "C-14": { name: "Carbon-14 (radiocarbon dating)", decay: "Beta", into: "Nitrogen-14 (stable)", emits: [beta(0.156)] },
            "Co-60": { name: "Cobalt-60", decay: "Beta, then two gammas", into: "Nickel-60 (stable)", emits: [beta(0.318), gamma(1.173), gamma(1.332)] },
            "F-18": { name: "Fluorine-18 (PET scans)", decay: "Positron", into: "Oxygen-18 (stable)", emits: [beta(0.634, 0.967), gamma(0.511, 1.934)] },
            "I-131": { name: "Iodine-131", decay: "Beta, then gamma", into: "Xenon-131 (stable)", emits: [beta(0.606, 0.9), gamma(0.364, 0.817)] },
            "Po-210": { name: "Polonium-210", decay: "Alpha", into: "Lead-206 (stable)", emits: [alpha(5.304)] },
            "K-40": { name: "Potassium-40 (bananas)", decay: "Beta 89%, electron capture 11%", into: "Calcium-40 or argon-40 (both stable)", emits: [beta(1.311, 0.893), gamma(1.461, 0.107)] },
            "Ra-226": { name: "Radium-226", decay: "Alpha, with some gamma", into: "Radon-222", emits: [alpha(4.784, 0.94), alpha(4.601, 0.06), gamma(0.186, 0.036)] },
            "Rn-222": { name: "Radon-222", decay: "Alpha", into: "Polonium-218", emits: [alpha(5.49)] },
            "Na-24": { name: "Sodium-24", decay: "Beta, then two gammas", into: "Magnesium-24 (stable)", emits: [beta(1.393), gamma(1.369), gamma(2.754)] },
            "P-32": { name: "Phosphorus-32", decay: "Beta", into: "Sulfur-32 (stable)", emits: [beta(1.711)] },
            "Sr-90": { name: "Strontium-90", decay: "Beta, then another from its daughter yttrium-90", into: "Yttrium-90, then zirconium-90 (stable)", emits: [beta(0.546), beta(2.28)] },
            "H-3": { name: "Tritium (hydrogen-3)", decay: "Very weak beta", into: "Helium-3 (stable)", emits: [beta(0.0186)] },
            "U-238": { name: "Uranium-238", decay: "Alpha", into: "Thorium-234", emits: [alpha(4.198, 0.79), alpha(4.151, 0.21)] },
        };
        const shields = {
            none: { name: "Nothing", areal: 0, lead: false, width: 0, colour: "" },
            paper: { name: "Paper", areal: 0.008, lead: false, width: 3, colour: "#f4f1e8" },
            aluminium: { name: "3 mm aluminum", areal: 0.81, lead: false, width: 11, colour: "#b8c2ca" },
            lead1: { name: "1 cm lead", areal: 11.34, lead: true, width: 24, colour: "#68717d" },
            lead5: { name: "5 cm lead", areal: 56.7, lead: true, width: 48, colour: "#68717d" },
        };
        // Gamma mass attenuation coefficients (cm²/g) against energy (MeV), from NIST's tables.
        const ENERGIES = [0.06, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 3];
        const ALUMINIUM = [0.2778, 0.1704, 0.1378, 0.1223, 0.1042, 0.0928, 0.0845, 0.078, 0.0684, 0.0615, 0.055, 0.05, 0.0432, 0.0354];
        const LEAD = [5.02, 5.55, 2.01, 0.999, 0.403, 0.232, 0.161, 0.125, 0.0887, 0.071, 0.0588, 0.0522, 0.0461, 0.0423];
        function attenuation(MeV, table) {
            const e = Math.min(Math.max(MeV, ENERGIES[0]), ENERGIES[ENERGIES.length - 1]);
            let i = 1;
            while (i < ENERGIES.length - 1 && ENERGIES[i] < e)
                i++;
            const f = Math.log(e / ENERGIES[i - 1]) / Math.log(ENERGIES[i] / ENERGIES[i - 1]);
            return Math.exp(Math.log(table[i - 1]) * (1 - f) + Math.log(table[i]) * f);
        }
        const AIR = 1.205e-3; // g/cm³
        const WINDOW = 0.002; // the tube's mica window, g/cm²
        const TUBE_RADIUS = 1.4; // cm
        const BACKGROUND = 20 / 60; // counts per second
        const DEAD_TIME = 1e-4; // seconds
        const efficiency = { alpha: 1, beta: 1, gamma: 0.01 };
        /** Fraction of this radiation that makes it through the air, the shield and the tube's window. */
        function transmission(e, cm, shield) {
            if (e.kind === "alpha") {
                const range = 0.318 * e.MeV ** 1.5; // cm of air
                const path = cm + (WINDOW + shield.areal) / AIR;
                return Math.min(Math.max((range - path) / 0.3 + 0.5, 0), 1);
            }
            const x = cm * AIR + WINDOW + shield.areal;
            if (e.kind === "beta") {
                // Katz–Penfold range, with exponential absorption up to it.
                const range = e.MeV > 2.5 ? 0.53 * e.MeV - 0.106 : 0.412 * e.MeV ** (1.265 - 0.0954 * Math.log(e.MeV));
                return x >= range ? 0 : Math.exp(-17 * e.MeV ** -1.14 * x);
            }
            const mu = attenuation(e.MeV, shield.lead ? LEAD : ALUMINIUM);
            return Math.exp(-mu * (shield.areal + WINDOW) - attenuation(e.MeV, ALUMINIUM) * cm * AIR);
        }
        Geiger.transmission = transmission;
        const unitWords = { sec: "seconds", minute: "minutes", hour: "hours", day: "days", year: "years", kyear: "thousand years", Myear: "million years", Gyear: "billion years" };
        const halfLife = (id) => {
            const [value, unit] = HALF_LIFE_DATA[id];
            if (unit === "kyear")
                return `${(value * 1000).toLocaleString("en-US")} years`;
            return `${Devices.fmt(value, 4)} ${unitWords[unit] ?? unit}`;
        };
        function waited(seconds) {
            if (seconds === 0)
                return "None yet";
            const YEAR = 365.2422 * 86400;
            if (seconds < 3600)
                return `${Devices.fmt(seconds / 60)} minutes`;
            if (seconds < 2 * 86400)
                return `${Devices.fmt(seconds / 3600)} hours`;
            if (seconds < 2 * YEAR)
                return `${Devices.fmt(seconds / 86400)} days`;
            const years = seconds / YEAR;
            if (years < 1e6)
                return `${Devices.fmt(years, 4)} years`;
            if (years < 1e9)
                return `${Devices.fmt(years / 1e6)} million years`;
            return `${Devices.fmt(years / 1e9)} billion years`;
        }
        const colours = { alpha: "#ff9b4a", beta: "#59d8ff", gamma: "#c58cff" };
        const kindNames = { alpha: "Alpha", beta: "Beta", gamma: "Gamma" };
        Devices.register({
            id: "geiger",
            name: "Geiger counter",
            description: "Clicks once for every particle of radiation it catches. Put paper, aluminum or lead in the way, move the sample back, or wait a few half-lives.",
            icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.800"/><path d="M9.500 7.700 8 5M14.500 7.700 16 5M9.500 7.700h5M7 12H4M8.500 16l-1 2.800M7 12l1.500 4M17 12h3M15.500 16l1 2.800M17 12l-1.500 4"/>',
            build(bench) {
                let id = "Cs-137";
                let kBq = 10;
                let cm = 5;
                let shieldId = "none";
                let elapsed = 0;
                let audio = null;
                let click = null;
                let sound = false;
                let flash = 0;
                let needle = 1;
                let window_ = { counts: 0, time: 0 };
                let dots = [];
                let owed = 0;
                Devices.heading(bench.controls, "Sample");
                Devices.picker(bench.controls, "Radioactive isotope", Object.entries(sources).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, s]) => [k, s.name]), id, (v) => {
                    id = v;
                    elapsed = 0;
                    dots = [];
                    render();
                });
                Devices.slider(bench.controls, "Starting activity", { min: 0.1, max: 1000, value: kBq, log: true, snap: [1, 10, 100], format: (v) => `${Devices.fmt(v, 2)} kBq` }, (v) => {
                    kBq = v;
                    render();
                });
                Devices.slider(bench.controls, "Distance to the tube", { min: 1, max: 50, value: cm, log: true, snap: [2, 5, 10, 20], format: (v) => `${Devices.fmt(v, 2)} cm` }, (v) => {
                    cm = v;
                    dots = [];
                    render();
                });
                Devices.choices(bench.controls, "In the way", Object.keys(shields).map((k) => [k, shields[k].name]), shieldId, (v) => {
                    shieldId = v;
                    dots = [];
                    render();
                });
                Devices.check(bench.controls, "Play the clicks", sound, (v) => {
                    sound = v;
                    if (v && !audio && typeof AudioContext !== "undefined") {
                        audio = new AudioContext();
                        click = audio.createBuffer(1, Math.round(audio.sampleRate * 0.004), audio.sampleRate);
                        const samples = click.getChannelData(0);
                        for (let i = 0; i < samples.length; i++)
                            samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (samples.length / 6));
                    }
                    void audio?.resume();
                });
                const row = Devices.actions(bench.controls);
                Devices.button(row, "Wait one half-life", () => {
                    elapsed += HALF_LIFE_DATA[id][2];
                    render();
                }, true);
                Devices.button(row, "Back to the start", () => {
                    elapsed = 0;
                    render();
                });
                const remaining = () => 2 ** (-elapsed / HALF_LIFE_DATA[id][2]);
                /** Counts per second the tube should register on average, per emission. */
                function rates() {
                    const geometry = 0.5 * (1 - cm / Math.hypot(cm, TUBE_RADIUS));
                    const Bq = kBq * 1000 * remaining();
                    return sources[id].emits.map((e) => {
                        const through = transmission(e, cm, shields[shieldId]);
                        return { e, through, cps: Bq * e.per * geometry * through * efficiency[e.kind] };
                    });
                }
                function measured() {
                    const true_ = rates().reduce((sum, r) => sum + r.cps, BACKGROUND);
                    return true_ / (1 + true_ * DEAD_TIME);
                }
                let cps = 0;
                function render() {
                    const s = sources[id];
                    cps = measured();
                    const all = rates();
                    const fromSample = all.reduce((sum, r) => sum + r.cps, 0);
                    const rows = all
                        .map((r) => {
                        const pct = r.through * 100;
                        const through = pct === 0 ? "None" : pct > 99.5 ? "Nearly all" : pct < 0.01 ? "Almost none" : `${Devices.fmt(pct, 2)}%`;
                        const cpm = r.cps * 60;
                        const energy = r.e.MeV < 1 ? `${Devices.fmt(r.e.MeV * 1000)} keV` : `${Devices.fmt(r.e.MeV)} MeV`;
                        return `<tr><th scope="row">${kindNames[r.e.kind]}</th><td>${r.e.kind === "beta" ? `up to ${energy}` : energy}</td><td>${through}</td><td>${cpm < 0.5 ? "0" : Devices.fmt(cpm, 2)}</td></tr>`;
                    })
                        .join("");
                    bench.results.innerHTML = `
          <h2>About ${Devices.fmt(cps * 60, 2)} counts a minute</h2>
          ${fromSample < BACKGROUND * 0.5 ? `<p>Hardly anything from the sample is being picked up. Most of what you hear is background radiation, which is always there at about 20 counts a minute.</p>` : ""}
          <dl>
            <dt>Half-life</dt><dd>${halfLife(id)}</dd>
            <dt>Decays by</dt><dd>${s.decay}</dd>
            <dt>Turns into</dt><dd>${s.into}</dd>
            <dt>Time waited</dt><dd>${waited(elapsed)}</dd>
            <dt>Sample left</dt><dd>${remaining() * 100 >= 0.001 ? `${Devices.fmt(remaining() * 100)}%` : `${Devices.fmt(remaining() * 100, 2)}%`}</dd>
            <dt>Activity now</dt><dd>${Devices.fmt(kBq * remaining())} kBq</dd>
          </dl>
          <div class="scroll"><table>
            <thead><tr><th scope="col">Radiation</th><th scope="col">Energy</th><th scope="col">Reaches the tube</th><th scope="col">Counts a minute</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <p class="note">Half-lives are from NUBASE. Counts use standard approximations for a thin-window tube (about 1% of gamma rays register), so they're realistic but not exact. Only the decay shown is counted; radiation from longer chains of daughter isotopes is left out.</p>`;
                }
                render();
                function poisson(mean) {
                    if (mean > 30) {
                        const u = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
                        return Math.max(0, Math.round(mean + u * Math.sqrt(mean)));
                    }
                    const limit = Math.exp(-mean);
                    let k = 0, p = Math.random();
                    while (p > limit) {
                        k++;
                        p *= Math.random();
                    }
                    return k;
                }
                bench.onFrame((g, w, h, dt, t) => {
                    const counts = poisson(cps * dt);
                    if (counts > 0) {
                        flash = 1;
                        if (sound && audio && click) {
                            const n = Math.min(counts, 4);
                            for (let i = 0; i < n; i++) {
                                const node = audio.createBufferSource();
                                node.buffer = click;
                                node.connect(audio.destination);
                                node.start(audio.currentTime + Math.random() * dt);
                            }
                        }
                    }
                    window_.counts += counts;
                    window_.time += dt;
                    if (window_.time > 0.5) {
                        needle = (window_.counts / window_.time) * 60;
                        window_ = { counts: 0, time: 0 };
                    }
                    const narrow = w < 520;
                    const y = h * (narrow ? 0.7 : 0.6);
                    const srcX = 46;
                    const tubeW = Math.min(150, w * 0.27);
                    const tubeX = srcX + 50 + (w - tubeW - srcX - 70) * Math.sqrt((cm - 1) / 49);
                    const tubeH = 40;
                    const shield = shields[shieldId];
                    const shieldX = tubeX - shield.width - 8;
                    // radiation
                    if (!Devices.still.matches) {
                        owed += dt * Math.min(8 + 14 * Math.log10(1 + kBq * remaining() * 10), 70);
                        const emits = sources[id].emits;
                        const weight = emits.reduce((sum, e) => sum + e.per, 0);
                        while (owed >= 1) {
                            owed -= 1;
                            let pick = Math.random() * weight, e = emits[0];
                            for (const candidate of emits) {
                                e = candidate;
                                if ((pick -= candidate.per) <= 0)
                                    break;
                            }
                            const angle = Math.random() < 0.7 ? (Math.random() - 0.5) * 0.9 : Math.random() * Math.PI * 2;
                            const forward = Math.cos(angle);
                            let stop = Infinity;
                            if (e.kind === "alpha") {
                                const range = 0.318 * e.MeV ** 1.5;
                                stop = 50 + (w - tubeW - srcX - 70) * Math.sqrt(Math.max(range - 1, 0) / 49) * (0.9 + Math.random() * 0.2);
                            }
                            if (shield.areal > 0 && forward > 0.6) {
                                const survive = transmission(e, 0, { ...shield }) / (transmission(e, 0, shields.none) || 1);
                                if (Math.random() > survive)
                                    stop = Math.min(stop, (shieldX - srcX) / forward);
                            }
                            dots.push({ kind: e.kind, angle, r: 16, stop });
                        }
                    }
                    const speed = { alpha: 130, beta: 250, gamma: 340 };
                    dots = dots.filter((d) => {
                        d.r += speed[d.kind] * dt;
                        return d.r < Math.min(d.stop, Math.hypot(w, h));
                    });
                    for (const d of dots) {
                        const x = srcX + Math.cos(d.angle) * d.r, py = y + Math.sin(d.angle) * d.r;
                        if (x > tubeX && Math.abs(py - y) < tubeH / 2)
                            continue;
                        if (d.kind === "gamma") {
                            g.strokeStyle = colours.gamma;
                            g.lineWidth = 1.6;
                            g.beginPath();
                            for (let k = 0; k <= 10; k++) {
                                const rr = Math.max(d.r - 26 + k * 2.6, 14);
                                const off = Math.sin(rr * 0.55) * 3.5;
                                const gx = srcX + Math.cos(d.angle) * rr - Math.sin(d.angle) * off;
                                const gy = y + Math.sin(d.angle) * rr + Math.cos(d.angle) * off;
                                if (k)
                                    g.lineTo(gx, gy);
                                else
                                    g.moveTo(gx, gy);
                            }
                            g.stroke();
                        }
                        else {
                            g.fillStyle = colours[d.kind];
                            g.beginPath();
                            g.arc(x, py, d.kind === "alpha" ? 5 : 2.8, 0, Math.PI * 2);
                            g.fill();
                        }
                    }
                    g.lineWidth = 1;
                    // sample
                    const left = remaining();
                    const aura = g.createRadialGradient(srcX, y, 4, srcX, y, 56);
                    aura.addColorStop(0, `rgba(140, 255, 160, ${0.15 + 0.35 * left})`);
                    aura.addColorStop(1, "rgba(140, 255, 160, 0)");
                    g.fillStyle = aura;
                    g.beginPath();
                    g.arc(srcX, y, 56, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#384a57";
                    g.beginPath();
                    g.arc(srcX, y, 20, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#1b2a36";
                    g.beginPath();
                    g.arc(srcX, y, 13, 0, Math.PI * 2);
                    g.fill();
                    g.fillStyle = "#8cffa0";
                    g.beginPath();
                    g.moveTo(srcX, y);
                    g.arc(srcX, y, 13, -Math.PI / 2, -Math.PI / 2 + Math.max(left, 0.004) * Math.PI * 2);
                    g.closePath();
                    g.fill();
                    // shield
                    if (shield.width) {
                        Devices.roundRect(g, shieldX, y - 82, shield.width, 164, 3);
                        g.fillStyle = shield.colour;
                        g.fill();
                    }
                    // tube
                    Devices.roundRect(g, tubeX, y - tubeH / 2, tubeW, tubeH, 10);
                    const metal = g.createLinearGradient(0, y - tubeH / 2, 0, y + tubeH / 2);
                    metal.addColorStop(0, "#c5d0d8");
                    metal.addColorStop(1, "#56646f");
                    g.fillStyle = metal;
                    g.fill();
                    g.fillStyle = `rgba(255, 224, 138, ${0.25 + 0.75 * flash})`;
                    Devices.roundRect(g, tubeX, y - tubeH / 2 + 4, 7, tubeH - 8, 3);
                    g.fill();
                    if (flash > 0.05) {
                        const spark = g.createRadialGradient(tubeX, y, 0, tubeX, y, 48);
                        spark.addColorStop(0, `rgba(255, 224, 138, ${0.5 * flash})`);
                        spark.addColorStop(1, "rgba(255, 224, 138, 0)");
                        g.fillStyle = spark;
                        g.beginPath();
                        g.arc(tubeX, y, 48, 0, Math.PI * 2);
                        g.fill();
                    }
                    flash = Math.max(flash - dt * 9, 0);
                    // meter: logarithmic, 10 to 10 million counts a minute
                    const mr = Math.min(narrow ? 78 : 96, w * 0.24);
                    const mx = w - mr - 18, my = mr + (narrow ? 44 : 30);
                    Devices.roundRect(g, mx - mr - 8, my - mr - 16, 2 * mr + 16, mr + 54, 12);
                    g.fillStyle = "#e9eef2";
                    g.fill();
                    g.strokeStyle = "#15232e";
                    g.beginPath();
                    g.arc(mx, my, mr * 0.84, Math.PI, Math.PI * 2);
                    g.stroke();
                    g.fillStyle = "#15232e";
                    g.font = "10px system-ui, sans-serif";
                    g.textAlign = "center";
                    g.textBaseline = "middle";
                    const marks = ["10", "100", "1k", "10k", "100k", "1M", "10M"];
                    marks.forEach((label, i) => {
                        const a = Math.PI * (1 + i / (marks.length - 1));
                        g.beginPath();
                        g.moveTo(mx + Math.cos(a) * mr * 0.78, my + Math.sin(a) * mr * 0.78);
                        g.lineTo(mx + Math.cos(a) * mr * 0.9, my + Math.sin(a) * mr * 0.9);
                        g.stroke();
                        if (i % 2 === 0 || mr > 88)
                            g.fillText(label, mx + Math.cos(a) * mr * 0.61, my + Math.sin(a) * mr * 0.61 - (i === 0 || i === marks.length - 1 ? 9 : 0));
                    });
                    const value = Math.min(Math.max(Math.log10(Math.max(needle, 1) / 10) / 6, -0.03), 1.02);
                    const target = Math.PI * (1 + value) + (Devices.still.matches ? 0 : Math.sin(t * 11) * 0.008);
                    g.strokeStyle = "#c43f0c";
                    g.lineWidth = 2;
                    g.beginPath();
                    g.moveTo(mx, my);
                    g.lineTo(mx + Math.cos(target) * mr * 0.86, my + Math.sin(target) * mr * 0.86);
                    g.stroke();
                    g.lineWidth = 1;
                    g.beginPath();
                    g.arc(mx, my, 5, 0, Math.PI * 2);
                    g.fill();
                    g.font = `600 15px Bahnschrift, "DIN Alternate", system-ui, sans-serif`;
                    g.fillText(`${Math.round(needle).toLocaleString("en-US")} per minute`, mx, my + 24);
                    // key
                    g.font = "12px system-ui, sans-serif";
                    g.textAlign = "left";
                    const kinds = [...new Set(sources[id].emits.map((e) => e.kind))];
                    let kx = 16;
                    for (const k of kinds) {
                        g.fillStyle = colours[k];
                        g.beginPath();
                        g.arc(kx + 5, h - 17, 5, 0, Math.PI * 2);
                        g.fill();
                        g.fillStyle = "#c2d0da";
                        g.fillText(kindNames[k], kx + 15, h - 16);
                        kx += 28 + g.measureText(kindNames[k]).width + 14;
                    }
                    bench.caption(sources[id].name.replace(/ \(.*\)$/, ""));
                });
            },
        });
    })(Geiger = Devices.Geiger || (Devices.Geiger = {}));
})(Devices || (Devices = {}));
