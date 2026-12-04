CREATE DATABASE IF NOT EXISTS smart_pharmacy
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE smart_pharmacy;

CREATE TABLE IF NOT EXISTS medicines (
    id VARCHAR(36) NOT NULL,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    sku VARCHAR(40) NULL,
    quantity INT UNSIGNED NOT NULL,
    low_stock_threshold INT UNSIGNED NOT NULL DEFAULT 10,
    expiry_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_medicines_sku (sku),
    KEY idx_medicines_expiry_date (expiry_date)
) ENGINE=InnoDB;
