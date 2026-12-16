"use strict";
/**
 * The contract every simulated machine follows.
 * To add one: make a file in src/machines/, call registerMachine({...}),
 * and add its compiled script to index.html. It will appear in the list.
 */
const machines = [];
function registerMachine(machine) {
    machines.push(machine);
}
