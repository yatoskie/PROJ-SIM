"use strict";
/** The animated box in the Lab. Particle counts follow the calculated amounts. */
var Chamber;
(function (Chamber) {
    const canvas = document.getElementById("lab-canvas");
    const caption = document.getElementById("lab-caption");
    const ctx = canvas.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const RADIUS = 5.5;
    let particles = [];
    let items = [];
    let kelvin = 298;
    let width = 0, height = 0, gasFloor = 0;
    let flash = 0;
    function molecule(atoms) {
        const list = [];
        for (const [symbol, n] of Object.entries(atoms))
            for (let i = 0; i < n && list.length < 12; i++)
                list.push(symbol);
        const weight = (s) => ELEMENT_DATA.find((e) => e.s === s).weight;
        list.sort((a, b) => weight(b) - weight(a));
        const colour = (s) => ELEMENT_DATA.find((e) => e.s === s).color;
        if (list.length === 1)
            return [{ x: 0, y: 0, colour: colour(list[0]) }];
        if (list.length === 2)
            return list.map((s, i) => ({ x: (i ? 1 : -1) * RADIUS * 0.75, y: 0, colour: colour(s) }));
        const ring = list.length - 1;
        const r = RADIUS * (ring > 6 ? 2.1 : 1.5);
        return list.map((s, i) => {
            if (i === 0)
                return { x: 0, y: 0, colour: colour(s) };
            const a = ((i - 1) / ring) * Math.PI * 2;
            return { x: Math.cos(a) * r, y: Math.sin(a) * r, colour: colour(s) };
        });
    }
    function build() {
        particles = [];
        const total = items.reduce((sum, i) => sum + i.moles, 0);
        if (!total || !width)
            return;
        const budget = width < 500 ? 42 : 70;
        const settled = [];
        for (const phase of ["solid", "liquid", "gas"]) {
            for (const item of items.filter((i) => i.phase === phase)) {
                const share = item.moles / total;
                if (share < 0.004)
                    continue;
                const count = Math.max(1, Math.round(share * budget));
                for (let n = 0; n < count; n++) {
                    const p = {
                        atoms: molecule(item.atoms), phase,
                        x: 0, y: 0, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1,
                        angle: Math.random() * Math.PI * 2, spin: Math.random() * 2 - 1, homeX: 0, homeY: 0,
                    };
                    if (phase === "gas")
                        particles.push(p);
                    else
                        settled.push(p);
                }
            }
        }
        // Solids pile up on the floor, liquids pool on top of them.
        const cell = 26;
        const columns = Math.max(Math.floor((width - 24) / cell), 1);
        settled.forEach((p, i) => {
            p.homeX = 12 + cell / 2 + (i % columns) * cell + (Math.floor(i / columns) % 2 ? cell / 3 : 0);
            p.homeY = height - 18 - Math.floor(i / columns) * (cell - 3);
            p.x = p.homeX;
            p.y = p.homeY;
        });
        gasFloor = height - 8 - Math.ceil(settled.length / columns) * (cell - 3);
        for (const p of particles) {
            p.x = 20 + Math.random() * (width - 40);
            p.y = 20 + Math.random() * Math.max(gasFloor - 40, 10);
        }
        particles.push(...settled);
    }
    function show(next, T, text) {
        items = next;
        kelvin = T;
        caption.textContent = text;
        build();
    }
    Chamber.show = show;
    function react(next, T, text) {
        show(next, T, text);
        flash = still.matches ? 0 : 1;
    }
    Chamber.react = react;
    function glow() {
        if (kelvin < 800)
            return;
        // Approximate colour of something glowing at this temperature.
        const t = Math.min(kelvin, 6600) / 100;
        const green = Math.min(Math.max(99.47 * Math.log(t) - 161.12, 0), 255);
        const blue = t <= 19 ? 0 : Math.min(Math.max(138.52 * Math.log(t - 10) - 305.04, 0), 255);
        const alpha = Math.min((kelvin - 800) / 4000, 0.42);
        const g = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.7);
        g.addColorStop(0, `rgba(255, ${green | 0}, ${blue | 0}, ${alpha})`);
        g.addColorStop(1, `rgba(255, ${green | 0}, ${blue | 0}, ${alpha * 0.2})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
    }
    let last = performance.now();
    function frame(now) {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (canvas.offsetParent !== null) {
            ctx.fillStyle = "#0d1720";
            ctx.fillRect(0, 0, width, height);
            glow();
            const speed = still.matches ? 0 : 38 * Math.sqrt(Math.max(kelvin, 200) / 300);
            for (const p of particles) {
                if (p.phase === "gas") {
                    p.x += p.vx * speed * dt;
                    p.y += p.vy * speed * dt;
                    p.angle += still.matches ? 0 : p.spin * dt * 2;
                    if (p.x < 14 || p.x > width - 14) {
                        p.vx *= -1;
                        p.x = Math.min(Math.max(p.x, 14), width - 14);
                    }
                    if (p.y < 14 || p.y > gasFloor - 6) {
                        p.vy *= -1;
                        p.y = Math.min(Math.max(p.y, 14), Math.max(gasFloor - 6, 14));
                    }
                }
                else if (!still.matches) {
                    const sway = p.phase === "liquid" ? 3.5 : 0.6;
                    p.x = p.homeX + Math.sin(now / (p.phase === "liquid" ? 420 : 90) + p.homeY) * sway;
                    p.y = p.homeY + Math.cos(now / (p.phase === "liquid" ? 530 : 110) + p.homeX) * sway * 0.6;
                }
                const cos = Math.cos(p.angle), sin = Math.sin(p.angle);
                for (const a of p.atoms) {
                    ctx.beginPath();
                    ctx.arc(p.x + a.x * cos - a.y * sin, p.y + a.x * sin + a.y * cos, RADIUS, 0, Math.PI * 2);
                    ctx.fillStyle = a.colour;
                    ctx.fill();
                    ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
                    ctx.stroke();
                }
            }
            if (flash > 0) {
                ctx.fillStyle = `rgba(255, 244, 220, ${flash * flash * 0.85})`;
                ctx.fillRect(0, 0, width, height);
                flash = Math.max(flash - dt * 1.8, 0);
            }
        }
        requestAnimationFrame(frame);
    }
    new ResizeObserver(() => {
        const box = canvas.getBoundingClientRect();
        if (!box.width || (box.width === width && box.height === height))
            return;
        width = box.width;
        height = box.height;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        build();
    }).observe(canvas);
    requestAnimationFrame(frame);
})(Chamber || (Chamber = {}));
