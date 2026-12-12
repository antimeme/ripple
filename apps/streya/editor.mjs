// streya/editor.mjs
// Copyright (C) 2025-2026 by Jeff Gold.
//
// This program is free software: you can redistribute it and/or
// modify it under the terms of the GNU General Public License as
// published by the Free Software Foundation, either version 3 of the
// License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see
// <http://www.gnu.org/licenses/>.
//
// ---------------------------------------------------------------------
// Streya editor for ships and buildlings.
import Ripple    from "../ripple/ripple.mjs";
import Camera    from "../ripple/camera.mjs";
import Setting   from "./setting.mjs";
import Structure from "./structure.mjs";
// TODO: implement undo and redo
// TODO: implement load and save for JSON
// TODO: implement load and save for web storage
// TODO: implement hull addition and removal
// TODO: allow placing and rotating facilities
// TODO: create analyzer to report problems
//   Players need to know when the ships they are designing
//   are missing essential components, but what counts as
//   essential will vary by role.
// TODO: create planner to convert from one ship to another
//   Players should be able to start from the ship they have
//   and make changes until they have the ship they want.
//   The planner must tell them how much that costs and what
//   the next steps will be.

const MODE_PAN    = 0;
const MODE_ADD    = 1;
const MODE_REMOVE = 2;

export default class Editor {
    #structure = null;
    #menu      = null;
    #undoActions = [];
    #redoActions = [];

    constructor({
        setting, structure = {cellData: [{row: 0, col: 0}]}
    }) {
        if (!(setting instanceof Setting))
            setting = new Setting(setting);
        if (!(structure instanceof Structure))
            structure = new Structure(structure, setting);
        this.setStructure(structure);
    }

    setStructure(structure) {
        this.#structure = structure;
    }

