"use strict";

const express = require("express");
const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");
const { randomUUID, X509Certificate } = require("crypto");
const { ValidationError, parseMedicine, parseLegacyMedicine } = require("./validation");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DB_PORT = Number(process.env.DB_PORT || 3306);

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
        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Smart Pharmacy running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Could not connect to MySQL. Check the database service and DB_* settings.", error);
        await pool.end();
        process.exitCode = 1;
    }
}

if (require.main === module) {
    start();
}

module.exports = { app, start };
