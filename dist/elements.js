"use strict";
/** The Elements tab: a periodic table you can colour by category or by state at any temperature. */
var Elements;
(function (Elements) {
    const categories = {
        "Alkali metals": ["Alkali metals", "#f2b5a0"],
        "Alkaline earth metals": ["Alkaline earth metals", "#f3cf98"],
        "Transition metals": ["Transition metals", "#c7d5e3"],
        "Poor metals": ["Post-transition metals", "#b7d8c1"],
        Metalloids: ["Metalloids", "#dbe2a0"],
        Nonmetals: ["Nonmetals", "#a5dadd"],
        Halogens: ["Halogens", "#c5bfeb"],
        "Noble gases": ["Noble gases", "#e7b5d6"],
        Lanthanides: ["Lanthanides", "#e8c5ad"],
        Actinides: ["Actinides", "#d5b4a5"],
    };
    const phaseColours = {
        Solid: "#c3cfd9",
        Liquid: "#79b0e8",
        Gas: "#f6a37b",
        Unknown: "#f7f9fa",
    };
    let mode = "category";
    let kelvin = 298.15;
    let selected = ELEMENT_DATA[0];
    const byId = (id) => document.getElementById(id);
    function stateAt(e, T) {
        if (e.sublimes !== null)
            return T < e.sublimes ? "Solid" : "Gas";
        if (e.boil !== null && T >= e.boil)
            return "Gas";
        if (e.z === 2)
            return "Liquid"; // helium stays liquid down to absolute zero at 1 atm
        if (e.melt === null)
            return "Unknown";
        if (T < e.melt)
            return "Solid";
        return e.boil === null ? "Unknown" : "Liquid";
    }
    Elements.stateAt = stateAt;
    const celsius = (K) => `${Math.round(K - 273.15).toLocaleString("en-US")} °C`;
    const superscript = (s) => [...s].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join("");
    function place(e) {
        if (e.z >= 57 && e.z <= 71)
            return [9, e.z - 54];
        if (e.z >= 89 && e.z <= 103)
            return [10, e.z - 86];
        return [e.period, e.group];
    }
    const table = byId("ptable");
    const cells = ELEMENT_DATA.map((e) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        const [row, column] = place(e);
        cell.style.gridRow = String(row);
        cell.style.gridColumn = String(column);
        cell.innerHTML = `<small>${e.z}</small><b>${e.s}</b><span>${e.name}</span>`;
        cell.setAttribute("aria-label", e.name);
        cell.addEventListener("click", () => {
            selected = e;
            render();
            if (matchMedia("(max-width: 900px)").matches)
                byId("element-detail").scrollIntoView({ block: "nearest" });
        });
        table.append(cell);
        return cell;
    });
    for (const [row, text] of [[6, "57–71"], [7, "89–103"]]) {
        const gap = document.createElement("div");
        gap.className = "cell range";
        gap.style.gridRow = String(row);
        gap.style.gridColumn = "3";
        gap.textContent = text;
        table.append(gap);
    }
    function renderLegend() {
        const items = mode === "category" ? Object.values(categories) : Object.entries(phaseColours);
        byId("legend").replaceChildren(...items.map(([label, colour]) => {
            const li = document.createElement("li");
            li.innerHTML = `<i style="background:${colour}"></i>${label}`;
            return li;
        }));
    }
    function renderDetail() {
        const e = selected;
        const rows = [
            ["Category", categories[e.category]?.[0] ?? e.category],
            [e.massNumberOnly ? "Mass number (longest-lived)" : "Atomic weight", e.massNumberOnly ? String(Math.round(e.weight)) : String(Number(e.weight.toPrecision(6)))],
            ["Electron configuration", e.config.replace(/(\d[spdf])(\d*)/g, (_, orbital, n) => orbital + superscript(n || "1"))],
            ["Electronegativity", e.en === null ? "Unknown" : String(e.en)],
        ];
        if (e.sublimes !== null)
            rows.push(["Sublimes at", celsius(e.sublimes)]);
        else {
            rows.push(["Melts at", e.melt === null ? (e.z === 2 ? "Doesn't freeze at 1 atm" : "Unknown") : celsius(e.melt)]);
            rows.push(["Boils at", e.boil === null ? "Unknown" : celsius(e.boil)]);
        }
        rows.push([`At ${celsius(kelvin)}`, stateAt(e, kelvin)], ["Density", e.density === null ? "Unknown" : `${Number(e.density.toPrecision(4))} g/cm³`], ["Oxidation states", e.ox.length ? e.ox.map((n) => (n > 0 ? `+${n}` : String(n).replace("-", "−"))).join(", ") : "None common"], ["Radioactive", e.radioactive ? "Yes" : "No"]);
        const panel = byId("element-detail");
        panel.innerHTML = `
      <div class="badge" style="background:${categories[e.category]?.[1] ?? "#ddd"}"><small>${e.z}</small><b>${e.s}</b></div>
      <h2>${e.name}</h2>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      <button type="button" class="primary wide">Add to Lab</button>
      ${Chem.supported.has(e.s) ? "" : `<p class="note">NASA's reaction data doesn't cover ${e.name.toLowerCase()}. The Lab can list its possible compounds, but it can't calculate a reaction with it.</p>`}`;
        panel.querySelector("button").addEventListener("click", () => {
            Lab.add(e.s);
            App.show("lab/chamber");
        });
    }
    function render() {
        cells.forEach((cell, i) => {
            const e = ELEMENT_DATA[i];
            cell.style.background = mode === "category" ? (categories[e.category]?.[1] ?? "#ddd") : phaseColours[stateAt(e, kelvin)];
            cell.classList.toggle("selected", e === selected);
        });
        renderDetail();
    }
    const slider = byId("temp-slider");
    const readout = byId("temp-readout");
    const toKelvin = (x) => x * x * 6000;
    const fromKelvin = (K) => Math.sqrt(K / 6000);
    function setKelvin(K) {
        kelvin = K;
        readout.textContent = celsius(K);
        render();
    }
    slider.value = String(fromKelvin(kelvin));
    slider.addEventListener("input", () => setKelvin(toKelvin(Number(slider.value))));
    byId("room-temp").addEventListener("click", () => {
        slider.value = String(fromKelvin(298.15));
        setKelvin(298.15);
    });
    document.querySelectorAll("[data-colour]").forEach((button) => {
        button.addEventListener("click", () => {
            mode = button.dataset["colour"];
            document.querySelectorAll("[data-colour]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
            byId("temp-control").hidden = mode !== "state";
            renderLegend();
            render();
        });
    });
    renderLegend();
    setKelvin(kelvin);
})(Elements || (Elements = {}));
