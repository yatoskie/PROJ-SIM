"use strict";
/** Turning NASA species names like "NaCL(s)" into something a person can read. */
var Names;
(function (Names) {
    const common = {
        H2O: "Water", H2O2: "Hydrogen peroxide", OH: "Hydroxyl radical", HO2: "Hydroperoxyl radical", O3: "Ozone",
        CO: "Carbon monoxide", CO2: "Carbon dioxide", CH4: "Methane", C2H6: "Ethane", C2H4: "Ethylene", C2H2: "Acetylene",
        C3H8: "Propane", C6H6: "Benzene", CH3OH: "Methanol", CH2O: "Formaldehyde", HCN: "Hydrogen cyanide",
        NH3: "Ammonia", NO: "Nitric oxide", NO2: "Nitrogen dioxide", N2O: "Nitrous oxide", N2H4: "Hydrazine", HNO3: "Nitric acid",
        SO: "Sulfur monoxide", SO2: "Sulfur dioxide", SO3: "Sulfur trioxide", H2S: "Hydrogen sulfide", H2SO4: "Sulfuric acid", CS2: "Carbon disulfide",
        HCl: "Hydrogen chloride", HF: "Hydrogen fluoride", HBr: "Hydrogen bromide", HI: "Hydrogen iodide", HOCl: "Hypochlorous acid",
        NaCl: "Sodium chloride (table salt)", NaF: "Sodium fluoride", NaBr: "Sodium bromide", NaI: "Sodium iodide",
        NaOH: "Sodium hydroxide", Na2O: "Sodium oxide", Na2O2: "Sodium peroxide", NaO2: "Sodium superoxide",
        Na2CO3: "Sodium carbonate", Na2SO4: "Sodium sulfate", Na2S: "Sodium sulfide", NaCN: "Sodium cyanide",
        KCl: "Potassium chloride", KF: "Potassium fluoride", KOH: "Potassium hydroxide", K2O: "Potassium oxide",
        KO2: "Potassium superoxide", K2CO3: "Potassium carbonate", K2SO4: "Potassium sulfate",
        LiH: "Lithium hydride", LiF: "Lithium fluoride", LiCl: "Lithium chloride", LiOH: "Lithium hydroxide", Li2O: "Lithium oxide", Li3N: "Lithium nitride",
        BeO: "Beryllium oxide", MgO: "Magnesium oxide", MgCl2: "Magnesium chloride", MgF2: "Magnesium fluoride", MgS: "Magnesium sulfide",
        MgCO3: "Magnesium carbonate", MgSO4: "Magnesium sulfate", MgO2H2: "Magnesium hydroxide", MgSiO3: "Magnesium silicate (enstatite)", Mg2SiO4: "Magnesium silicate (forsterite)",
        CaO: "Calcium oxide (quicklime)", CaCO3: "Calcium carbonate (limestone)", CaO2H2: "Calcium hydroxide (slaked lime)",
        CaCl2: "Calcium chloride", CaF2: "Calcium fluoride (fluorite)", CaS: "Calcium sulfide", CaSO4: "Calcium sulfate",
        SrO: "Strontium oxide", BaO: "Barium oxide", BaO2H2: "Barium hydroxide", SrO2H2: "Strontium hydroxide",
        Al2O3: "Aluminum oxide", AlN: "Aluminum nitride", AlCl3: "Aluminum chloride", AlF3: "Aluminum fluoride",
        B2O3: "Boron oxide", BN: "Boron nitride", BF3: "Boron trifluoride",
        SiO2: "Silicon dioxide (quartz)", SiO: "Silicon monoxide", SiC: "Silicon carbide", Si3N4: "Silicon nitride", SiH4: "Silane", SiF4: "Silicon tetrafluoride", SiCl4: "Silicon tetrachloride",
        PH3: "Phosphine", P4O10: "Phosphorus pentoxide", PCl3: "Phosphorus trichloride", PF3: "Phosphorus trifluoride",
        FeO: "Iron(II) oxide", Fe2O3: "Iron(III) oxide (rust)", Fe3O4: "Iron(II,III) oxide (magnetite)",
        FeS: "Iron(II) sulfide", FeS2: "Iron disulfide (pyrite)", FeCl2: "Iron(II) chloride", FeCl3: "Iron(III) chloride", FeSO4: "Iron(II) sulfate",
        "Fe(OH)2": "Iron(II) hydroxide", "Fe(OH)3": "Iron(III) hydroxide", Fe2S3O12: "Iron(III) sulfate",
        CuO: "Copper(II) oxide", Cu2O: "Copper(I) oxide", CuSO4: "Copper(II) sulfate", CuO2H2: "Copper(II) hydroxide", CuF2: "Copper(II) fluoride",
        TiO: "Titanium(II) oxide", TiO2: "Titanium dioxide", Ti2O3: "Titanium(III) oxide", TiN: "Titanium nitride", TiC: "Titanium carbide", TiCl4: "Titanium tetrachloride",
        Cr2O3: "Chromium(III) oxide", CrN: "Chromium nitride", V2O5: "Vanadium pentoxide", V2O3: "Vanadium(III) oxide", VN: "Vanadium nitride",
        NiS: "Nickel sulfide", NiS2: "Nickel disulfide", ZnSO4: "Zinc sulfate", ZrO2: "Zirconium dioxide", ZrN: "Zirconium nitride",
        Nb2O5: "Niobium pentoxide", NbO2: "Niobium dioxide", Ta2O5: "Tantalum pentoxide", TaC: "Tantalum carbide",
        PbO: "Lead(II) oxide", PbO2: "Lead dioxide", PbS: "Lead sulfide (galena)", PbCl2: "Lead chloride",
        HgO: "Mercury(II) oxide", HgBr2: "Mercury(II) bromide", CsCl: "Cesium chloride", CsF: "Cesium fluoride", CsOH: "Cesium hydroxide",
        NH4Cl: "Ammonium chloride",
    };
    /** NASA writes some hydroxides and sulfates with the atoms in an unusual order. */
    const tidy = {
        MgO2H2: "Mg(OH)2", CaO2H2: "Ca(OH)2", BaO2H2: "Ba(OH)2", SrO2H2: "Sr(OH)2", CuO2H2: "Cu(OH)2", BeO2H2: "Be(OH)2",
        Fe2S3O12: "Fe2(SO4)3",
    };
    Names.subscript = (formula) => formula.replace(/([A-Za-z)])(\d+)/g, (_, before, digits) => before + [...digits].map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]).join(""));
    function describe(s) {
        let raw = s.name;
        let phase = s.gas ? "gas" : "solid";
        if (!s.gas) {
            const match = raw.match(/^(.*)\(([^()]*)\)(,.*)?$/);
            if (match) {
                raw = match[1];
                if (match[2] === "L")
                    phase = "liquid";
            }
        }
        const plain = raw.split(",")[0].replace(/AL/g, "Al").replace(/CL/g, "Cl");
        const elements = Object.keys(s.atoms);
        let name = common[plain] ?? null;
        if (elements.length === 1) {
            const info = ELEMENT_DATA.find((e) => e.s === elements[0]);
            const count = s.atoms[info.s];
            const paired = ["H", "N", "O", "F", "Cl", "Br", "I"].includes(info.s);
            if (plain === "O3")
                name = "Ozone";
            else if (s.gas && paired && count === 1)
                name = `Atomic ${info.name.toLowerCase()}`;
            else if (s.gas && !paired && count === 1 && info.category !== "Noble gases")
                name = `${info.name} vapor`;
            else
                name = info.name;
        }
        return {
            formula: Names.subscript(tidy[plain] ?? plain),
            name,
            phase,
            mark: phase === "gas" ? "g" : phase === "liquid" ? "l" : "s",
        };
    }
    Names.describe = describe;
})(Names || (Names = {}));
