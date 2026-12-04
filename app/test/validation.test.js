"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { ValidationError, parseMedicine, parseLegacyMedicine } = require("../validation");

const validMedicine = {
    name: "  Amoxicillin  ",
    category: "Capsule",
    sku: " AMX-500 ",
    quantity: 24,
    lowStockThreshold: 10,
    expiryDate: "2027-04-30"
};

test("normalizes valid medicine fields", () => {
    assert.deepEqual(parseMedicine(validMedicine), {
        name: "Amoxicillin",
        category: "Capsule",
        sku: "AMX-500",
        quantity: 24,
        lowStockThreshold: 10,
        expiryDate: "2027-04-30"
    });
});

test("accepts an omitted SKU as no SKU", () => {
    const { sku, ...medicine } = validMedicine;
    assert.equal(parseMedicine(medicine).sku, null);
});

test("rejects invalid quantities, categories, and calendar dates", () => {
    assert.throws(() => parseMedicine({ ...validMedicine, quantity: -1 }), ValidationError);
    assert.throws(() => parseMedicine({ ...validMedicine, category: "Unknown" }), ValidationError);
    assert.throws(() => parseMedicine({ ...validMedicine, expiryDate: "2027-02-30" }), ValidationError);
});

test("preserves valid prototype IDs during migration", () => {
    assert.equal(parseLegacyMedicine({ ...validMedicine, id: "demo-123" }).id, "demo-123");
    assert.throws(() => parseLegacyMedicine({ ...validMedicine, id: "invalid/id" }), ValidationError);
});
