const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const db = new DatabaseSync(
    path.join(__dirname, "centro-cultural.db")
);

db.exec("PRAGMA foreign_keys = ON;");

db.exec(`
    CREATE TABLE IF NOT EXISTS registros (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        modulo TEXT NOT NULL,
        datos TEXT NOT NULL,
        fecha_creacion TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS movimientos_stock (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        producto TEXT NOT NULL,
        modulo TEXT NOT NULL,
        tipo TEXT NOT NULL,
        cantidad INTEGER NOT NULL,
        detalle TEXT,
        fecha TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pagos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        concepto TEXT NOT NULL,
        modulo TEXT NOT NULL,
        monto REAL NOT NULL,
        metodo TEXT,
        estado TEXT DEFAULT 'Pendiente',
        fecha TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_registros_modulo
    ON registros(modulo);

    CREATE INDEX IF NOT EXISTS idx_movimientos_modulo
    ON movimientos_stock(modulo);

    CREATE INDEX IF NOT EXISTS idx_pagos_modulo
    ON pagos(modulo);
`);

module.exports = db;