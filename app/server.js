"use strict";

const express = require("express");
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");
const { randomUUID, X509Certificate } = require("crypto");
const {
    createSessionToken,
    hashPassword,
    hashSessionToken,
    isValidPassword,
    normalizeEmail,
    verifyPassword
} = require("./auth");
const { ValidationError, parseMedicine, parseLegacyMedicine } = require("./validation");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DB_PORT = Number(process.env.DB_PORT || 3306);
const SESSION_COOKIE_NAME = "smart_pharmacy_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;
const SESSION_COOKIE_SECURE = process.env.SESSION_COOKIE_SECURE === "true";
const USER_ROLES = ["admin", "pharmacist"];

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("PORT must be a valid TCP port.");
}
if (!Number.isInteger(DB_PORT) || DB_PORT < 1 || DB_PORT > 65535) {
    throw new Error("DB_PORT must be a valid TCP port.");
}
if (!process.env.DB_USER || process.env.DB_PASSWORD === undefined) {
    throw new Error("DB_USER and DB_PASSWORD must be configured; DB_PASSWORD may be empty for local development.");
}

const pool = mysql.createPool({
    host: process.env.DB_HOST || "127.0.0.1",
    port: DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "smart_pharmacy",
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: ["DATE"],
    ssl: process.env.DB_SSL_CA
        ? {
            ca: fs.readFileSync(process.env.DB_SSL_CA),
            rejectUnauthorized: true,
            checkServerIdentity: (hostname, certificate) => {
                if (!process.env.DB_SSL_SERVER_CERT) {
                    return new Error("DB_SSL_SERVER_CERT must be set when TLS is enabled.");
                }
                const expectedCertificate = new X509Certificate(
                    fs.readFileSync(process.env.DB_SSL_SERVER_CERT)
                );
                if (!certificate.raw.equals(expectedCertificate.raw)) {
                    return new Error(`MySQL presented an unexpected TLS certificate for ${hostname}.`);
                }
            }
        }
        : undefined
});

function getSessionToken(req) {
    const cookieHeader = req.headers.cookie || "";
    for (const cookie of cookieHeader.split(";")) {
        const separator = cookie.indexOf("=");
        if (separator < 0 || cookie.slice(0, separator).trim() !== SESSION_COOKIE_NAME) {
            continue;
        }
        return cookie.slice(separator + 1).trim();
    }
    return "";
}

function setSessionCookie(res, token) {
    const secure = SESSION_COOKIE_SECURE ? "; Secure" : "";
    res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION_SECONDS}${secure}`
    );
}

function clearSessionCookie(res) {
    const secure = SESSION_COOKIE_SECURE ? "; Secure" : "";
    res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
    );
}

async function requireAuthentication(req, res, next) {
    const token = getSessionToken(req);
    if (!token) {
        return res.status(401).json({ error: "Sign in is required." });
    }

    const [rows] = await pool.execute(
        `SELECT users.id, users.email, users.role
         FROM auth_sessions
         JOIN users ON users.id = auth_sessions.user_id
         WHERE auth_sessions.token_hash = ?
           AND auth_sessions.expires_at > UTC_TIMESTAMP()
         LIMIT 1`,
        [hashSessionToken(token)]
    );
    if (rows.length === 0) {
        clearSessionCookie(res);
        return res.status(401).json({ error: "Your session has expired. Sign in again." });
    }

    req.user = { id: rows[0].id, email: rows[0].email, role: rows[0].role };
    next();
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ error: "You do not have permission to perform this action." });
        }
        next();
    };
}

async function bootstrapInitialAdmin() {
    const [admins] = await pool.execute("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (admins.length > 0) {
        return;
    }

    const configuredEmail = process.env.BOOTSTRAP_ADMIN_EMAIL || "";
    const configuredPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD || "";
    if (!configuredEmail && !configuredPassword) {
        console.warn("No administrator exists. Configure BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create one.");
        return;
    }

    const email = normalizeEmail(configuredEmail);
    const minPasswordLength = process.env.ALLOW_WEAK_BOOTSTRAP_PASSWORD === "true" ? 5 : 12;
    if (!email || !isValidPassword(configuredPassword, minPasswordLength)) {
        throw new Error(`Initial admin setup requires a valid email and a password of ${minPasswordLength}-128 characters.`);
    }

    await pool.execute(
        "INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
        [randomUUID(), email, await hashPassword(configuredPassword, minPasswordLength)]
    );
    console.log(`Created initial administrator account ${email}.`);
}

app.use(express.json({ limit: "256kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/live", (req, res) => {
    res.status(200).json({ status: "alive" });
});

const medicineSelect = `
    SELECT
        id,
        name,
        category,
        COALESCE(sku, '') AS sku,
        quantity,
        low_stock_threshold AS lowStockThreshold,
        DATE_FORMAT(expiry_date, '%Y-%m-%d') AS expiryDate
    FROM medicines
