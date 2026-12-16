"use strict";
/** The Lab tab: choose elements and conditions, then calculate what they turn into. */
var Lab;
(function (Lab) {
    const PAIRED = new Set(["H", "N", "O", "F", "Cl", "Br", "I"]);
    const ATM_KPA = 101.325;
    const presets = [
        { name: "Water", slots: [{ symbol: "H", moles: 2 }, { symbol: "O", moles: 1 }], air: 0, celsius: 25, kPa: ATM_KPA, insulated: false },
        { name: "Hydrogen flame", slots: [{ symbol: "H", moles: 2 }, { symbol: "O", moles: 1 }], air: 0, celsius: 25, kPa: ATM_KPA, insulated: true },
        { name: "Table salt", slots: [{ symbol: "Na", moles: 2 }, { symbol: "Cl", moles: 1 }], air: 0, celsius: 25, kPa: ATM_KPA, insulated: false },
        { name: "Rust", slots: [{ symbol: "Fe", moles: 4 }, { symbol: "O", moles: 3 }], air: 0, celsius: 25, kPa: ATM_KPA, insulated: false },
        { name: "Ammonia plant", slots: [{ symbol: "N", moles: 1 }, { symbol: "H", moles: 3 }], air: 0, celsius: 450, kPa: 20000, insulated: false },
        { name: "Lime kiln", slots: [{ symbol: "Ca", moles: 1 }, { symbol: "C", moles: 1 }, { symbol: "O", moles: 1.5 }], air: 0, celsius: 1000, kPa: ATM_KPA, insulated: false },
    ];
    const byId = (id) => document.getElementById(id);
    const info = (symbol) => ELEMENT_DATA.find((e) => e.s === symbol);
    const atomsPer = (symbol) => (PAIRED.has(symbol) ? 2 : 1);
    const formOf = (symbol) => (PAIRED.has(symbol) ? `${symbol}₂` : symbol);
    let slots = [];
    const slotList = byId("lab-slots");
    const addSelect = byId("lab-add");
    const airInput = byId("lab-air");
    const tempInput = byId("lab-temp");
    const pressureInput = byId("lab-pressure");
    const message = byId("lab-message");
    const results = byId("lab-results");
    const combos = byId("lab-combos");
    const runButton = byId("lab-run");
    function num(n) {
        if (n === 0)
            return "0";
        const a = Math.abs(n);
        if (a < 0.001 || a >= 1e6)
            return n.toExponential(2).replace("e+", "e");
        return Number(n.toPrecision(3)).toLocaleString("en-US", { maximumFractionDigits: 6 });
    }
    const degrees = (K) => `${Math.round(K - 273.15).toLocaleString("en-US")} °C`;
    // ---------- inputs
    function renderSlots() {
        slotList.replaceChildren(...slots.map((slot) => {
            const e = info(slot.symbol);
            const li = document.createElement("li");
            li.innerHTML = `
          <span class="chip" style="--atom:${e.color}">${formOf(e.s)}</span>
          <span class="who">${e.name}</span>
          <label><input type="number" min="0" step="any" value="${slot.moles}" aria-label="Moles of ${e.name}"> mol</label>
          <button type="button" aria-label="Remove ${e.name}">×</button>`;
            const input = li.querySelector("input");
            input.addEventListener("input", () => {
                slot.moles = Math.max(input.valueAsNumber || 0, 0);
                invalidate();
            });
            li.querySelector("button").addEventListener("click", () => {
                slots = slots.filter((s) => s !== slot);
                renderSlots();
                invalidate();
            });
            return li;
        }));
        renderCombos();
    }
    function add(symbol) {
        if (!slots.some((s) => s.symbol === symbol))
            slots.push({ symbol, moles: 1 });
        renderSlots();
        invalidate();
    }
    Lab.add = add;
    function group(label, list) {
        const g = document.createElement("optgroup");
        g.label = label;
        for (const e of [...list].sort((a, b) => a.name.localeCompare(b.name))) {
            const o = document.createElement("option");
            o.value = e.s;
            o.textContent = `${e.name} (${e.s})`;
            g.append(o);
        }
        return g;
    }
    addSelect.append(group("Full reaction data", ELEMENT_DATA.filter((e) => Chem.supported.has(e.s))), group("Possible compounds only", ELEMENT_DATA.filter((e) => !Chem.supported.has(e.s))));
    addSelect.addEventListener("change", () => {
        if (addSelect.value)
            add(addSelect.value);
        addSelect.value = "";
    });
    byId("lab-presets").append(...presets.map((p) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = p.name;
        b.addEventListener("click", () => {
            slots = p.slots.map((s) => ({ ...s }));
            airInput.value = String(p.air);
            tempInput.value = String(p.celsius);
            pressureInput.value = String(p.kPa);
            document.querySelector(`input[name="lab-mode"][value="${p.insulated ? "insulated" : "hold"}"]`).checked = true;
            renderSlots();
            invalidate();
            run();
        });
        return b;
    }));
    byId("lab-use-air").addEventListener("click", () => {
        const km = Math.min(Math.max(byId("lab-altitude").valueAsNumber || 0, 0), 80);
        const air = Atmosphere.at(km * 1000);
        const T = Math.max(air.temperature, Chem.T_MIN);
        tempInput.value = (T - 273.15).toFixed(1);
        pressureInput.value = String(Number((air.pressure / 1000).toPrecision(4)));
        invalidate();
    });
    for (const input of [airInput, tempInput, pressureInput])
        input.addEventListener("input", invalidate);
    document.querySelectorAll('input[name="lab-mode"]').forEach((r) => r.addEventListener("change", invalidate));
    // ---------- the calculation
    /** Today's dry air, the four gases that matter for a reaction, as mole fractions. */
    const airMix = (() => {
        const pick = ["N₂", "O₂", "Ar", "CO₂"].map((f) => Atmosphere.gases.find((g) => g.formula === f).fraction);
        const sum = pick.reduce((a, b) => a + b, 0);
        const [n2, o2, ar, co2] = pick.map((x) => x / sum);
        return {
            atoms: { N: 2 * n2, O: 2 * o2 + 2 * co2, Ar: ar, C: co2 },
            species: [["N2", n2], ["O2", o2], ["Ar", ar], ["CO2", co2]],
        };
    })();
    function invalidate() {
        message.textContent = "";
        results.replaceChildren();
        Chamber.show(reactantParticles(), readKelvin() ?? 298, "Before");
    }
    function readKelvin() {
        const K = tempInput.valueAsNumber + 273.15;
        return Number.isFinite(K) ? K : null;
    }
    function reactantParticles() {
        const items = slots
            .filter((s) => s.moles > 0)
            .map((s) => ({
            atoms: { [s.symbol]: atomsPer(s.symbol) },
            phase: { Solid: "solid", Liquid: "liquid", Gas: "gas", Unknown: "solid" }[Elements.stateAt(info(s.symbol), readKelvin() ?? 298)],
            moles: s.moles,
        }));
        const air = airInput.valueAsNumber || 0;
        if (air > 0) {
            items.push({ atoms: { N: 2 }, phase: "gas", moles: air * 0.78 }, { atoms: { O: 2 }, phase: "gas", moles: air * 0.21 });
        }
        return items;
    }
    function fail(text) {
        message.textContent = text;
    }
    function run() {
        message.textContent = "";
        results.replaceChildren();
        const inputs = slots.filter((s) => s.moles > 0);
        const air = Math.max(airInput.valueAsNumber || 0, 0);
        if (!inputs.length && !air)
            return fail("Add at least one element, with more than 0 mol.");
        const unknown = inputs.filter((s) => !Chem.supported.has(s.symbol));
        if (unknown.length)
            return fail(`NASA's data doesn't cover ${unknown.map((s) => info(s.symbol).name.toLowerCase()).join(" or ")}, so this reaction can't be calculated. You can still see the possible compounds below.`);
        const Tin = readKelvin();
        if (Tin === null || Tin < Chem.T_MIN || Tin > Chem.T_MAX)
            return fail("Set a temperature between −73 °C and 5,726 °C. That's the range the data is good for.");
        const P = pressureInput.valueAsNumber * 1000;
        if (!(P >= 1 && P <= 1e8))
            return fail("Set a pressure between 0.001 kPa and 100,000 kPa.");
        const insulated = document.querySelector('input[name="lab-mode"]:checked').value === "insulated";
        runButton.disabled = true;
        message.textContent = "Calculating…";
        // Give the browser a moment to paint the message before the maths blocks it.
        setTimeout(() => {
            try {
                const atoms = {};
                let Hin = 0;
                const reactants = [];
                for (const s of inputs) {
                    const n = s.moles * atomsPer(s.symbol);
                    atoms[s.symbol] = (atoms[s.symbol] ?? 0) + n;
                    const alone = Chem.equilibrate({ [s.symbol]: n }, Tin, P);
                    Hin += alone.H;
                    const main = alone.amounts[0];
                    const mark = main ? Names.describe(main.species).mark : "s";
                    reactants.push(`${s.moles === 1 ? "" : num(s.moles) + " "}${formOf(s.symbol)}(${mark})`);
                }
                if (air > 0) {
                    for (const [e, n] of Object.entries(airMix.atoms))
                        atoms[e] = (atoms[e] ?? 0) + n * air;
                    for (const [name, x] of airMix.species) {
                        const sp = Chem.species.find((c) => c.gas && c.name.toUpperCase() === name.toUpperCase());
                        Hin += air * x * Chem.properties(sp, Tin).h;
                    }
                    reactants.push(`${num(air)} mol air`);
                }
                const out = insulated ? Chem.equilibrateInsulated(atoms, Hin, P) : Chem.equilibrate(atoms, Tin, P);
                if (out === "too hot")
                    return fail("This would heat itself past 6,000 K (5,727 °C), which is beyond what the data covers.");
                if (out === "too cold")
                    return fail("This would cool itself below −73 °C, which is beyond what the data covers.");
                message.textContent = "";
                renderResults(out, { reactants, Tin, Hin, insulated, P });
            }
            catch (error) {
                console.error(error);
                fail("That calculation failed. Try different amounts or conditions.");
            }
            finally {
                runButton.disabled = false;
            }
        }, 30);
    }
    runButton.addEventListener("click", run);
    function renderResults(state, ctx) {
        const total = state.amounts.reduce((sum, a) => sum + a.moles, 0);
        const described = state.amounts.map((a) => ({ ...a, d: Names.describe(a.species) }));
        const main = described.filter((a) => a.moles / total >= 0.005).slice(0, 6);
        const label = (a) => {
            const name = a.d.name ? a.d.name.replace(/^./, (c) => c.toLowerCase()) : a.d.formula;
            return a.d.phase === "gas" ? name : `${a.d.phase} ${name}`;
        };
        const big = described.filter((a) => a.moles / total >= 0.05).slice(0, 3).map(label);
        const headline = big.length === 1
            ? big[0].replace(/^[a-z](?=[a-z])/, (c) => c.toUpperCase())
            : `Mostly ${big[0]}, with ${big.slice(1).join(" and ")}`;
        const equation = `${ctx.reactants.join(" + ")} → ${main.map((a) => `${Math.abs(a.moles - 1) < 0.0005 ? "" : num(a.moles) + " "}${a.d.formula}(${a.d.mark})`).join(" + ")}`;
        let energy, detail;
        if (ctx.insulated) {
            const change = state.T - ctx.Tin;
            energy = Math.abs(change) < 1 ? `Stays at ${degrees(state.T)}` : `${change > 0 ? "Heats" : "Cools"} itself to ${degrees(state.T)}`;
            detail = `Started at ${degrees(ctx.Tin)}, with no heat allowed in or out.`;
        }
        else {
            const kJ = (ctx.Hin - state.H) / 1000;
            energy = Math.abs(kJ) < 0.05 ? "No heat given off or taken in" : `${kJ > 0 ? "Releases" : "Absorbs"} ${num(Math.abs(kJ))} kJ`;
            detail = `Held at ${degrees(state.T)}${kJ > 0.05 ? ". That heat has to go somewhere." : kJ < -0.05 ? ". You have to supply that heat." : "."}`;
        }
        const shown = described.filter((a) => a.moles / total >= 1e-6);
        const hidden = described.length - shown.length;
        const rows = shown
            .map((a) => {
            const grams = a.moles * Object.entries(a.species.atoms).reduce((m, [e, n]) => m + info(e).weight * n, 0);
            return `<tr><th scope="row">${a.d.name ? `${a.d.name}<small>${a.d.formula}</small>` : a.d.formula}</th><td>${a.d.phase}</td><td>${num(a.moles)}</td><td>${num(grams)}</td></tr>`;
        })
            .join("");
        results.innerHTML = `
      <h2>${headline}</h2>
      <p class="equation">${equation}</p>
      <p class="energy"><b>${energy}</b> ${detail}</p>
      <div class="scroll"><table>
        <thead><tr><th scope="col">What's in the box</th><th scope="col">State</th><th scope="col">Moles</th><th scope="col">Grams</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      ${hidden > 0 ? `<p class="note">Plus ${hidden} more in trace amounts (under one part per million).</p>` : ""}
      <p class="note">This is where the mix settles given enough time. It doesn't tell you how fast: many reactions need a spark, heat or a catalyst before anything happens.${ctx.P > 1e7 ? " At this pressure real gases stop behaving ideally, so expect the amounts to be off somewhat." : ""}</p>`;
        Chamber.react(described.map((a) => ({ atoms: a.species.atoms, phase: a.d.phase, moles: a.moles })), state.T, `After, at ${degrees(state.T)}`);
    }
    // ---------- every combination
    function compositionKey(atoms) {
        return Object.keys(atoms).sort().map((e) => `${e}${atoms[e]}`).join(".");
    }
    const reference = new Map();
    function referenceFor(symbol) {
        let ref = reference.get(symbol);
        if (!ref) {
            ref = { h: 0, g: Infinity };
            for (const s of Chem.species) {
                const keys = Object.keys(s.atoms);
                if (keys.length !== 1 || keys[0] !== symbol || s.low > 298.15 || s.high < 298.15)
                    continue;
                const p = Chem.properties(s, 298.15);
                const g = (p.h - 298.15 * p.s) / s.atoms[symbol];
                if (g < ref.g)
                    ref = { h: p.h / s.atoms[symbol], g };
            }
            reference.set(symbol, ref);
        }
        return ref;
    }
    function gcd(a, b) {
        return b ? gcd(b, a % b) : a;
    }
    function renderCombos() {
        combos.replaceChildren();
        const symbols = slots.map((s) => s.symbol);
        if (symbols.length < 2) {
            combos.innerHTML = `<p class="note">Add two or more elements to see every compound they can make.</p>`;
            return;
        }
        const known = new Map();
        for (const s of Chem.species) {
            const keys = Object.keys(s.atoms);
            if (keys.length < 2 || !keys.every((e) => symbols.includes(e)) || s.low > 298.15 || s.high < 298.15)
                continue;
            const p = Chem.properties(s, 298.15);
            let dG = p.h - 298.15 * p.s;
            for (const e of keys)
                dG -= s.atoms[e] * referenceFor(e).g;
            const d = Names.describe(s);
            const key = d.formula;
            const seen = known.get(key);
            if (!seen || dG < seen.dG)
                known.set(key, { d, dG, size: keys.reduce((n, e) => n + s.atoms[e], 0) });
        }
        const knownKeys = new Set(Chem.species
            .filter((s) => Object.keys(s.atoms).every((e) => symbols.includes(e)))
            .map((s) => compositionKey(s.atoms)));
        const paper = new Map();
        for (const a of symbols) {
            for (const b of symbols) {
                if (a === b)
                    continue;
                const A = info(a), B = info(b);
                if (A.en !== null && B.en !== null && A.en >= B.en)
                    continue;
                for (const plus of A.ox.filter((n) => n > 0)) {
                    for (const minus of B.ox.filter((n) => n < 0)) {
                        const d = gcd(plus, -minus);
                        const na = -minus / d, nb = plus / d;
                        const atoms = { [a]: na, [b]: nb };
                        if (knownKeys.has(compositionKey(atoms)))
                            continue;
                        paper.set(compositionKey(atoms), Names.subscript(`${a}${na > 1 ? na : ""}${b}${nb > 1 ? nb : ""}`));
                    }
                }
            }
        }
        const list = [...known.values()].sort((x, y) => x.dG / x.size - y.dG / y.size);
        const items = [
            ...list.map((c) => {
                const kJ = c.dG / 1000;
                return `<li><span>${c.d.name ? `${c.d.name}<small>${c.d.formula}</small>` : c.d.formula}</span><span class="num">${kJ > 0 ? "+" : "−"}${num(Math.abs(kJ))} kJ/mol</span><span class="tag ${kJ < 0 ? "ok" : "costly"}">${kJ < 0 ? "Forms downhill" : "Takes energy to make"}</span></li>`;
            }),
            ...[...paper.values()].map((f) => `<li><span>${f}</span><span class="num"></span><span class="tag paper">On paper only, no data</span></li>`),
        ];
        const count = items.length;
        combos.innerHTML = `
      <h3>${count ? `${count} possible combination${count === 1 ? "" : "s"}` : "No known combinations"}</h3>
      ${count ? `<p class="note">The number is the Gibbs energy of formation at 25 °C. Negative means the compound is more stable than the separate elements. “On paper” means the charges balance, which doesn't prove the compound exists.</p>` : `<p class="note">These elements have no compounds in the data and no formulas where their usual charges balance.</p>`}
      <ul class="combos">${items.join("")}</ul>`;
        if (count > 12) {
            const ul = combos.querySelector("ul");
            ul.classList.add("short");
            const more = document.createElement("button");
            more.type = "button";
            more.textContent = `Show all ${count}`;
            more.addEventListener("click", () => {
                const short = ul.classList.toggle("short");
                more.textContent = short ? `Show all ${count}` : "Show fewer";
            });
            combos.append(more);
        }
    }
    slots = presets[0].slots.map((s) => ({ ...s }));
    renderSlots();
    invalidate();
})(Lab || (Lab = {}));
