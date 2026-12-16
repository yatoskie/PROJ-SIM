"use strict";
/**
 * An object falling straight down through the atmosphere.
 *
 *   m·a = m·g(h) − ½·ρ(h)·v²·Cd·A
 *
 * Integrated with 4th-order Runge-Kutta. This is the example to copy
 * when you start your own machine.
 */
(() => {
    let mass = 80;
    let cd = 1;
    let area = 0.5;
    let start = 4000;
    let h = start; // altitude, m
    let v = 0; // downward speed, m/s
    let t = 0; // s
    let topSpeed = 0;
    let topMach = 0;
    function acceleration(altitude, speed) {
        const air = Atmosphere.at(altitude);
        const drag = 0.5 * air.density * speed * Math.abs(speed) * cd * area;
        return air.gravity - drag / mass;
    }
    function mach() {
        const c = Atmosphere.at(h).speedOfSound;
        return c ? v / c : 0;
    }
    const clock = (s) => `${Math.floor(s / 60)} min ${(s % 60).toFixed(1)} s`;
    registerMachine({
        name: "Drop test",
        description: "Drop something and watch air density and gravity decide how fast it falls.",
        controls: [
            { key: "start", label: "Drop from", unit: "km", min: 0.1, max: 80, step: 0.1, value: 4 },
            { key: "mass", label: "Mass", unit: "kg", min: 1, max: 1000, step: 1, value: 80 },
            { key: "cd", label: "Drag coefficient", unit: "Cd", min: 0.05, max: 2, step: 0.05, value: 1 },
            { key: "area", label: "Frontal area", unit: "m²", min: 0.01, max: 10, step: 0.01, value: 0.5 },
        ],
        presets: [
            { name: "Skydiver", values: { start: 4, mass: 80, cd: 1, area: 0.5 } },
            { name: "Stratosphere jump", values: { start: 39, mass: 118, cd: 1, area: 0.55 } },
            { name: "Steel ball", values: { start: 15, mass: 33, cd: 0.47, area: 0.0314 } },
        ],
        reset(values) {
            start = values["start"] * 1000;
            mass = values["mass"];
            cd = values["cd"];
            area = values["area"];
            h = start;
            v = t = topSpeed = topMach = 0;
        },
        step(dt) {
            if (h <= 0)
                return false;
            const k1h = -v, k1v = acceleration(h, v);
            const k2h = -(v + (k1v * dt) / 2), k2v = acceleration(h + (k1h * dt) / 2, v + (k1v * dt) / 2);
            const k3h = -(v + (k2v * dt) / 2), k3v = acceleration(h + (k2h * dt) / 2, v + (k2v * dt) / 2);
            const k4h = -(v + k3v * dt), k4v = acceleration(h + k3h * dt, v + k3v * dt);
            h += (dt / 6) * (k1h + 2 * k2h + 2 * k3h + k4h);
            v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
            t += dt;
            topSpeed = Math.max(topSpeed, v);
            topMach = Math.max(topMach, mach());
            if (h <= 0) {
                h = 0;
                return false;
            }
            return true;
        },
        altitude: () => h,
        draw(ctx, view) {
            const x = view.width * 0.4;
            const y = view.y(h);
            const top = view.y(start);
            ctx.save();
            ctx.strokeStyle = "rgba(255, 201, 60, 0.45)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - 7, top);
            ctx.lineTo(x + 7, top);
            ctx.stroke();
            ctx.fillStyle = "#ffc93c";
            ctx.strokeStyle = "#101820";
            ctx.beginPath();
            ctx.arc(x, y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.font = '600 13px Bahnschrift, "DIN Alternate", system-ui, sans-serif';
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffc93c";
            ctx.fillText(`${v.toFixed(0)} m/s`, x - 16, Math.min(y, view.height - 40));
            ctx.restore();
        },
        readouts() {
            return [
                { label: "Time", value: clock(t) },
                { label: "Altitude", value: h < 1000 ? `${h.toFixed(0)} m` : `${(h / 1000).toFixed(2)} km` },
                { label: h <= 0 ? "Landing speed" : "Speed", value: `${v.toFixed(1)} m/s (${(v * 3.6).toFixed(0)} km/h)` },
                { label: "Mach", value: mach().toFixed(2) },
                { label: "Top speed", value: `${topSpeed.toFixed(1)} m/s (${(topSpeed * 3.6).toFixed(0)} km/h)` },
                { label: "Top Mach", value: topMach.toFixed(2) },
            ];
        },
    });
})();
