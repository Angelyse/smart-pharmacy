"use strict";

const CATEGORIES = new Set([
    "Tablet",
    "Capsule",
    "Syrup",
    "Injection",
    "Cream / ointment",
    "Other"
]);

class ValidationError extends Error {}

function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseMedicine(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        throw new ValidationError("A medicine object is required.");
    }

    const name = typeof value.name === "string" ? value.name.trim() : "";
    if (!name || name.length > 100) {
        throw new ValidationError("Medicine name must contain 1 to 100 characters.");
    }

    if (typeof value.category !== "string" || !CATEGORIES.has(value.category)) {
        throw new ValidationError("Choose a supported medicine category.");
    }

    const sku = value.sku === undefined || value.sku === null ? "" : value.sku;
    if (typeof sku !== "string" || sku.trim().length > 40) {
        throw new ValidationError("SKU must be 40 characters or fewer.");
    }

    if (!Number.isInteger(value.quantity) || value.quantity < 0 || value.quantity > 2147483647) {
        throw new ValidationError("Quantity must be a whole number between 0 and 2147483647.");
    }

    if (!Number.isInteger(value.lowStockThreshold)
        || value.lowStockThreshold < 1
        || value.lowStockThreshold > 2147483647) {
        throw new ValidationError("Low-stock threshold must be a whole number of at least 1.");
    }

    if (!isValidDate(value.expiryDate)) {
        throw new ValidationError("Expiry date must be a valid YYYY-MM-DD date.");
    }

    return {
        name,
        category: value.category,
        sku: sku.trim() || null,
        quantity: value.quantity,
        lowStockThreshold: value.lowStockThreshold,
        expiryDate: value.expiryDate
    };
}

function parseLegacyMedicine(value) {
    const medicine = parseMedicine(value);
    if (typeof value.id !== "string"
        || value.id.length < 1
        || value.id.length > 36
        || !/^[a-zA-Z0-9-]+$/.test(value.id)) {
        throw new ValidationError("Legacy medicine ID is invalid.");
    }

    return { id: value.id, ...medicine };
}

module.exports = { ValidationError, parseMedicine, parseLegacyMedicine };
