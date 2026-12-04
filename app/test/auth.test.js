"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
    createSessionToken,
    hashPassword,
    hashSessionToken,
    isValidPassword,
    normalizeEmail,
    verifyPassword
} = require("../auth");

test("hashes passwords and verifies only the matching value", async () => {
    const hash = await hashPassword("correct horse battery staple");
    assert.match(hash, /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
    assert.equal(await verifyPassword("correct horse battery staple", hash), true);
    assert.equal(await verifyPassword("incorrect password", hash), false);
});

test("rejects malformed or out-of-policy passwords", async () => {
    assert.equal(isValidPassword("short"), false);
    assert.equal(isValidPassword("0123456789ab"), true);
    assert.equal(isValidPassword("admin", 5), true);
    assert.equal(isValidPassword("admin"), false);
    assert.equal(isValidPassword("x".repeat(129)), false);
    await assert.rejects(() => hashPassword("short"), TypeError);
    const localBootstrapHash = await hashPassword("admin", 5);
    assert.equal(await verifyPassword("admin", localBootstrapHash), true);
    assert.equal(await verifyPassword("password", "not-a-hash"), false);
});

test("normalizes valid emails and rejects malformed addresses", () => {
    assert.equal(normalizeEmail("  Pharmacy.Admin@Example.COM "), "pharmacy.admin@example.com");
    assert.equal(normalizeEmail("not-an-email"), null);
    assert.equal(normalizeEmail(""), null);
});

test("generates unguessable session tokens and stable token digests", () => {
    const first = createSessionToken();
    const second = createSessionToken();
    assert.notEqual(first, second);
    assert.equal(hashSessionToken(first), hashSessionToken(first));
    assert.notEqual(hashSessionToken(first), first);
});
