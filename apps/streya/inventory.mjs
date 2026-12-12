// inventory.mjs
// Copyright (C) 2023-2025 by Jeff Gold.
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
import Ripple from "../ripple/ripple.mjs";
import Camera from "../ripple/camera.mjs";

/**
 * Item definitions are used to determine properties of items that
 * characters might wear or use. */
export class ItemDefinition {
    #inherit; #default; #parent; #ignore; #draw;
    #mass; #bulk; #wear; #slots; #uses;
    #armor;

    static defaultItem = null;

    constructor(itemdef) {
        this.#parent  = itemdef.parent;
        this.#ignore  = itemdef.ignore;
        this.#mass    = itemdef.mass;
        this.#bulk    = itemdef.bulk;
        this.#uses    = itemdef.uses;
        this.#draw    = itemdef.draw;
        this.#armor   = itemdef.armor;
        this.#wear    = itemdef.wear;
        this.#slots   = Array.isArray(itemdef.slots) ?
                        itemdef.slots.slice() : [];
        this.#default = itemdef["default"];
        if (this.#default)
            ItemDefinition.defaultItem = this;
    }

    connect(setting) {
        if (this.#parent && (typeof(this.#parent) === "string"))
            this.#inherit = setting.findItemDefinition(this.#parent);
        if (!this.#inherit && (this !== ItemDefinition.defaultItem))
            this.#inherit = ItemDefinition.defaultItem;
    }

    get mass() {
        return (this.#mass) ? this.#mass : this.#inherit ?
               this.#inherit.mass : 0;
    }

    get bulk() {
        return (this.#bulk) ? this.#bulk : this.#inherit ?
               this.#inherit.bulk : 0;
    }

    get wear() {
        return (this.#wear) ? this.#wear :
               this.#inherit ? this.#inherit.wear : 0;
    }

    get slots() {
        return (this.#slots) ? this.#slots :
               this.#inherit ? this.#inherit.slots : [];
    }

    drawTopDown(ctx, now, phase) {
        if (this.#draw && this.#draw.topDown)
            Camera.drawSteps(ctx, this.#draw.topDown,
                             { now: now, phase: phase,
                               colors: this.#draw.colors });
        else if (this.#inherit)
            this.#inherit.drawTopDown(ctx, now, phase);
        else throw new Error("No way to draw item type");
    }

    toJSON() {
        const result = {};
        if (this.#parent)
            result.parent = this.#parent;
        if (this.#ignore)
            result.ignore = this.#ignore;
        if (this.#mass)
            result.mass = this.#mass;
        if (this.#bulk)
            result.bulk = this.#bulk;
        if (this.#uses)
            result.uses = this.#uses;
        if (this.#armor)
            result.armor = this.#armor;
        if (this.#draw)
            result.draw = this.#draw;
        if (this.#wear)
            result.wear = this.#wear;
        if (this.#slots.length)
            result.wear = this.#slots.slice();
        return result;
    }

    toString() { return JSON.stringify(this.toJSON()); }
}

export class Item {
    #name; #mass; #bulk; #definition;
    #uses; #draw; #wear; #slots; #phase;

    constructor(item, setting) {
        if (typeof(item) === "string") {
            this.#name = item;
        } else if (item && (typeof(item) === "object")) {
            this.#name  = item.name;
            this.#mass  = item.mass;
            this.#bulk  = item.bulk;
            this.#uses  = item.uses;
            this.#draw  = item.draw;
            this.#wear  = item.wear;
            this.#slots = item.slots;
            this.#phase = Math.random();
        } else throw new TypeError("Invalid type for item");

        if (setting)
            this.connect(setting);
    }

    connect(setting) {
        this.#definition = setting.findItemDefinition(this.#name);
    }

    get name() { return this.#name; }

    get mass() {
        return !isNaN(this.#mass) ? this.#mass :
               this.#definition ? this.#definition.mass : 0;
    }

    get bulk() {
        return !isNaN(this.#bulk) ? this.#bulk :
               this.#definition ? this.#definition.bulk : 0;
    }

    get wear() {
        return this.#wear ? this.#wear :
               this.#definition ? this.#definition.wear : null;
    }

    get slots() {
        return this.#slots ? this.#slots :
               this.#definition ? this.#definition.slots : [];
    }

    get uses() {
        return this.#uses ? this.#uses :
               this.#definition ? this.#definition.uses : [];
    }

    get definition() { return this.#definition; }

    get phase() { return this.#phase; }

    drawTopDown(ctx, now) {
        if (this.#draw && this.#draw.topDown)
            drawSteps(ctx, this.#draw.topDown,
                      { now: now, phase: this.#phase,
                        colors: this.#draw.colors });
        else if (this.#definition)
            this.#definition.drawTopDown(ctx, this.#phase);
        else throw Error("No way to draw " + this.#name);
    }

    toJSON() {
        const result = { "name": this.#name };
        if (!isNaN(this.#mass))
            result.mass = this.#mass;
        if (!isNaN(this.#bulk))
            result.bulk = this.#bulk;
        if (!isNaN(this.#uses))
            result.uses = this.#uses;
        if (!isNaN(this.#draw))
            result.draw = this.#draw;
        if (!isNaN(this.#wear))
            result.wear = this.#wear;
        if (!isNaN(this.#slots))
            result.slots = this.#slots;
        return result;
    }

    toString() { return JSON.stringify(this.toJSON()); }

    static inflate(item, setting)
    { return (item instanceof(Item)) ? item : new Item(item, setting); }
}

/**
 * An inventory is more or less an array of items.
 *
 * An inventory may have constraints.  A take constraint returns
 * true if the item at the given index can be removed from the
 * inventory.  A give constraint is similar except that when it
 * succeeds it may return one or more items that must be evicted
 * for the item to be accepted.  A transfer constraint builds on
 * a give constraint by returning true only if destination
 * inventory can accept the item while putting any evicted items
 * in the source inventory.  These contraint throw an error when
 * they cannot succeed, which facilitates explaining the problem
 * to players. */
export default class Inventory {
    #contents;
    #constrainTransfer;
    #constrainGive;
    #constrainTake;

    constructor(inventory, setting) {
        if (Array.isArray(inventory))
            this.#contents = inventory.map(
                item => Item.inflate(item, setting));
        else this.#contents = [];
    }

    connect(setting) { this.#contents.forEach(
        item => { item.connect(setting); }); }

    toJSON() { return this.#contents.map(item => item.toJSON()); }

    toString() { return JSON.stringify(this.toJSON()); }

    constrain(transfer, give, take) {
        this.#constrainTransfer = transfer;
        this.#constrainGive     = give;
        this.#constrainTake     = take;
    }

    get mass() { return this.#contents.reduce(
        (mass, item) => mass + item.mass, 0); }

    get length() { return this.#contents.length; }

    forEach(fn, context) {
        this.#contents.forEach((item, index) =>
            fn.call(context, item, index, this));
    }

    getItem(index) { return this.#contents[index]; }

    /**
     * Similar to @ref{canGive}, but will fail if the opposing
     * inventory cannot accept the items without eviction. */
    canTransfer(inventory, index) {
        return ((typeof(this.#constrainTransfer) !== "function") ||
                this.#constrainTransfer(this, inventory, index));
    }

    /**
     * Transfers items from the given inventory to this one.
     * In contrast to give, any items evicted from this inventory
     * are placed in the other. */
    transfer(inventory, index) {
        const evicted = this.canTransfer(inventory, index);
        if (Array.isArray(evicted)) {
            this.#contents = this.#contents.filter(
                item => !evicted.includes(item));
            evicted.forEach(item => inventory.give(item));
        } else if (evicted instanceof Item) {
            this.#contents = this.#contents.filter(
                item => evicted !== item);
            this.give(evicted);
        }
        if (evicted)
            this.#contents.push(inventory.take(index));
        return !!evicted;
    }

    /**
     * Returns true or an item if this inventory can accept the
     * item specified and false otherwise.  When an item is
     * returned, that item has been ejected from the inventory
     * and should be stored somewhere. */
    canGive(item) {
        return ((typeof(this.#constrainGive) !== "function") ||
                this.#constrainGive(this, item));
    }

    #throwError(message) { throw new Error(message); }

    give(thing, index) {
        const item = (
            (thing instanceof Inventory) ? thing.getItem(index) :
            (thing instanceof Item) ? thing :
            this.#throwError("Cannot accept type " + typeof(thing)));
        const replaced = this.canGive(item);

        if (Array.isArray(replaced)) {
            this.#contents = this.#contents.filter(
                thing => !replaced.includes(thing));
            this.#contents.push(item);
        } else if (replaced instanceof Item) {
            this.#contents = this.#contents.filter(
                thing => thing !== replaced);
            this.#contents.push(item);
        } else if (replaced)
            this.#contents.push(item);
        return replaced;
    }

    /**
     * Returns truthy iff the item at the given index an be
     * removed from this inventory. */
    canTake(index) {
        return ((index >= 0) && (index < this.#contents.length) &&
                ((typeof(this.#constrainTake) !== "function") ||
                 this.#constrainTake(this, index)));
    }

    take(index) {
        if (this.canTake(index)) {
            const item = this.#contents[index];
            this.#contents.splice(index, 1);
            return item;
        } else return null;
    }
};
