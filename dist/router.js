"use strict";
/** Switches between the Atmosphere, Elements and Lab tabs, and between devices in the Lab (#lab/geiger). */
var App;
(function (App) {
    const names = ["atmosphere", "elements", "lab"];
    function show(path) {
        const [first = "", device] = path.split("/");
        const view = names.includes(first) ? first : "atmosphere";
        for (const n of names) {
            document.getElementById(`view-${n}`).hidden = n !== view;
            document.querySelector(`[data-view="${n}"]`).setAttribute("aria-current", String(n === view));
        }
        if (view === "lab")
            Devices.select(device ?? Devices.current());
        const address = view === "lab" && Devices.current() !== "chamber" ? `lab/${Devices.current()}` : view;
        try {
            history.replaceState(null, "", `#${address}`);
        }
        catch {
            // some embedded previews don't allow touching the URL; the tabs still work
        }
    }
    App.show = show;
    Devices.start();
    document.querySelectorAll("[data-view]").forEach((button) => {
        button.addEventListener("click", () => show(button.dataset["view"]));
    });
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
})(App || (App = {}));