    setup(camera) {
        this.#menu = camera.createFloatPanel({title: "NewShip"});

        this.#menu.addSelect({
            label: "Mode",
            iconBG: "#0c447c",
            icon:
            `<svg width="32" height="32"
                  viewBox="0 0 32 32" fill="none">
                <polygon points="8,8 8,24 4,16"    fill="#85b7eb "/>
                <polygon points="24,8 24,24 28,16" fill="#85b7eb "/>
                <polygon points="8,8 24,8 16,4"    fill="#85b7eb "/>
                <polygon points="8,24 24,24 16,28" fill="#85b7eb "/>
            </svg>`,
            options: [{
                label: "Pan Camera",
                iconBG: "#047",
                icon:
                `<svg width="32" height="32"
                      viewBox="0 0 32 32" fill="none">
                  <polygon points="8,8 8,24 4,16"    fill="#85b7eb"/>
                  <polygon points="24,8 24,24 28,16" fill="#85b7eb"/>
                  <polygon points="8,8 24,8 16,4"    fill="#85b7eb"/>
                  <polygon points="8,24 24,24 16,28" fill="#85b7eb"/>
                </svg>`,
                value: "pan"
            }, {
                label: "Add Hull",
                iconBG: "#4a4",
                icon:
                `<svg width="32" height="32"
                  viewBox="0 0 32 32" fill="none">
                  <polygon fill="#8e8" points="
                    12,4  20,4  20,12 28,12 28,20 20,20
                    20,28 12,28 12,20  4,20  4,12 12,12" />
                </svg>`,
                value: "add"
            }, {
                label: "Remove Hull",
                iconBG: "#a44",
                icon:
                `<svg width="32" height="32"
                  viewBox="0 0 32 32" fill="none">
                  <polygon fill="#e88"
                           points="4,8 8,4 16,12 24,4 28,8 20,16
                                   28,24 24,28 16,20 8,28 4,24 12,16" />
                </svg>`,
                value: "remove"
            }], onChange: (event) => {
                if (event.target.value === "pan") {
                    this.#autodrag = true;
                    this.#mode = MODE_PAN;
                } else if (event.target.value === "add") {
                    this.#autodrag = false;
                    this.#mode = MODE_ADD;
                } else if (event.target.value === "remove") {
                    this.#autodrag = false;
                    this.#mode = MODE_REMOVE;
                }
            }
        });

        this.#menu.addButton({
            label: "Undo",
            iconBG: "#148",
            icon:
            `<svg width="64" height="64" viewBox="0 0 64 64">
               <path d="M 44,18  A 20,20 0 1,1 18,44"
                     stroke="#8be" stroke-width="3.5"
                     stroke-linecap="round" fill="none" />
               <path d="M 18,44 L 24,38 L 26,46 Z"
                     fill="#8be"/>
            </svg>`,
            onClick: () => this.undo()
        });

    }

    undo() {
        if (this.#undoActions.length) {
            const undoAction = this.#undoActions.pop();
            undoAction.remove?.forEach(node =>
                this.#structure.deleteCell(node));
            console.log(this.#undoActions.length);
        } else Camera.setToast("Nothing to undo");
    }

    // At any moment the user is either in pan, add or remove mode.
    // Pan mode allows adjusting the world space position of the
    // camera.  Add mode converts empty grid cells to hull.  Remove
    // does the reverse.  Autodrag is disabled except in pan mode.
    #mode       = MODE_PAN;
    #autodrag   = true;
    #mouseStart = null;
    #mouseRect  = null;

    get active()   { return true };
    get autofill() { return true };
    get autozoom() { return { min: 1, max: 20 } };
    get autodrag() { return this.#autodrag; }

    resize(event, camera) {  }

    click(event, camera) {
    }

    dblclick(event, camera) {
        Camera.setToast("DoubleClicked");
    }

    mousedown(event, camera) {
        this.#mouseStart = camera.getPoint(event);
        this.#mouseRect = undefined;
    }

    mousemove(event, camera) {
        if ((this.#mode !== MODE_PAN) && this.#mouseStart) {
            const start = this.#mouseStart;
            const end = camera.getPoint(event);
            this.#mouseRect = {
                p1: { x: Math.min(start.x, end.x),
                      y: Math.min(start.y, end.y) },
                p2: { x: Math.max(start.x, end.x),
                      y: Math.max(start.y, end.y) } };
        }
    }

    mouseup(event, camera) {
        let undoAction = undefined;

        if (!this.#mouseStart) {
            // Don't try to do anything without a start
        } else if (this.#mode === MODE_ADD) {
            if (!this.#mouseRect)
                this.#mouseRect = {
                    p1: {x: this.#mouseStart.x,
                         y: this.#mouseStart.y },
                    p2: {x: this.#mouseStart.x,
                         y: this.#mouseStart.y } };
            this.#structure.grid.mapRectangle(
                camera.toWorld(this.#mouseRect.p1),
                camera.toWorld(this.#mouseRect.p2),
                (node, index, grid) => {
                    const cell = this.#structure.getCell(node);
                    if (!cell) {
                        this.#structure.setCell(node, {});

                        if (!undoAction)
                            undoAction = {add: [], remove: []};
                        undoAction.remove.push(node);
                    } });
        } else if (this.#mode === MODE_REMOVE) {
            if (!this.#mouseRect)
                this.#mouseRect = {
                    p1: {x: this.#mouseStart.x,
                         y: this.#mouseStart.y },
                    p2: {x: this.#mouseStart.x,
                         y: this.#mouseStart.y } };
            this.#structure.grid.mapRectangle(
                camera.toWorld(this.#mouseRect.p1),
                camera.toWorld(this.#mouseRect.p2),
                (node, index, grid) => {
                    const cell = this.#structure.getCell(node);
                    if (cell) {
                        console.log("DEBUG", "add", node);
                        this.#structure.setCell(node, {});

                        if (!undoAction)
                            undoAction = {add: [], remove: []};
                        undoAction.add.push({node, cell});
                    } });
        }
        if (undoAction)
            this.#undoActions.push(undoAction);
        this.#mouseRect = null;
        this.#mouseStart = null;
    }

    usekeys = true;
    keydown(event, camera) {
    }

    update(camera, now, elapsed) {
    }

    draw(camera, ctx, now) {
        this.#structure.drawTopDown(camera, ctx, now);

        if (this.#mouseRect) {
            const p1 = camera.toWorld(this.#mouseRect.p1);
            const p2 = camera.toWorld(this.#mouseRect.p2);

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p1.x, p2.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.fillStyle = 'rgba(224,224,224,0.6)';
            ctx.fill();
            ctx.lineWidth = 0.15;
            ctx.strokeStyle = 'rgba(32,32,32,0.6)';
            ctx.stroke();
        }
    }
}
