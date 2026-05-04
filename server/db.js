'use strict';

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.NODE_ENV === 'test'
  ? ':memory:'
  : path.join(__dirname, 'financas.db');

const db = new Database(DB_PATH);

// Performance e integridade referencial
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id           TEXT    PRIMARY KEY,
    email        TEXT    UNIQUE NOT NULL,
    password_hash TEXT   NOT NULL,
    created_at   INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id          TEXT    PRIMARY KEY,
    user_id     TEXT    NOT NULL,
    description TEXT    NOT NULL,
    amount      REAL    NOT NULL CHECK(amount > 0),
    type        TEXT    NOT NULL CHECK(type IN ('income', 'expense')),
    category    TEXT    NOT NULL,
    date        TEXT    NOT NULL,
    note        TEXT    DEFAULT '',
    source      TEXT    DEFAULT 'manual',
    pluggy_id   TEXT,
    created_at  INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS pluggy_items (
    id         TEXT    PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    item_id    TEXT    NOT NULL,
    bank_name  TEXT,
    status     TEXT    DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_tx_user  ON transactions(user_id);
  CREATE INDEX IF NOT EXISTS idx_tx_date  ON transactions(date);
  CREATE INDEX IF NOT EXISTS idx_pi_user  ON pluggy_items(user_id);
`);

module.exports = db;
