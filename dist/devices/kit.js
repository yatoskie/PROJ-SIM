"use strict";
/**
 * The equipment selector at the top of the Lab, plus the helpers every device shares.
 * To add a device, write a file in this folder that calls Devices.register(...) and
 * add its script tag to index.html.
 */
var Devices;
(function (Devices) {
    Devices.still = matchMedia("(prefers-reduced-motion: reduce)");
    const chamberDevice = {
        id: "chamber",
        name: "Reaction chamber",
        description: "A sealed box. Put elements in, set the temperature and pressure, and see what they turn into.",
        icon: '<rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="9" cy="11" r="1.8"/><circle cx="15" cy="9.5" r="1.8"/><circle cx="14" cy="15.5" r="1.8"/>',
        build() { },
    };
    const registered = [];
    const entries = new Map();
    let selected = "chamber";
    function register(device) {
        registered.push(device);
    }
    Devices.register = register;
    function current() {
        return selected;
    }
    Devices.current = current;
    function makeBench(root, device) {
        root.innerHTML = `
      <aside></aside>
      <div class="output">
        <div class="chamber">
          <canvas role="img"></canvas>
          <p class="caption" hidden></p>
        </div>
        <div class="results" aria-live="polite"></div>
      </div>`;
        const canvas = root.querySelector("canvas");
        canvas.setAttribute("aria-label", `Animated view of the ${device.name.toLowerCase()}`);
        const caption = root.querySelector(".caption");
        const g = canvas.getContext("2d");
        let w = 0, h = 0;
        let draw = null;
        new ResizeObserver(() => {
            const box = canvas.getBoundingClientRect();
            if (!box.width)
                return;
            w = box.width;
            h = box.height;
            const ratio = window.devicePixelRatio || 1;
            canvas.width = Math.round(w * ratio);
            canvas.height = Math.round(h * ratio);
            g.setTransform(ratio, 0, 0, ratio, 0, 0);
        }).observe(canvas);
        let last = performance.now();
        const frame = (now) => {
            const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05);
            last = now;
            if (draw && w && canvas.offsetParent !== null) {
                g.save();
                g.fillStyle = "#0d1720";
                g.fillRect(0, 0, w, h);
                draw(g, w, h, dt, now / 1000);
                g.restore();
            }
            requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
        return {
            controls: root.querySelector("aside"),
            results: root.querySelector(".results"),
            canvas,
            caption(text) {
                caption.hidden = !text;
                if (caption.textContent !== text)
                    caption.textContent = text;
            },
            onFrame(fn) {
                draw = fn;
            },
        };
    }
    function select(id) {
        selected = entries.has(id) ? id : "chamber";
        const list = document.getElementById("device-list");
        for (const [key, entry] of entries) {
            const on = key === selected;
            entry.root.hidden = !on;
            entry.button.setAttribute("aria-pressed", String(on));
            if (!on)
                continue;
            document.getElementById("device-description").textContent = entry.device.description;
            if (!entry.built) {
                entry.built = true;
                entry.device.build(makeBench(entry.root, entry.device));
            }
            // On a phone the selector scrolls sideways; keep the chosen device in view.
            const b = entry.button;
            if (b.offsetLeft < list.scrollLeft || b.offsetLeft + b.offsetWidth > list.scrollLeft + list.clientWidth) {
                list.scrollLeft = b.offsetLeft - 16;
            }
        }
    }
    Devices.select = select;
    /** Builds the selector. Called once, by the router, after every device has registered. */
    function start() {
        const list = document.getElementById("device-list");
        const lab = document.getElementById("view-lab");
        const tip = document.getElementById("device-tip");
        const hideTip = () => {
            tip.hidden = true;
        };
        const showTip = (button, device) => {
            tip.textContent = device.description;
            tip.hidden = false;
            const box = button.getBoundingClientRect();
            tip.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - tip.offsetWidth - 8))}px`;
            tip.style.top = `${box.bottom + 8}px`;
        };
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape")
                hideTip();
        });
        for (const device of [chamberDevice, ...registered]) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset["device"] = device.id;
            button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${device.icon}</svg><span></span>`;
            button.querySelector("span").textContent = device.name;
            button.setAttribute("aria-description", device.description);
            button.addEventListener("click", () => {
                hideTip();
                App.show(`lab/${device.id}`);
            });
            button.addEventListener("pointerenter", (e) => {
                if (e.pointerType === "mouse")
                    showTip(button, device);
            });
            button.addEventListener("pointerleave", hideTip);
            button.addEventListener("focus", () => {
                if (button.matches(":focus-visible"))
                    showTip(button, device);
            });
            button.addEventListener("blur", hideTip);
            list.append(button);
            let root;
            if (device === chamberDevice) {
                root = document.getElementById("bench-chamber");
            }
            else {
                root = document.createElement("div");
                root.className = "bench device";
                root.hidden = true;
                lab.append(root);
            }
            entries.set(device.id, { device, button, root, built: device === chamberDevice });
        }
        select("chamber");
    }
    Devices.start = start;
    // ---------- controls
    function heading(parent, text) {
        const h = document.createElement("h2");
        h.textContent = text;
        parent.append(h);
    }
    Devices.heading = heading;
    let uid = 0;
    function choices(parent, label, options, value, onChange) {
        const root = document.createElement("div");
        root.className = "ctl";
        const id = `ctl-${++uid}`;
        root.innerHTML = `<span class="ctl-label" id="${id}"></span><div class="choices" role="group" aria-labelledby="${id}"></div>`;
        root.firstElementChild.textContent = label;
        const buttons = new Map();
        const set = (v) => {
            for (const [key, b] of buttons)
                b.setAttribute("aria-pressed", String(key === v));
        };
        for (const [key, text] of options) {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = text;
            b.addEventListener("click", () => {
                set(key);
                onChange(key);
            });
            buttons.set(key, b);
            root.lastElementChild.append(b);
        }
        set(value);
        parent.append(root);
        return { set, root };
    }
    Devices.choices = choices;
    function picker(parent, label, options, value, onChange) {
        const root = document.createElement("label");
        root.className = "ctl";
        root.innerHTML = `<span class="ctl-label"></span><select></select>`;
        root.firstElementChild.textContent = label;
        const select = root.querySelector("select");
        for (const [key, text] of options)
            select.add(new Option(text, key));
        select.value = value;
        select.addEventListener("change", () => onChange(select.value));
        parent.append(root);
        return select;
    }
    Devices.picker = picker;
    function slider(parent, label, o, onInput) {
        const root = document.createElement("label");
        root.className = "ctl";
        root.innerHTML = `<span class="ctl-label"><span></span><output></output></span><input type="range">`;
        root.querySelector("span span").textContent = label;
        const input = root.querySelector("input");
        const output = root.querySelector("output");
        const span = Math.log(o.max / o.min);
        const toPosition = (v) => (o.log ? Math.log(v / o.min) / span : v);
        const fromPosition = (p) => {
            let v = o.log ? Number((o.min * Math.exp(p * span)).toPrecision(2)) : p;
            for (const s of o.snap ?? []) {
                if (Math.abs(toPosition(v) - toPosition(s)) < (o.log ? 0.015 : (o.max - o.min) * 0.015))
                    v = s;
            }
            return v;
        };
        input.min = String(o.log ? 0 : o.min);
        input.max = String(o.log ? 1 : o.max);
        input.step = String(o.log ? 0.001 : (o.step ?? 1));
        let value = o.value;
        const set = (v) => {
            value = v;
            input.value = String(toPosition(v));
            output.value = o.format(v);
            input.setAttribute("aria-valuetext", o.format(v));
        };
        input.addEventListener("input", () => {
            value = fromPosition(input.valueAsNumber);
            output.value = o.format(value);
            input.setAttribute("aria-valuetext", o.format(value));
            onInput(value);
        });
        set(value);
        parent.append(root);
        return { get: () => value, set };
    }
    Devices.slider = slider;
    function check(parent, label, value, onChange) {
        const root = document.createElement("label");
        root.className = "check";
        root.innerHTML = `<input type="checkbox"><span></span>`;
        root.querySelector("span").textContent = label;
        const input = root.querySelector("input");
        input.checked = value;
        input.addEventListener("change", () => onChange(input.checked));
        parent.append(root);
        return input;
    }
    Devices.check = check;
    function actions(parent) {
        const root = document.createElement("div");
        root.className = "actions";
        parent.append(root);
        return root;
    }
    Devices.actions = actions;
    function button(parent, text, onClick, primary = false) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = text;
        if (primary)
            b.className = "primary";
        b.addEventListener("click", onClick);
        parent.append(b);
        return b;
    }
    Devices.button = button;
    // ---------- numbers and words
    const SUPERSCRIPT = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺" };
    Devices.superscript = (text) => String(text).replace(/[0-9+-]/g, (c) => SUPERSCRIPT[c]);
    function fmt(n, digits = 3) {
        if (!Number.isFinite(n))
            return "–";
        if (n === 0)
            return "0";
        const a = Math.abs(n);
        if (a < 0.001 || a >= 1e9) {
            const [m, e] = n.toExponential(digits - 1).split("e");
            return `${m.replace("-", "−")} × 10${Devices.superscript(Number(e))}`;
        }
        const rounded = a >= 10 ** digits ? Math.round(n) : Number(n.toPrecision(digits));
        return rounded.toLocaleString("en-US", { maximumFractionDigits: 6 }).replace("-", "−");
    }
    Devices.fmt = fmt;
    Devices.fixed = (n, decimals) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace("-", "−");
    Devices.celsius = (kelvin) => {
        const c = Math.round(kelvin - 273.15);
        return `${(c || 0).toLocaleString("en-US").replace("-", "−")} °C`;
    };
    function duration(seconds) {
        if (seconds < 60)
            return `${fmt(seconds, 2)} s`;
        const total = Math.round(seconds);
        if (total < 3600)
            return `${Math.floor(total / 60)} min ${total % 60} s`;
        const minutes = Math.round(seconds / 60);
        if (minutes < 60 * 48)
            return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
        return `${fmt(seconds / 86400)} days`;
    }
    Devices.duration = duration;
    function element(symbol) {
        return ELEMENT_DATA.find((e) => e.s === symbol);
    }
    Devices.element = element;
    function species(name) {
        const s = Chem.species.find((c) => c.name === name);
        if (!s)
            throw new Error(`No thermodynamic data for ${name}`);
        return s;
    }
    Devices.species = species;
    Devices.molarMass = (atoms) => Object.entries(atoms).reduce((m, [e, n]) => m + element(e).weight * n, 0);
    /** CIE 1931 colour matching functions, using the fit by Wyman, Sloan and Shirley (2013). */
    function cie(nm) {
        const g = (mu, a, b) => Math.exp(-0.5 * ((nm - mu) / (nm < mu ? a : b)) ** 2);
        return [
            1.056 * g(599.8, 37.9, 31.0) + 0.362 * g(442.0, 16.0, 26.7) - 0.065 * g(501.1, 20.4, 26.2),
            0.821 * g(568.8, 46.9, 40.5) + 0.286 * g(530.9, 16.3, 31.1),
            1.217 * g(437.0, 11.8, 36.0) + 0.681 * g(459.0, 26.0, 13.8),
        ];
    }
    function toScreen([X, Y, Z]) {
        let c = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
        const low = Math.min(0, ...c);
        c = c.map((v) => v - low);
        const high = Math.max(...c) || 1;
        return c.map((v) => {
            const u = v / high;
            return Math.round(255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055));
        });
    }
    function wavelengthColour(nm) {
        const fade = nm < 420 ? 0.45 + (0.55 * (nm - 380)) / 40 : nm > 680 ? 0.45 + (0.55 * (780 - nm)) / 100 : 1;
        return toScreen(cie(nm)).map((v) => Math.round(v * Math.min(Math.max(fade, 0), 1)));
    }
    Devices.wavelengthColour = wavelengthColour;
    /** The colour a person sees when several wavelengths arrive together. */
    function mixedColour(lines) {
        const sum = [0, 0, 0];
        for (const [nm, power] of lines) {
            if (nm < 380 || nm > 780)
                continue;
            const c = cie(nm);
            for (let i = 0; i < 3; i++)
                sum[i] += c[i] * power;
        }
        return toScreen(sum);
    }
    Devices.mixedColour = mixedColour;
    Devices.css = (c, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
    function hex(colour) {
        const n = parseInt(colour.slice(1), 16);
        return [n >> 16, (n >> 8) & 255, n & 255];
    }
    Devices.hex = hex;
    Devices.blend = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    function roundRect(g, x, y, w, h, r) {
        g.beginPath();
        g.roundRect(x, y, w, h, r);
    }
    Devices.roundRect = roundRect;
})(Devices || (Devices = {}));
