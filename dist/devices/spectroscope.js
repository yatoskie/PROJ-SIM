"use strict";
/** Emission spectra of glowing gases, drawn from NIST line lists. */
var Devices;
(function (Devices) {
    var Spectroscope;
    (function (Spectroscope) {
        const MIN = 380, MAX = 780;
        const visible = (nm) => nm >= MIN && nm <= MAX;
        function colourName(nm) {
            if (nm < 450)
                return "Violet";
            if (nm < 485)
                return "Blue";
            if (nm < 500)
                return "Cyan";
            if (nm < 565)
                return "Green";
            if (nm < 590)
                return "Yellow";
            if (nm < 625)
                return "Orange";
            return "Red";
        }
        /** Photon energy in eV. The stored wavelengths are in air; energy uses the vacuum value. */
        const photon = (nm) => 1239.841984 / (nm * 1.000277);
        Devices.register({
            id: "spectroscope",
            name: "Spectroscope",
            description: "Splits light into its colours. Every element glows in its own pattern of lines, so you can tell what a lamp is filled with.",
            icon: '<path d="M10 4 3.5 19h13z"/><path d="M2 10.5l4.5 1.2M14.6 10.5 22 7.5M15.3 12.3l6.7.4M16 14.2l6 3.3"/>',
            build(bench) {
                const symbols = Object.keys(SPECTRA_DATA).sort((a, b) => Devices.element(a).name.localeCompare(Devices.element(b).name));
                let symbol = "H";
                let compare = "";
                let mystery = null;
                let pointer = null;
                const options = symbols.map((s) => [s, Devices.element(s).name]);
                Devices.heading(bench.controls, "Light source");
                const lamp = Devices.picker(bench.controls, "What's glowing in the lamp", options, symbol, (v) => {
                    symbol = v;
                    mystery = null;
                    unknownOption.hidden = true;
                    render();
                });
                const unknownOption = new Option("Mystery lamp", "?");
                unknownOption.hidden = true;
                lamp.add(unknownOption);
                Devices.picker(bench.controls, "Compare with", [["", "Nothing"], ...options], "", (v) => {
                    compare = v;
                });
                Devices.button(Devices.actions(bench.controls), "Give me a mystery lamp", () => {
                    const pool = symbols.filter((s) => s !== symbol);
                    const take = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
                    symbol = take();
                    const choicesFor = [symbol, take(), take(), take()].sort((a, b) => Devices.element(a).name.localeCompare(Devices.element(b).name));
                    mystery = { options: choicesFor, guess: null };
                    unknownOption.hidden = false;
                    lamp.value = "?";
                    render();
                });
                function render() {
                    const out = bench.results;
                    out.replaceChildren();
                    if (mystery && mystery.guess === null) {
                        out.innerHTML = `<h2>What's in this lamp?</h2>
            <p>Match its lines. You can hold any element's spectrum up against it with “Compare with”.</p>
            <div class="choices" role="group" aria-label="Your answer"></div>`;
                        const group = out.querySelector(".choices");
                        for (const s of mystery.options) {
                            Devices.button(group, Devices.element(s).name, () => {
                                mystery.guess = s;
                                unknownOption.hidden = true;
                                lamp.value = symbol;
                                render();
                            });
                        }
                        return;
                    }
                    const lines = SPECTRA_DATA[symbol];
                    const seen = lines.filter((l) => visible(l[0])).sort((a, b) => b[1] - a[1]);
                    const max = seen[0]?.[1] ?? 1;
                    const name = Devices.element(symbol).name;
                    let title = name;
                    if (mystery?.guess)
                        title = mystery.guess === symbol ? `Yes, it's ${name.toLowerCase()}` : `Not ${Devices.element(mystery.guess).name.toLowerCase()}. It's ${name.toLowerCase()}`;
                    const hiddenLines = lines.length - seen.length;
                    const rows = seen
                        .slice(0, 10)
                        .map(([nm, i]) => `<tr><th scope="row"><i class="swatch" style="background:${Devices.css(Devices.wavelengthColour(nm))}"></i>${Devices.fixed(nm, 2)} nm</th><td>${colourName(nm)}</td><td>${Devices.fixed(photon(nm), 2)} eV</td><td>${i / max < 0.01 ? "under 1%" : `${Math.round((100 * i) / max)}%`}</td></tr>`)
                        .join("");
                    out.innerHTML = `
          <h2>${title}</h2>
          <p><i class="swatch" style="background:${Devices.css(Devices.mixedColour(lines))}"></i>Added together, its visible lines look roughly this colour.</p>
          <div class="scroll"><table>
            <thead><tr><th scope="col">${seen.length > 10 ? "Ten brightest lines" : "Lines you can see"}</th><th scope="col">Colour</th><th scope="col">Photon energy</th><th scope="col">Brightness</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          ${hiddenLines > 0 ? `<p class="note">${hiddenLines === 1 ? "One more listed line is" : `${hiddenLines} more listed lines are`} ultraviolet or infrared, outside what an eye can see.</p>` : ""}
          <p class="note">Wavelengths (in air) and relative brightness are from NIST's Handbook of Basic Atomic Spectroscopic Data. A real lamp's brightness balance shifts with its pressure and current.</p>`;
                }
                render();
                const track = (e) => {
                    pointer = { x: e.offsetX, y: e.offsetY };
                };
                bench.canvas.addEventListener("pointermove", track);
                bench.canvas.addEventListener("pointerdown", track);
                bench.canvas.addEventListener("pointerleave", (e) => {
                    if (e.pointerType === "mouse")
                        pointer = null;
                });
                function strip(g, lines, x0, x1, y0, y1) {
                    Devices.roundRect(g, x0 - 6, y0, x1 - x0 + 12, y1 - y0, 6);
                    g.fillStyle = "#03060a";
                    g.fill();
                    g.strokeStyle = "rgba(255, 255, 255, 0.12)";
                    g.stroke();
                    const max = Math.max(...lines.filter((l) => visible(l[0])).map((l) => l[1]), 1);
                    g.save();
                    g.globalCompositeOperation = "lighter";
                    for (const [nm, i] of lines) {
                        if (!visible(nm))
                            continue;
                        const x = x0 + ((nm - MIN) / (MAX - MIN)) * (x1 - x0);
                        const b = Math.max((i / max) ** 0.4, 0.16);
                        const c = Devices.wavelengthColour(nm);
                        g.fillStyle = Devices.css(c, b * 0.18);
                        g.fillRect(x - 5, y0 + 1, 10, y1 - y0 - 2);
                        g.fillStyle = Devices.css(c, b);
                        g.fillRect(x - 1.1, y0 + 1, 2.2, y1 - y0 - 2);
                    }
                    g.restore();
                }
                bench.onFrame((g, w, h, _dt, t) => {
                    const lines = SPECTRA_DATA[symbol];
                    const x0 = 24, x1 = w - 24;
                    const top = h * 0.46;
                    const axisY = h - 24;
                    const gap = 12;
                    const mainEnd = compare ? top + (axisY - 8 - top - gap) * 0.58 : axisY - 8;
                    // lamp
                    const colour = Devices.mixedColour(lines);
                    const pulse = Devices.still.matches ? 1 : 0.94 + 0.06 * Math.sin(t * 9);
                    const lx = Math.max(w * 0.07, 18), lw = w * 0.24, ly = h * 0.22, lh = Math.min(h * 0.09, 30);
                    const halo = g.createRadialGradient(lx + lw / 2, ly, 0, lx + lw / 2, ly, lw * 0.9);
                    halo.addColorStop(0, Devices.css(colour, 0.5 * pulse));
                    halo.addColorStop(1, Devices.css(colour, 0));
                    g.fillStyle = halo;
                    g.fillRect(0, 0, w * 0.62, top);
                    Devices.roundRect(g, lx, ly - lh / 2, lw, lh, lh / 2);
                    g.fillStyle = Devices.css(Devices.blend(colour, [255, 255, 255], 0.25), 0.92 * pulse);
                    g.fill();
                    g.strokeStyle = "rgba(255, 255, 255, 0.5)";
                    g.stroke();
                    g.fillStyle = "#6f8190";
                    g.fillRect(lx - 7, ly - lh * 0.34, 9, lh * 0.68);
                    g.fillRect(lx + lw - 2, ly - lh * 0.34, 9, lh * 0.68);
                    // prism and rays
                    const px = w * 0.56, size = Math.min(h * 0.26, w * 0.16);
                    g.strokeStyle = Devices.css(colour, 0.85);
                    g.lineWidth = 2.5;
                    g.beginPath();
                    g.moveTo(lx + lw + 8, ly);
                    g.lineTo(px - size * 0.24, ly);
                    g.stroke();
                    g.lineWidth = 1;
                    const max = Math.max(...lines.filter((l) => visible(l[0])).map((l) => l[1]), 1);
                    for (const [nm, i] of lines) {
                        if (!visible(nm))
                            continue;
                        g.strokeStyle = Devices.css(Devices.wavelengthColour(nm), 0.08 + 0.42 * (i / max) ** 0.4);
                        g.beginPath();
                        g.moveTo(px + size * 0.24, ly);
                        g.lineTo(x0 + ((nm - MIN) / (MAX - MIN)) * (x1 - x0), top);
                        g.stroke();
                    }
                    g.beginPath();
                    g.moveTo(px, ly - size * 0.55);
                    g.lineTo(px + size * 0.55, ly + size * 0.42);
                    g.lineTo(px - size * 0.55, ly + size * 0.42);
                    g.closePath();
                    g.fillStyle = "rgba(190, 220, 240, 0.14)";
                    g.fill();
                    g.strokeStyle = "rgba(220, 240, 255, 0.65)";
                    g.stroke();
                    strip(g, lines, x0, x1, top, mainEnd);
                    const other = compare ? SPECTRA_DATA[compare] : undefined;
                    g.font = "12px system-ui, sans-serif";
                    g.textBaseline = "alphabetic";
                    if (other) {
                        strip(g, other, x0, x1, mainEnd + gap, axisY - 8);
                        g.fillStyle = "rgba(255, 255, 255, 0.75)";
                        g.textAlign = "right";
                        g.fillText(Devices.element(compare).name, x1, mainEnd + gap + 15);
                    }
                    // axis
                    g.textAlign = "center";
                    g.fillStyle = "#8ea0ad";
                    const step = w < 460 ? 100 : 50;
                    for (let nm = 400; nm <= 750; nm += step) {
                        const x = x0 + ((nm - MIN) / (MAX - MIN)) * (x1 - x0);
                        g.fillRect(x, axisY - 5, 1, 5);
                        g.fillText(nm === 400 ? "400 nm" : String(nm), nm === 400 ? x + 14 : x, axisY + 12);
                    }
                    let text = mystery && mystery.guess === null ? "Mystery lamp" : `${Devices.element(symbol).name} lamp`;
                    if (pointer && pointer.y > top - 10) {
                        const inCompare = !!other && pointer.y > mainEnd + gap / 2;
                        let best = null, dist = 14;
                        for (const [nm] of inCompare ? other : lines) {
                            if (!visible(nm))
                                continue;
                            const d = Math.abs(x0 + ((nm - MIN) / (MAX - MIN)) * (x1 - x0) - pointer.x);
                            if (d < dist) {
                                dist = d;
                                best = nm;
                            }
                        }
                        if (best !== null) {
                            const x = x0 + ((best - MIN) / (MAX - MIN)) * (x1 - x0);
                            g.fillStyle = "#fff";
                            g.beginPath();
                            const y = inCompare ? mainEnd + gap : top;
                            g.moveTo(x, y + 8);
                            g.lineTo(x - 5, y - 1);
                            g.lineTo(x + 5, y - 1);
                            g.fill();
                            text = `${inCompare ? `${Devices.element(compare).name}: ` : ""}${Devices.fixed(best, 2)} nm, ${colourName(best).toLowerCase()}, ${Devices.fixed(photon(best), 2)} eV`;
                        }
                    }
                    bench.caption(text);
                });
            },
        });
    })(Spectroscope = Devices.Spectroscope || (Devices.Spectroscope = {}));
})(Devices || (Devices = {}));
