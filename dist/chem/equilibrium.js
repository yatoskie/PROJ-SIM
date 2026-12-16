"use strict";
/**
 * Chemical equilibrium by Gibbs free energy minimisation.
 *
 * Given how many moles of each atom are in the box, a temperature and a pressure,
 * this finds the mix of substances with the lowest possible Gibbs energy. That is
 * the same question NASA CEA and Cantera answer, using the same NASA data.
 *
 * Model: one ideal-gas phase plus any number of pure solids and liquids.
 *
 * Method: the problem is convex, so we solve its dual with a log-barrier Newton
 * method. The unknowns are one "element potential" π per element:
 *
 *     maximise  b·π
 *     subject to  Σ_gas exp(a_j·π − g_j) ≤ 1     (the gas phase)
 *                 a_c·π ≤ g_c                    (each solid or liquid)
 *
 * The multipliers on those constraints are the amounts of each phase.
 */
var Chem;
(function (Chem) {
    Chem.R = 8.31446261815324; // J/(mol·K)
    Chem.T_MIN = 200;
    Chem.T_MAX = 6000;
    function compoundKey(atoms) {
        return Object.keys(atoms).sort().map((e) => e + atoms[e]).join(".");
    }
    Chem.species = (() => {
        const all = THERMO_DATA.map((record) => ({
            name: record.n,
            atoms: record.c,
            gas: record.g === 1,
            low: record.g === 1 ? Chem.T_MIN : record.r[0],
            high: record.g === 1 ? Chem.T_MAX : record.r[record.r.length - 1],
            record,
        }));
        // Many tables start at 298 or 300 K. Let the coldest phase of each compound
        // reach down to T_MIN so it doesn't vanish on a cold day.
        const coldest = new Map();
        for (const s of all) {
            if (s.gas)
                continue;
            const key = compoundKey(s.atoms);
            const seen = coldest.get(key);
            if (!seen || s.low < seen.low)
                coldest.set(key, s);
        }
        for (const s of coldest.values())
            if (s.low <= 320)
                s.low = Chem.T_MIN;
        return all;
    })();
    Chem.supported = new Set(Chem.species.flatMap((s) => Object.keys(s.atoms)));
    /** Molar enthalpy (J/mol) and entropy (J/mol/K, at the reference pressure). */
    function properties(s, T) {
        const { r, k, m } = s.record;
        let i = 0;
        while (i < k.length - 1 && T > r[i + 1])
            i++;
        const a = k[i];
        const L = Math.log(T);
        if (m === 9) {
            const [a1, a2, a3, a4, a5, a6, a7, a8, a9] = a;
            return {
                h: Chem.R * T * (-a1 / T ** 2 + (a2 * L) / T + a3 + (a4 * T) / 2 + (a5 * T ** 2) / 3 + (a6 * T ** 3) / 4 + (a7 * T ** 4) / 5 + a8 / T),
                s: Chem.R * (-a1 / (2 * T ** 2) - a2 / T + a3 * L + a4 * T + (a5 * T ** 2) / 2 + (a6 * T ** 3) / 3 + (a7 * T ** 4) / 4 + a9),
            };
        }
        const [a1, a2, a3, a4, a5, a6, a7] = a;
        return {
            h: Chem.R * T * (a1 + (a2 * T) / 2 + (a3 * T ** 2) / 3 + (a4 * T ** 3) / 4 + (a5 * T ** 4) / 5 + a6 / T),
            s: Chem.R * (a1 * L + a2 * T + (a3 * T ** 2) / 2 + (a4 * T ** 3) / 3 + (a5 * T ** 4) / 4 + a7),
        };
    }
    Chem.properties = properties;
    /** Solve M x = y for a small dense matrix. */
    function solve(M, y) {
        const n = y.length;
        const scale = M.map((row, i) => 1 / Math.sqrt(Math.abs(row[i]) || 1));
        const A = M.map((row, i) => [...row.map((v, j) => v * scale[i] * scale[j] + (i === j ? 1e-13 : 0)), y[i] * scale[i]]);
        for (let c = 0; c < n; c++) {
            let best = c;
            for (let i = c + 1; i < n; i++)
                if (Math.abs(A[i][c]) > Math.abs(A[best][c]))
                    best = i;
            [A[c], A[best]] = [A[best], A[c]];
            const pivot = A[c][c] || 1e-300;
            for (let i = c + 1; i < n; i++) {
                const f = A[i][c] / pivot;
                if (f === 0)
                    continue;
                for (let j = c; j <= n; j++)
                    A[i][j] -= f * A[c][j];
            }
        }
        const x = new Array(n).fill(0);
        for (let i = n - 1; i >= 0; i--) {
            let v = A[i][n];
            for (let j = i + 1; j < n; j++)
                v -= A[i][j] * x[j];
            x[i] = v / (A[i][i] || 1e-300);
        }
        return x.map((v, i) => v * scale[i]);
    }
    /**
     * @param atoms moles of each element's atoms, e.g. { H: 4, O: 2 }
     * @param T kelvin
     * @param P pascals
     */
    function equilibrate(atoms, T, P) {
        const elements = Object.keys(atoms).filter((e) => atoms[e] > 0);
        const total = elements.reduce((sum, e) => sum + atoms[e], 0);
        if (total <= 0)
            return { T, P, amounts: [], H: 0 };
        const b = elements.map((e) => atoms[e] / total);
        const m = elements.length;
        const usable = Chem.species.filter((s) => T >= s.low && T <= s.high && Object.keys(s.atoms).every((e) => (atoms[e] ?? 0) > 0));
        const gas = usable.filter((s) => s.gas);
        const cond = usable.filter((s) => !s.gas);
        const row = (s) => elements.map((e) => s.atoms[e] ?? 0);
        const gibbs = (s) => {
            const p = properties(s, T);
            return (p.h - T * p.s) / (Chem.R * T) + (s.gas ? Math.log(P / s.record.p) : 0);
        };
        const ag = gas.map(row), gg = gas.map(gibbs);
        const ac = cond.map(row), gc = cond.map(gibbs);
        const dot = (a, x) => {
            let v = 0;
            for (let i = 0; i < m; i++)
                v += a[i] * x[i];
            return v;
        };
        // A starting point that is strictly inside every constraint.
        const pi = new Array(m).fill(Infinity);
        const margin = Math.log(usable.length + 1) + 5;
        const all = [...ag, ...ac], allG = [...gg, ...gc];
        all.forEach((a, j) => {
            const n = a.reduce((x, y) => x + y, 0);
            a.forEach((v, i) => {
                if (v > 0)
                    pi[i] = Math.min(pi[i], (allG[j] - margin) / n);
            });
        });
        for (let i = 0; i < m; i++)
            pi[i] = pi[i] - 1;
        const e = new Array(gas.length);
        const gasTerm = (x) => {
            let max = -Infinity;
            for (let j = 0; j < gas.length; j++) {
                e[j] = dot(ag[j], x) - gg[j];
                if (e[j] > max)
                    max = e[j];
            }
            let sum = 0;
            for (let j = 0; j < gas.length; j++)
                sum += Math.exp(e[j] - max);
            return max + Math.log(sum);
        };
        const value = (x, t) => {
            let f = -t * dot(b, x);
            if (gas.length) {
                const L = gasTerm(x);
                if (!(L < 0))
                    return Infinity;
                f -= Math.log(-L);
            }
            for (let c = 0; c < cond.length; c++) {
                const s = gc[c] - dot(ac[c], x);
                if (!(s > 0))
                    return Infinity;
                f -= Math.log(s);
            }
            return f;
        };
        let t = 1;
        for (;; t *= 8) {
            for (let iter = 0; iter < 400; iter++) {
                const grad = b.map((v) => -t * v);
                const hess = Array.from({ length: m }, () => new Array(m).fill(0));
                if (gas.length) {
                    const L = gasTerm(pi);
                    const gl = new Array(m).fill(0);
                    for (let j = 0; j < gas.length; j++) {
                        const p = Math.exp(e[j] - L);
                        if (p < 1e-300)
                            continue;
                        const a = ag[j];
                        for (let i = 0; i < m; i++) {
                            if (!a[i])
                                continue;
                            gl[i] += p * a[i];
                            for (let q = 0; q < m; q++)
                                hess[i][q] += (p * a[i] * a[q]) / -L;
                        }
                    }
                    for (let i = 0; i < m; i++) {
                        grad[i] += gl[i] / -L;
                        for (let q = 0; q < m; q++)
                            hess[i][q] += gl[i] * gl[q] * (1 / (L * L) - 1 / -L);
                    }
                }
                for (let c = 0; c < cond.length; c++) {
                    const a = ac[c];
                    const s = gc[c] - dot(a, pi);
                    for (let i = 0; i < m; i++) {
                        if (!a[i])
                            continue;
                        grad[i] += a[i] / s;
                        for (let q = 0; q < m; q++)
                            hess[i][q] += (a[i] * a[q]) / (s * s);
                    }
                }
                for (let i = 0; i < m; i++)
                    hess[i][i] += 1e-10;
                const step = solve(hess, grad.map((v) => -v));
                const slope = dot(grad, step);
                if (-slope < 1e-10)
                    break;
                const f0 = value(pi, t);
                // Far from the answer the curvature can nearly vanish, so cap how far one step may jump.
                let alpha = Math.min(1, 15 / Math.max(...step.map(Math.abs)));
                let next = pi.map((v, i) => v + alpha * step[i]);
                let f1 = value(next, t);
                while ((f1 === Infinity || f1 > f0 + 0.2 * alpha * slope) && alpha > 1e-14) {
                    alpha /= 2;
                    next = pi.map((v, i) => v + alpha * step[i]);
                    f1 = value(next, t);
                }
                if (alpha <= 1e-14)
                    break;
                for (let i = 0; i < m; i++)
                    pi[i] = next[i];
            }
            if (t >= 5e9)
                break;
        }
        const amounts = [];
        if (gas.length) {
            const L = gasTerm(pi);
            const phase = 1 / (t * -L);
            if (phase > 2e-8) {
                gas.forEach((s, j) => {
                    const moles = phase * Math.exp(e[j] - L) * total;
                    if (moles > total * 1e-15)
                        amounts.push({ species: s, moles });
                });
            }
        }
        cond.forEach((s, c) => {
            const n = 1 / (t * (gc[c] - dot(ac[c], pi)));
            if (n > 2e-8)
                amounts.push({ species: s, moles: n * total });
        });
        amounts.sort((x, y) => y.moles - x.moles);
        // Never return an answer that doesn't conserve atoms.
        for (const el of elements) {
            const found = amounts.reduce((sum, a) => sum + a.moles * (a.species.atoms[el] ?? 0), 0);
            if (Math.abs(found - atoms[el]) > 2e-6 * total + 2e-3 * atoms[el])
                throw new Error(`No convergence for ${el} at ${T} K`);
        }
        const H = amounts.reduce((sum, a) => sum + a.moles * properties(a.species, T).h, 0);
        return { T, P, amounts, H };
    }
    Chem.equilibrate = equilibrate;
    /** Find the temperature at which the equilibrium mix has enthalpy H (an insulated box). */
    function equilibrateInsulated(atoms, H, P) {
        let lo = Chem.T_MIN, hi = Chem.T_MAX;
        if (equilibrate(atoms, hi, P).H < H)
            return "too hot";
        const coldest = equilibrate(atoms, lo, P);
        if (coldest.H > H + Math.abs(H) * 1e-6 + 1)
            return "too cold";
        for (let i = 0; i < 20; i++) {
            const mid = (lo + hi) / 2;
            if (equilibrate(atoms, mid, P).H < H)
                lo = mid;
            else
                hi = mid;
        }
        // At a melting or boiling point the enthalpy jumps while the temperature stays put.
        // Blending the states on either side gives the part-melted or part-boiled answer.
        const below = equilibrate(atoms, lo, P), above = equilibrate(atoms, hi, P);
        const f = Math.min(Math.max((H - below.H) / (above.H - below.H || 1), 0), 1);
        const mix = new Map();
        for (const a of below.amounts)
            mix.set(a.species, a.moles * (1 - f));
        for (const a of above.amounts)
            mix.set(a.species, (mix.get(a.species) ?? 0) + a.moles * f);
        const amounts = [...mix]
            .map(([species, moles]) => ({ species, moles }))
            .filter((a) => a.moles > 0)
            .sort((x, y) => y.moles - x.moles);
        return { T: (lo + hi) / 2, P, amounts, H: below.H + f * (above.H - below.H) };
    }
    Chem.equilibrateInsulated = equilibrateInsulated;
})(Chem || (Chem = {}));
