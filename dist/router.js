"use strict";
/** Switches between the Atmosphere, Elements and Lab tabs. */
var App;
(function (App) {
    const names = ["atmosphere", "elements", "lab"];
    function show(name) {
        const view = names.includes(name) ? name : "atmosphere";
        for (const n of names) {
            document.getElementById(`view-${n}`).hidden = n !== view;
            document.querySelector(`[data-view="${n}"]`).setAttribute("aria-current", String(n === view));
        }
        try {
            history.replaceState(null, "", `#${view}`);
        }
        catch {
            // some embedded previews don't allow touching the URL; the tabs still work
        }
    }
    App.show = show;
    document.querySelectorAll("[data-view]").forEach((button) => {
        button.addEventListener("click", () => show(button.dataset["view"]));
    });
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
})(App || (App = {}));
