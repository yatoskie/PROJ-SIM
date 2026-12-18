"use strict";
/** A Bunsen burner: air valve, flame temperature from the equilibrium solver, and flame tests. */
var Devices;
(function (Devices) {
    var Bunsen;
    (function (Bunsen) {
        const fuels = {
            CH4: { atoms: { C: 1, H: 4 }, oxygen: 2 },
            C3H8: { atoms: { C: 3, H: 8 }, oxygen: 5 },
        };
        // Flame colours and what emits them. For calcium, strontium, barium and copper most of the
        // light comes from small molecules that form in the flame, not from the bare metal atoms.
        const salts = {
            LiCl: { name: "Lithium chloride", colour: "#ea2450", looks: "Crimson", glowing: "Lithium atoms, at 670.8 nm (red)", glass: "#b9236a", glassLooks: "violet-red" },
            NaCl: { name: "Sodium chloride (table salt)", colour: "#ffb81a", looks: "Strong yellow", glowing: "Sodium atoms, at 589.0 and 589.6 nm (yellow)", glass: "#1b2440", glassLooks: "almost nothing" },
            KCl: { name: "Potassium chloride", colour: "#c58cf0", looks: "Lilac", glowing: "Potassium atoms, at 404.4 nm (violet) and 766.5 nm (deep red, at the edge of sight)", glass: "#b2309b", glassLooks: "purple-red" },
            RbCl: { name: "Rubidium chloride", colour: "#c4539c", looks: "Red-violet", glowing: "Rubidium atoms, at 420.2 nm (violet) and 780.0 nm (deep red)", glass: "#a12f9d", glassLooks: "purple" },
            CsCl: { name: "Cesium chloride", colour: "#8068e0", looks: "Blue-violet", glowing: "Cesium atoms, at 455.5 and 459.3 nm (blue)", glass: "#6241c9", glassLooks: "violet" },
            CaCl2: { name: "Calcium chloride", colour: "#f2652a", looks: "Orange-red", glowing: "Mostly calcium hydroxide molecules (CaOH), in bands near 554 nm (green) and 622 nm (orange-red)", glass: "#6e3a74", glassLooks: "faint purple" },
            SrCl2: { name: "Strontium chloride", colour: "#ff2d1c", looks: "Scarlet", glowing: "Mostly strontium hydroxide molecules (SrOH), in bands from about 605 to 682 nm (orange to red)", glass: "#a5224c", glassLooks: "purple-red" },
            BaCl2: { name: "Barium chloride", colour: "#a4d639", looks: "Apple green", glowing: "Mostly BaOH and BaCl molecules, in bands near 487 to 524 nm (blue-green to green)", glass: "#2f6e93", glassLooks: "faint blue-green" },
            CuCl2: { name: "Copper(II) chloride", colour: "#22c9a6", looks: "Blue-green", glowing: "CuCl molecules near 428 to 452 nm (blue) and CuOH molecules near 535 to 555 nm (green)", glass: "#2553c4", glassLooks: "blue" },
        };
        /** Below this share of its air, the gas is too rich to hold a premixed flame. */
        const PREMIX_LIMIT = 0.55;
        const cache = new Map();
        function flameKelvin(fuel, air) {
            const key = `${fuel}:${air.toFixed(3)}`;
            if (cache.has(key))
                return cache.get(key);
            const f = fuels[fuel];
            const o2 = f.oxygen * air, n2 = o2 * 3.76;
            const h = (name) => Chem.properties(Devices.species(name), 298.15).h;
            let T = null;
            try {
                const out = Chem.equilibrateInsulated({ ...f.atoms, O: 2 * o2, N: 2 * n2 }, h(fuel) + o2 * h("O2") + n2 * h("N2"), 101325);
                if (typeof out !== "string")
                    T = out.T;
            }
            catch (error) {
                console.error(error);
            }
            cache.set(key, T);
            return T;
        }
        Devices.register({
            id: "bunsen",
            name: "Bunsen burner",
            description: "A gas flame for heating things. Open and close its air valve, or hold a salt in it and identify the metal by the colour (a flame test).",
            icon: '<path d="M12 2.5c3 3.2 4 5.2 4 7a4 4 0 0 1-8 0c0-1.800 1-3.800 4-7z"/><path d="M10 14h4v6h-4zM6 21.5h12M10 17.500H6.500"/>',
            build(bench) {
                let fuel = "CH4";
                let valve = 80;
                let salt = "";
                let glass = false;
                let sodium = false;
                const primary = () => (valve / 100) * 0.8;
                Devices.heading(bench.controls, "Burner");
                Devices.choices(bench.controls, "Gas", [["CH4", "Methane (natural gas)"], ["C3H8", "Propane"]], fuel, (v) => {
                    fuel = v;
                    render();
                });
                Devices.slider(bench.controls, "Air valve", { min: 0, max: 100, value: valve, format: (v) => (v === 0 ? "Closed" : v === 100 ? "Fully open" : `${v}% open`) }, (v) => {
                    valve = v;
                    render();
                });
                Devices.picker(bench.controls, "Hold in the flame", [["", "Nothing"], ...Object.entries(salts).map(([k, s]) => [k, s.name])], salt, (v) => {
                    salt = v;
                    render();
                });
                Devices.check(bench.controls, "Look through cobalt glass", glass, (v) => {
                    glass = v;
                    render();
                });
                Devices.check(bench.controls, "Get a little table salt on the wire too", sodium, (v) => {
                    sodium = v;
                    render();
                });
                /** What the outer flame looks like right now. */
                function flameColour() {
                    const premixed = primary() >= PREMIX_LIMIT;
                    const chosen = salts[salt];
                    const hasSodium = sodium || salt === "NaCl";
                    if (!premixed) {
                        if (glass)
                            return { rgb: Devices.hex("#7a2a6e"), alpha: 0.5, words: "Dim red-purple" };
                        return { rgb: Devices.hex("#ffae2b"), alpha: 0.92, words: "Yellow" };
                    }
                    if (glass) {
                        if (chosen && salt !== "NaCl")
                            return { rgb: Devices.hex(chosen.glass), alpha: 0.78, words: chosen.glassLooks.replace(/^./, (c) => c.toUpperCase()) };
                        if (hasSodium)
                            return { rgb: Devices.hex("#1b2440"), alpha: 0.45, words: "Almost nothing" };
                        return { rgb: Devices.hex("#3152c8"), alpha: 0.35, words: "Faint blue" };
                    }
                    if (hasSodium) {
                        const base = Devices.hex(salts["NaCl"].colour);
                        if (chosen && salt !== "NaCl")
                            return { rgb: Devices.blend(base, Devices.hex(chosen.colour), 0.15), alpha: 0.82, words: "Yellow, hiding the rest" };
                        return { rgb: base, alpha: 0.82, words: "Strong yellow" };
                    }
                    if (chosen)
                        return { rgb: Devices.hex(chosen.colour), alpha: 0.78, words: chosen.looks };
                    return { rgb: Devices.hex("#6e8cff"), alpha: 0.34, words: "Pale blue" };
                }
                let timer = 0;
                function render() {
                    const air = primary();
                    const premixed = air >= PREMIX_LIMIT;
                    const look = flameColour();
                    const chosen = salts[salt];
                    const write = (inner, full) => {
                        let why;
                        if (!premixed)
                            why = "With this little air mixed in, the gas can only burn where it meets the room's air. Some of its carbon turns to soot first, and the hot soot glows yellow. This is the safety flame: easy to see, dirty, and it drowns out flame-test colours.";
                        else if (glass && (chosen || sodium))
                            why = "Cobalt glass soaks up sodium's yellow light and lets violet and deep red through, which is why chemists use it to find potassium hiding behind sodium.";
                        else if (sodium && chosen && salt !== "NaCl")
                            why = "Sodium emits so strongly that a trace of it covers the other colour. Look through the cobalt glass to get it back.";
                        else if (chosen)
                            why = "Heat knocks electrons into higher energy levels. When they drop back, they give the energy off as light, at wavelengths that belong to that atom or molecule.";
                        else
                            why = "Air is mixed into the gas before it burns, so there's enough oxygen to stop soot forming. The bright inner cone is the first stage of burning; the rest finishes in the outer flame.";
                        bench.results.innerHTML = `
            <h2><i class="swatch" style="background:${Devices.css(look.rgb)}"></i>${look.words}${glass ? " through the glass" : ""}</h2>
            <p>${why}</p>
            <dl>
              ${premixed && chosen ? `<dt>What's glowing</dt><dd>${chosen.glowing}</dd>` : ""}
              <dt>Air mixed in before burning</dt><dd>${Math.round(air * 100)}% of what the gas needs</dd>
              <dt>Inner cone</dt><dd>${inner}</dd>
              <dt>Same gas with all its air mixed in</dt><dd>${full}</dd>
            </dl>
            <p class="note">Temperatures are calculated for a flame that loses no heat, so a real burner runs a few hundred degrees cooler. Flame colours are drawn to match what's usually seen; the exact shade depends on the salt, the amount and your screen.</p>`;
                    };
                    const known = (k) => (k === undefined ? "Calculating…" : k === null ? "Outside the range of the data" : `up to ${Devices.celsius(k)}`);
                    const roundedAir = Math.round(air * 50) / 50;
                    const key = `${fuel}:${roundedAir.toFixed(3)}`, fullKey = `${fuel}:${(1).toFixed(3)}`;
                    write(premixed ? known(cache.get(key)) : "None. There's no premixed flame", known(cache.get(fullKey)));
                    clearTimeout(timer);
                    if ((premixed && !cache.has(key)) || !cache.has(fullKey)) {
                        timer = window.setTimeout(() => {
                            const inner = premixed ? known(flameKelvin(fuel, roundedAir)) : "None. There's no premixed flame";
                            write(inner, known(flameKelvin(fuel, 1)));
                        }, 160);
                    }
                }
                render();
                function flamePath(g, x, y, width, height, sway) {
                    g.beginPath();
                    g.moveTo(x - width * 0.3, y);
                    g.bezierCurveTo(x - width, y - height * 0.3, x - width * 0.35 + sway * 0.5, y - height * 0.68, x + sway, y - height);
                    g.bezierCurveTo(x + width * 0.35 + sway * 0.5, y - height * 0.68, x + width, y - height * 0.3, x + width * 0.3, y);
                    g.closePath();
                }
                bench.onFrame((g, w, h, _dt, now) => {
                    const t = Devices.still.matches ? 0 : now;
                    const cx = w / 2;
                    const base = h - 16;
                    const top = h * 0.6;
                    const s = Math.min(h / 360, w / 340);
                    const premixed = primary() >= PREMIX_LIMIT;
                    const look = flameColour();
                    // burner
                    g.fillStyle = "#33434f";
                    Devices.roundRect(g, cx - 72 * s, base - 16 * s, 144 * s, 16 * s, 7 * s);
                    g.fill();
                    g.strokeStyle = "#c9772f";
                    g.lineWidth = 7 * s;
                    g.beginPath();
                    g.moveTo(0, base - 34 * s);
                    g.lineTo(cx - 12 * s, base - 34 * s);
                    g.stroke();
                    g.lineWidth = 1;
                    const metal = g.createLinearGradient(cx - 14 * s, 0, cx + 14 * s, 0);
                    metal.addColorStop(0, "#6c7c88");
                    metal.addColorStop(0.45, "#c5d0d8");
                    metal.addColorStop(1, "#56646f");
                    g.fillStyle = metal;
                    g.fillRect(cx - 13 * s, top, 26 * s, base - 16 * s - top);
                    g.fillStyle = "#8796a1";
                    Devices.roundRect(g, cx - 19 * s, base - 74 * s, 38 * s, 26 * s, 4 * s);
                    g.fill();
                    g.fillStyle = "#0a1016";
                    const hole = 2 * s + (valve / 100) * 14 * s;
                    g.beginPath();
                    g.ellipse(cx, base - 61 * s, hole * 0.62, hole * 0.5, 0, 0, Math.PI * 2);
                    if (valve > 0)
                        g.fill();
                    // flame
                    const flicker = Math.sin(t * 7.3) * 0.5 + Math.sin(t * 12.1 + 1) * 0.3 + Math.sin(t * 3.1 + 2) * 0.4;
                    const height = (premixed ? top * 0.72 : top * 0.88) * (1 + flicker * (premixed ? 0.015 : 0.045));
                    const width = (premixed ? 46 : 58) * s;
                    const sway = flicker * (premixed ? 3 : 11) * s;
                    const [r, gg, b] = look.rgb;
                    const glow = g.createRadialGradient(cx, top - height * 0.45, 0, cx, top - height * 0.45, height * 1.15);
                    glow.addColorStop(0, `rgba(${r}, ${gg}, ${b}, ${look.alpha * 0.32})`);
                    glow.addColorStop(1, `rgba(${r}, ${gg}, ${b}, 0)`);
                    g.fillStyle = glow;
                    g.fillRect(0, 0, w, h);
                    flamePath(g, cx, top, width, height, sway);
                    const body = g.createLinearGradient(0, top, 0, top - height);
                    body.addColorStop(0, `rgba(${r}, ${gg}, ${b}, ${premixed ? look.alpha : look.alpha * 0.35})`);
                    body.addColorStop(0.55, `rgba(${r}, ${gg}, ${b}, ${look.alpha})`);
                    body.addColorStop(1, `rgba(${r}, ${gg}, ${b}, ${premixed ? look.alpha * 0.3 : 0.1})`);
                    g.fillStyle = body;
                    g.fill();
                    if (!premixed && !glass) {
                        flamePath(g, cx, top, width * 0.6, height * 0.72, sway * 0.6);
                        g.fillStyle = "rgba(255, 236, 150, 0.75)";
                        g.fill();
                        flamePath(g, cx, top, width * 0.34, height * 0.2, 0);
                        g.fillStyle = "rgba(80, 120, 255, 0.55)";
                        g.fill();
                    }
                    if (premixed) {
                        const cone = top * (0.4 - 0.55 * (primary() - PREMIX_LIMIT));
                        flamePath(g, cx, top, 25 * s, cone, sway * 0.2);
                        const inner = g.createLinearGradient(0, top, 0, top - cone);
                        inner.addColorStop(0, "rgba(130, 225, 255, 0.55)");
                        inner.addColorStop(1, glass ? "rgba(70, 110, 230, 0.8)" : "rgba(160, 240, 255, 0.9)");
                        g.fillStyle = inner;
                        g.fill();
                    }
                    // wire loop with the salt on it
                    if (salt || sodium) {
                        const wy = top - height * 0.48;
                        g.strokeStyle = "#aab6bf";
                        g.lineWidth = 2;
                        g.beginPath();
                        g.moveTo(w, wy - 34 * s);
                        g.lineTo(cx + 20 * s, wy);
                        g.stroke();
                        g.beginPath();
                        g.arc(cx + 11 * s, wy + 3 * s, 10 * s, 0, Math.PI * 2);
                        g.strokeStyle = "#ffcf9a";
                        g.stroke();
                        g.lineWidth = 1;
                        if (!Devices.still.matches) {
                            for (let i = 0; i < 14; i++) {
                                const life = (t * 0.55 + i / 14) % 1;
                                const x = cx + 11 * s + Math.sin(i * 2.4 + t) * 22 * s * life;
                                const y = wy - life * height * 0.55;
                                g.fillStyle = `rgba(${r}, ${gg}, ${b}, ${(1 - life) * 0.9})`;
                                g.beginPath();
                                g.arc(x, y, 2.4 * s, 0, Math.PI * 2);
                                g.fill();
                            }
                        }
                    }
                    if (glass) {
                        Devices.roundRect(g, cx - 105 * s, top - height - 14 * s, 210 * s, height + 8 * s, 12 * s);
                        g.fillStyle = "rgba(30, 60, 220, 0.2)";
                        g.fill();
                        g.strokeStyle = "rgba(120, 150, 255, 0.55)";
                        g.stroke();
                    }
                    bench.caption(`${look.words}${glass ? ", through cobalt glass" : ""}`);
                });
            },
        });
    })(Bunsen = Devices.Bunsen || (Devices.Bunsen = {}));
})(Devices || (Devices = {}));
