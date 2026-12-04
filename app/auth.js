"use strict";

const { createHash, randomBytes, scrypt: scryptCallback, timingSafeEqual } = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(scryptCallback);
const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

function isValidPassword(password, minLength = MIN_PASSWORD_LENGTH) {
    return typeof password === "string"
        && Number.isInteger(minLength)
        && minLength >= 1
        && password.length >= minLength
        && password.length <= MAX_PASSWORD_LENGTH;
}

async function hashPassword(password, minLength = MIN_PASSWORD_LENGTH) {
    if (!isValidPassword(password, minLength)) {
        throw new TypeError(`Password must contain ${minLength}-${MAX_PASSWORD_LENGTH} characters.`);
    }

    const salt = randomBytes(16);
    const derivedKey = await scrypt(password, salt, 64);
    return `scrypt$${salt.toString("hex")}$${Buffer.from(derivedKey).toString("hex")}`;
}

async function verifyPassword(password, encodedHash) {
    if (typeof password !== "string" || typeof encodedHash !== "string") {
        return false;
    }

    const [algorithm, saltHex, hashHex, ...extra] = encodedHash.split("$");
    if (algorithm !== "scrypt"
        || extra.length > 0
        || !/^[a-f0-9]{32}$/i.test(saltHex || "")
        || !/^[a-f0-9]{128}$/i.test(hashHex || "")) {
        return false;
    }

    const expected = Buffer.from(hashHex, "hex");
    const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, "hex"), expected.length));
    return timingSafeEqual(expected, actual);
}

function normalizeEmail(email) {
    if (typeof email !== "string") {
        return null;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return null;
    }
    return normalizedEmail;
}

function createSessionToken() {
    return randomBytes(32).toString("base64url");
}

function hashSessionToken(token) {
    return createHash("sha256").update(token).digest("hex");
}

module.exports = {
    createSessionToken,
    hashPassword,
    hashSessionToken,
    isValidPassword,
    normalizeEmail,
    verifyPassword
};