`;

function respondWithValidationError(error, res) {
    if (!(error instanceof ValidationError)) {
        throw error;
    }
    res.status(400).json({ error: error.message });
}

function mapMedicine(row) {
    return {
        id: row.id,
        name: row.name,
        category: row.category,
        sku: row.sku,
        quantity: Number(row.quantity),
        lowStockThreshold: Number(row.lowStockThreshold),
        expiryDate: row.expiryDate
    };
}

function isValidMedicineId(id) {
    return typeof id === "string" && /^[a-zA-Z0-9-]{1,36}$/.test(id);
}

app.get("/api/health", async (req, res) => {
    await pool.query("SELECT 1");
    res.status(200).json({
        status: "healthy",
        application: "Smart Pharmacy",
        version: "1.0.0",
        database: "connected"
    });
});

app.get("/api/auth/setup-status", async (req, res) => {
    const [admins] = await pool.execute("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    res.status(200).json({ configured: admins.length > 0 });
});

app.post("/api/auth/login", async (req, res) => {
    const email = normalizeEmail(req.body && req.body.email);
    const password = req.body && req.body.password;
    if (!email || typeof password !== "string" || password.length === 0) {
        return res.status(400).json({ error: "Enter a valid email address and password." });
    }

    const [users] = await pool.execute(
        "SELECT id, email, password_hash, role FROM users WHERE email = ? LIMIT 1",
        [email]
    );
    const user = users[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
        return res.status(401).json({ error: "Email or password is incorrect." });
    }

    const token = createSessionToken();
    await pool.execute("DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP()");
    await pool.execute(
        `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
         VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${SESSION_DURATION_SECONDS} SECOND))`,
        [hashSessionToken(token), user.id]
    );
    setSessionCookie(res, token);
    res.status(200).json({
        user: { id: user.id, email: user.email, role: user.role }
    });
});

app.post("/api/auth/logout", async (req, res) => {
    const token = getSessionToken(req);
    if (token) {
        await pool.execute("DELETE FROM auth_sessions WHERE token_hash = ?", [hashSessionToken(token)]);
    }
    clearSessionCookie(res);
    res.status(204).end();
});

app.get("/api/auth/me", requireAuthentication, (req, res) => {
    res.status(200).json({ user: req.user });
});

app.use("/api", requireAuthentication);

app.get("/api/users", requireRole("admin"), async (req, res) => {
    const [rows] = await pool.execute(
        `SELECT id, email, role, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS createdAt
         FROM users
         ORDER BY email`
    );
    res.status(200).json(rows);
});

app.post("/api/users", requireRole("admin"), async (req, res) => {
    const email = normalizeEmail(req.body && req.body.email);
    const password = req.body && req.body.password;
    const role = req.body && req.body.role;
    if (!email || !isValidPassword(password) || !USER_ROLES.includes(role)) {
        return res.status(400).json({
            error: "Provide a valid email, a 12-128 character password, and an allowed role."
        });
    }

    const user = { id: randomUUID(), email, role };
    await pool.execute(
        "INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?)",
        [user.id, user.email, await hashPassword(password), user.role]
    );
    res.status(201).json(user);
});

app.patch("/api/users/:id/role", requireRole("admin"), async (req, res) => {
    if (!isValidMedicineId(req.params.id) || !USER_ROLES.includes(req.body && req.body.role)) {
        return res.status(400).json({ error: "Provide a valid user ID and role." });
    }
    if (req.params.id === req.user.id && req.body.role !== "admin") {
        return res.status(409).json({ error: "You cannot change your own administrator role." });
    }

    const [users] = await pool.execute("SELECT id, email, role FROM users WHERE id = ? LIMIT 1", [req.params.id]);
    if (users.length === 0) {
        return res.status(404).json({ error: "User not found." });
    }

    if (users[0].role === "admin" && req.body.role !== "admin") {
        const [admins] = await pool.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
        if (Number(admins[0].count) <= 1) {
            return res.status(409).json({ error: "The last administrator cannot be changed to pharmacist." });
        }
    }

    await pool.execute("UPDATE users SET role = ? WHERE id = ?", [req.body.role, req.params.id]);
    res.status(200).json({ id: users[0].id, email: users[0].email, role: req.body.role });
});

app.get("/api/medicines", async (req, res) => {
    const [rows] = await pool.query(`${medicineSelect} ORDER BY name, id`);
    res.status(200).json(rows.map(mapMedicine));
});

app.post("/api/medicines", async (req, res) => {
    let medicine;
    try {
        medicine = parseMedicine(req.body);
    } catch (error) {
        return respondWithValidationError(error, res);
    }

    const id = randomUUID();
    await pool.execute(
        `INSERT INTO medicines
            (id, name, category, sku, quantity, low_stock_threshold, expiry_date)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            medicine.name,
            medicine.category,
            medicine.sku,
            medicine.quantity,
            medicine.lowStockThreshold,
            medicine.expiryDate
        ]
    );
    res.status(201).json({ ...medicine, id, sku: medicine.sku || "" });
});

