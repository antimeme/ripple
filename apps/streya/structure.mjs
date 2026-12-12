// setting.mjs
// Copyright (C) 2023-2026 by Jeff Gold.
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
// A structure is a place where game events can take place.  It might
// be a castle, an office building or a space ship.
import Ripple from "../ripple/ripple.mjs";
import Grid   from "../ripple/grid.mjs";

import Inventory from "./inventory.mjs";

class Cell {
    constructor(config) {
        this.#floorColor = config?.floorColor;
        this.#inventory = config?.inventory;
        if (!(this.#inventory instanceof Inventory))
            this.#inventory = new Inventory(this.#inventory);
    }

    #floorColor; get floorColor() { return this.#floorColor; }

    #inventory; get inventory() { return this.#inventory; }

}

/**
 * Represents a fixed space in which game events can take place.
 * This is usually a building or a ship.  A structure itself doesn't
 * know anything about characters but it does keep track of items. */
export default class Structure {
    #name;
    #grid;
    #gridConfig;
    #floorColor;
    #cellData;
    #defaultLevel;

    constructor(structure, setting) {
        this.#name       = structure?.name;
        this.#grid       = Grid.create(
            this.#gridConfig = structure?.grid);
        this.#floorColor   = structure?.floorColor;
        this.#defaultLevel = 0;
        this.#cellData     = {};
        if (Array.isArray(structure?.cellData))
            structure.cellData.forEach(node =>
                this.setCell(node, {
                    floorColor: node.floorColor,
                    inventory: new Inventory(
                        node.inventory, setting) }));
    }

    connect(setting) {
        Object.keys(this.#cellData).forEach(level =>
            Object.keys(this.#cellData[level]).forEach(index =>
                this.#cellData[level][index]
                    .inventory.connect(setting)));
    }

    toJSON() {
        const result = {};
        if (this.#gridConfig)
            result.grid = this.#gridConfig;
        if (this.#floorColor)
            result.floorColor = this.#floorColor;
        if (this.#cellData) {
            result.cellData = [];
            Object.keys(this.#cellData).forEach(level => {
                Object.keys(this.#cellData[level]).forEach(index => {
                    const cell = this.#cellData[level][index];
                    const node = Structure.getIndexNode(index);
                    if (cell.inventory && cell.inventory.length)
                        node.inventory = cell.inventory.toJSON();
                    if (cell.floorColor)
                        node.floorColor = cell.floorColor;
                    result.cellData.push(node);
                });
            });
        }
        return result;
    }

    get grid() { return this.#grid; }

    toString() { return JSON.stringify(this.toJSON()); }

    get floorColor() { return this.#floorColor; }

    /**
     * Retrieves the contents of a specified node. */
    getCell(node) {
        if (!node || isNaN(node.row) || isNaN(node.col))
            throw new Error("first argument must have numeric " +
                            "row and col fields");
        const level = isNaN(node.level) ?
                      this.#defaultLevel : node.level;
        return (level in this.#cellData) ?
               this.#cellData[level][
                   Structure.getNodeIndex(node)] : undefined;
    }

    /**
     * Replaces the contents at specified node with the value given. */
    setCell(node, value) {
        if (!node || isNaN(node.row) || isNaN(node.col))
            throw new Error("row and col must be numeric");
        const index = Structure.getNodeIndex(node);
        const level = isNaN(node.level) ?
                      this.#defaultLevel : level;

        if (!(level in this.#cellData))
            this.#cellData[level] = {};

        if (typeof(value) !== "undefined") {
            if (!(value instanceof Cell))
                value = new Cell(value);
            this.#cellData[level][index] = value;
        } else delete this.#cellData[level][index];
        return this;
    }

    /**
     * Remove a cell from the structure */
    deleteCell(node) { this.setCell(node, undefined); }

    /**
     * Convert a node with numeric row and col fields into a single
     * integer suitable for use as an object key. */
    static getNodeIndex({ row, col }) {
        if (isNaN(row) || isNaN(col))
            throw new Error("Numeric row and col attributes required");
        return Ripple.pair(col, row);
    }

    /**
     * Convert a numeric index to a node object with row and col
     * attributes that represent a grid location. */
    static getIndexNode(index) {
        if (isNaN(index))
            throw new Error("Numeric index required");
        const pair = Ripple.unpair(index);
        return { col: node.x, row: node.y };
    }

    drawTopDown(camera, ctx, now, fn, context) {
        const floorColors = {};
        const floorColor = this.#floorColor || "gray";
        ctx.beginPath();
        this.#grid.mapRectangle(
            camera.toWorld({x: 0, y: 0}),
            camera.toWorld({x: camera.width, y: camera.height}),
            (node, index, grid) => {
                const cell = this.getCell(node);
                if (!cell) {
                } else if (cell.floorColor) {
                    if (cell.floorColor in floorColors)
                        floorColors[cell.floorColor].push(node);
                    else floorColors[cell.floorColor] = [node];
                } else grid.drawNode(ctx, node);
            }, this);
        ctx.fillStyle = floorColor;
        ctx.fill();

        Object.keys(floorColors).forEach(color => {
            ctx.beginPath();
            floorColors[color].forEach(node =>
                this.#grid.drawNode(ctx, node));
            ctx.fillStyle = color;
            ctx.fill();
        });

        // TOOD: draw walls
        // TODO: draw hull

        this.#grid.mapRectangle(
            camera.toWorld({x: 0, y: 0}),
            camera.toWorld({x: camera.width, y: camera.height}),
            (node, index, grid) => {
                const cell = this.getCell(node);
                if (cell) {
                    cell.inventory.forEach((item, index) => {
                        const angle = (
                            index / cell.inventory.length *
                            2 * Math.PI) + Math.PI * 3 / 4;
                        const scale = 0.25;
                        const position = {
                            x: node.x + Math.sin(angle) * scale,
                            y: node.y + Math.cos(angle) * scale };
                        ctx.save();
                        ctx.translate(position.x, position.y);
                        ctx.scale(scale, scale);
                        item.drawTopDown(ctx, now, 0 /* phase */);
                        ctx.restore();
                    });

                    // :TODO: draw facilities
                }

                if (fn) // Caller supplied function to draw characters
                    fn.call(context, camera, ctx, now, node);
            }, this);
    }
}
