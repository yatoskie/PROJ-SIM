"use strict";
/** Wires the page together: the render loop, the air readout, and the machine list. */
(() => {
    function el(id) {
        const node = document.getElementById(id);
        if (!node)
            throw new Error(`#${id} is missing from index.html`);
        return node;
    }
    const canvas = el("sky");
    const ctx = canvas.getContext("2d");
    const probeSlider = el("probe");
    const STEP = 1 / 240; // physics timestep, s
    let range = Sky.ranges[2];
    let probe = 12_000;
    let view = Sky.makeView(1, 1, range);
    let machine = null;
    let values = {};
    let running = false;
    let finished = false;
    let speed = 5;
    // ---------- number formatting
    function sig(n) {
        if (n !== 0 && (Math.abs(n) < 0.01 || Math.abs(n) >= 1e6)) {
            const [m, e] = n.toExponential(2).split("e");
            const sup = [...String(Number(e))].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)] ?? "⁻").join("");
            return `${m} × 10${sup}`;
        }
        return n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
    }
    function pressureText(pa) {
        return pa >= 1000 ? `${sig(pa / 1000)} kPa` : `${sig(pa)} Pa`;
    }
    // ---------- air readout
    const airList = el("air");
    const airRows = [
        ["Layer", (a) => a.layer],
        ["Temperature", (a) => `${(a.temperature - 273.15).toFixed(1)} °C`],
        ["Pressure", (a) => pressureText(a.pressure)],
        ["Density", (a) => `${sig(a.density)} kg/m³`],
        ["Oxygen pressure", (a) => (a.oxygenPressure === null ? "n/a above 86 km" : pressureText(a.oxygenPressure))],
        ["Speed of sound", (a) => (a.speedOfSound === null ? "n/a above 86 km" : `${a.speedOfSound.toFixed(1)} m/s`)],
        ["Viscosity", (a) => (a.viscosity === null ? "n/a above 86 km" : `${(a.viscosity * 1e6).toFixed(2)} µPa·s`)],
        ["Gravity", (a) => `${a.gravity.toFixed(3)} m/s²`],
    ];
    const airCells = airRows.map(([label]) => {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        airList.append(dt, dd);
        return dd;
    });
    function showAir() {
        const air = Atmosphere.at(probe);
        airRows.forEach(([, format], i) => (airCells[i].textContent = format(air)));
        el("probe-alt").textContent = probe < 1000 ? `${probe.toFixed(0)} m` : `${(probe / 1000).toFixed(probe < 100_000 ? 1 : 0)} km`;
        if (document.activeElement !== probeSlider) {
            probeSlider.value = String(Sky.fraction(Math.min(probe, range.top), range));
        }
    }
    // ---------- gas mix
    const gasList = el("gases");
    for (const gas of Atmosphere.gases) {
        const row = document.createElement("li");
        const amount = gas.fraction >= 0.001 ? `${(gas.fraction * 100).toFixed(3)}%` : `${sig(gas.fraction * 1e6)} ppm`;
        row.innerHTML = `<b>${gas.formula}</b><span>${gas.name}</span><output>${amount}</output>`;
        row.style.setProperty("--share", `${gas.fraction * 100}%`);
        gasList.append(row);
    }
    // ---------- altitude range
    const rangeButtons = Sky.ranges.map((r) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = r.label;
        b.addEventListener("click", () => setRange(r));
        el("ranges").append(b);
        return b;
    });
    function setRange(r) {
        range = r;
        probe = Math.min(probe, r.top);
        rangeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(Sky.ranges[i] === r)));
        resize();
    }
    // ---------- probe
    function probeFromPointer(e) {
        if (running)
            return;
        const box = canvas.getBoundingClientRect();
        probe = Sky.altitudeAtY(e.clientY - box.top, box.height, range);
    }
    canvas.addEventListener("pointerdown", probeFromPointer);
    // Browsers can fire a pointermove on load without the mouse moving, so wait for a real move.
    let pointerAt = null;
    canvas.addEventListener("pointermove", (e) => {
        const here = `${e.clientX},${e.clientY}`;
        const moved = pointerAt !== null && here !== pointerAt;
        pointerAt = here;
        if (moved && (e.pointerType === "mouse" || e.buttons))
            probeFromPointer(e);
    });
    probeSlider.addEventListener("input", () => {
        probe = Sky.altitudeFor(Number(probeSlider.value), range);
    });
    // ---------- machines
    const list = el("machines");
    const bench = el("bench");
    const runButton = el("run");
    const readoutList = el("readouts");
    const options = [null, ...machines];
    const optionButtons = options.map((m) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = m ? m.name : "Atmosphere only";
        b.addEventListener("click", () => select(m));
        list.append(b);
        return b;
    });
    function select(m) {
        machine = m;
        running = false;
        optionButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i] === m)));
        bench.hidden = !m;
        if (!m)
            return;
        el("description").textContent = m.description;
        values = Object.fromEntries(m.controls.map((c) => [c.key, c.value]));
        const presets = el("presets");
        presets.replaceChildren(...(m.presets ?? []).map((p) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = p.name;
            b.addEventListener("click", () => {
                values = { ...values, ...p.values };
                buildControls(m);
                reset();
            });
            return b;
        }));
        buildControls(m);
        reset();
    }
    function buildControls(m) {
        el("controls").replaceChildren(...m.controls.map((c) => {
            const label = document.createElement("label");
            const name = document.createElement("span");
            name.textContent = `${c.label} (${c.unit})`;
            const input = document.createElement("input");
            input.type = "number";
            input.min = String(c.min);
            input.max = String(c.max);
            input.step = String(c.step);
            input.value = String(values[c.key]);
            input.addEventListener("change", () => {
                const n = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : c.value;
                values[c.key] = Math.min(Math.max(n, c.min), c.max);
                input.value = String(values[c.key]);
                reset();
            });
            label.append(name, input);
            return label;
        }));
    }
    function reset() {
        if (!machine)
            return;
        running = false;
        finished = false;
        machine.reset(values);
        probe = machine.altitude();
        const fit = Sky.ranges.find((r) => r.top >= probe * 1.02) ?? Sky.ranges[Sky.ranges.length - 1];
        setRange(fit);
        readoutKey = "";
    }
    runButton.addEventListener("click", () => {
        if (!machine)
            return;
        if (finished)
            reset();
        running = !running;
    });
    el("reset").addEventListener("click", reset);
    el("speed").addEventListener("change", (e) => {
        speed = Number(e.target.value);
    });
    let readoutKey = "";
    function showMachine() {
        if (!machine)
            return;
        runButton.textContent = running ? "Pause" : finished ? "Run again" : "Run";
        const rows = machine.readouts();
        const key = JSON.stringify(rows);
        if (key === readoutKey)
            return;
        readoutKey = key;
        readoutList.replaceChildren(...rows.flatMap((row) => {
            const dt = document.createElement("dt");
            dt.textContent = row.label;
            const dd = document.createElement("dd");
            dd.textContent = row.value;
            return [dt, dd];
        }));
    }
    // ---------- loop
    function resize() {
        const { width, height } = canvas.getBoundingClientRect();
        if (!width || !height)
            return; // the Atmosphere tab is hidden
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        view = Sky.makeView(width, height, range);
    }
    new ResizeObserver(resize).observe(canvas);
    let last = performance.now();
    let debt = 0;
    function frame(now) {
        const elapsed = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (machine && running) {
            debt += elapsed * speed;
            while (debt >= STEP) {
                debt -= STEP;
                if (!machine.step(STEP)) {
                    running = false;
                    finished = true;
                    debt = 0;
                    break;
                }
            }
            probe = machine.altitude();
        }
        if (canvas.offsetParent !== null) {
            Sky.draw(ctx, view, range, probe);
            machine?.draw(ctx, view);
            showAir();
            showMachine();
        }
        requestAnimationFrame(frame);
    }
    select(null);
    setRange(range);
    requestAnimationFrame(frame);
})();