app.put("/api/medicines/:id", async (req, res) => {
    if (!isValidMedicineId(req.params.id)) {
        return res.status(400).json({ error: "Medicine ID is invalid." });
    }

    let medicine;
    try {
        medicine = parseMedicine(req.body);
    } catch (error) {
        return respondWithValidationError(error, res);
    }

    const [result] = await pool.execute(
        `UPDATE medicines
         SET name = ?, category = ?, sku = ?, quantity = ?,
             low_stock_threshold = ?, expiry_date = ?
         WHERE id = ?`,
        [
            medicine.name,
            medicine.category,
            medicine.sku,
            medicine.quantity,
            medicine.lowStockThreshold,
            medicine.expiryDate,
            req.params.id
        ]
    );

    if (result.affectedRows === 0) {
        const [rows] = await pool.execute("SELECT id FROM medicines WHERE id = ?", [req.params.id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: "Medicine not found." });
        }
    }

    res.status(200).json({ ...medicine, id: req.params.id, sku: medicine.sku || "" });
});

app.delete("/api/medicines/:id", async (req, res) => {
    if (!isValidMedicineId(req.params.id)) {
        return res.status(400).json({ error: "Medicine ID is invalid." });
    }

    if (req.user.role !== "admin") {
        return res.status(403).json({ error: "Only an administrator can delete medicine records." });
    }

    const [result] = await pool.execute("DELETE FROM medicines WHERE id = ?", [req.params.id]);
    if (result.affectedRows === 0) {
        return res.status(404).json({ error: "Medicine not found." });
    }
    res.status(204).end();
});

app.post("/api/medicines/import", async (req, res) => {
    const values = req.body && req.body.medicines;
    if (!Array.isArray(values) || values.length === 0 || values.length > 500) {
        return res.status(400).json({ error: "Provide between 1 and 500 browser records to import." });
    }

    let medicines;
    try {
        medicines = values.map(parseLegacyMedicine);
    } catch (error) {
        return respondWithValidationError(error, res);
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        for (const medicine of medicines) {
            await connection.execute(
                `INSERT INTO medicines
                    (id, name, category, sku, quantity, low_stock_threshold, expiry_date)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    medicine.id,
                    medicine.name,
                    medicine.category,
                    medicine.sku,
                    medicine.quantity,
                    medicine.lowStockThreshold,
                    medicine.expiryDate
                ]
            );
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

    res.status(201).json({ imported: medicines.length });
});

app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
});

app.use((error, req, res, next) => {
    if (error.code === "ER_DUP_ENTRY") {
        if (req.path.startsWith("/api/users")) {
            return res.status(409).json({ error: "A user with this email already exists." });
        }
        return res.status(409).json({ error: "A medicine with this SKU or ID already exists." });
    }

    if (error.status === 400 && error.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body must contain valid JSON." });
    }

    console.error("Request failed:", error);
    res.status(500).json({ error: "The server could not complete the request." });
});

async function start() {
    try {
        await pool.query("SELECT 1");
        await bootstrapInitialAdmin();
        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Smart Pharmacy running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Application startup failed. Check MySQL, schema, and admin bootstrap settings.", error);
        await pool.end();
        process.exitCode = 1;
    }
}

if (require.main === module) {
    start();
}

module.exports = { app, start };
