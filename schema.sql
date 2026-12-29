PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    customer_key TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact TEXT NOT NULL DEFAULT '',
    games TEXT NOT NULL DEFAULT '*',
    services TEXT NOT NULL DEFAULT 'Progress Support,Coaching Personal,Mabar Partner',
    max_active_orders INTEGER NOT NULL DEFAULT 3 CHECK(max_active_orders BETWEEN 1 AND 20),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    game_name TEXT NOT NULL,
    player_id TEXT NOT NULL DEFAULT '',
    service_type TEXT NOT NULL,
    duration_hours INTEGER NOT NULL DEFAULT 1,
    preferred_date TEXT NOT NULL DEFAULT '',
    order_note TEXT NOT NULL DEFAULT '',
    amount INTEGER NOT NULL,
    amount_note TEXT NOT NULL DEFAULT '',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    payment_method TEXT NOT NULL DEFAULT '',
    payment_reference TEXT NOT NULL DEFAULT '',
    payment_mode TEXT NOT NULL DEFAULT 'local_demo',
    order_status TEXT NOT NULL DEFAULT 'awaiting_payment',
    preferred_worker_id INTEGER REFERENCES workers(id) ON DELETE SET NULL,
    assigned_worker_id INTEGER REFERENCES workers(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    paid_at TEXT NOT NULL DEFAULT '',
    assigned_at TEXT NOT NULL DEFAULT '',
    completed_at TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS assignment_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    worker_id INTEGER NOT NULL REFERENCES workers(id),
    assigned_by TEXT NOT NULL,
    strategy TEXT NOT NULL,
    assigned_at TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_worker_status ON orders(assigned_worker_id, order_status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_assignments_order ON assignment_history(order_id, assigned_at DESC);

CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_key ON customers(customer_key) WHERE customer_key <> '';
INSERT INTO app_meta(key, value) VALUES('schema_version', '2')
ON CONFLICT(key) DO UPDATE SET value='2';
