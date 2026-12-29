from __future__ import annotations

import csv
import io
import json
import os
import re
import secrets
import sqlite3
from datetime import date, datetime, timezone
from contextlib import contextmanager
from functools import wraps
from pathlib import Path
from typing import Any

from flask import (
    Flask, Response, abort, flash, jsonify, redirect, render_template,
    request, send_from_directory, session, url_for,
)

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("LEVELUP_DB_PATH", BASE_DIR / "instance" / "levelup.sqlite3"))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

app = Flask(__name__, static_folder="frontend", static_url_path="")
app.config.update(
    SECRET_KEY=os.environ.get("LEVELUP_SECRET_KEY") or secrets.token_hex(32),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)
ADMIN_USERNAME = os.environ.get("LEVELUP_ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.environ.get("LEVELUP_ADMIN_PASSWORD", "admin123")

SERVICE_PRICES = {
    "Progress Support": {"base_price": 25000, "billing": "order"},
    "Coaching Personal": {"base_price": 35000, "billing": "hour"},
    "Mabar Partner": {"base_price": 20000, "billing": "hour"},
}
ACTIVE_ORDER_STATUSES = ("assigned", "in_progress")
ORDER_STATUS_LABELS = {
    "awaiting_payment": "Menunggu pembayaran",
    "paid_waiting_worker": "Menunggu pekerja",
    "assigned": "Pekerja ditugaskan",
    "in_progress": "Sedang dikerjakan",
    "completed": "Selesai",
    "cancelled": "Dibatalkan",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 10000")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_db() as db:
        db.execute("PRAGMA journal_mode = WAL")
        db.executescript("""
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
        """)
        # Lightweight migrations keep existing local databases usable.
        customer_columns = {row[1] for row in db.execute("PRAGMA table_info(customers)").fetchall()}
        if "customer_key" not in customer_columns:
            db.execute("ALTER TABLE customers ADD COLUMN customer_key TEXT NOT NULL DEFAULT ''")
        order_columns = {row[1] for row in db.execute("PRAGMA table_info(orders)").fetchall()}
        if "preferred_worker_id" not in order_columns:
            db.execute("ALTER TABLE orders ADD COLUMN preferred_worker_id INTEGER REFERENCES workers(id) ON DELETE SET NULL")
        db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_key ON customers(customer_key) WHERE customer_key <> ''")
        db.execute("INSERT INTO app_meta(key, value) VALUES('schema_version', '2') ON CONFLICT(key) DO UPDATE SET value='2'")


def csrf_token() -> str:
    token = session.get("csrf_token")
    if not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


@app.context_processor
def inject_template_globals():
    return {"csrf_token": csrf_token, "status_labels": ORDER_STATUS_LABELS}


def admin_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("admin_logged_in"):
            return redirect(url_for("admin_login", next=request.path))
        return view(*args, **kwargs)
    return wrapped


def verify_csrf() -> None:
    supplied = request.form.get("csrf_token", "")
    expected = session.get("csrf_token", "")
    if not supplied or not expected or not secrets.compare_digest(supplied, expected):
        abort(400, description="Token formulir tidak valid. Muat ulang halaman lalu coba lagi.")


def clean_text(value: Any, limit: int, field: str, required: bool = False) -> str:
    text = str(value or "").strip()
    if required and not text:
        raise ValueError(f"{field} wajib diisi.")
    if len(text) > limit:
        raise ValueError(f"{field} terlalu panjang (maksimal {limit} karakter).")
    return text


def create_order_code() -> str:
    date_part = datetime.now().strftime("%Y%m%d")
    return f"LVL-{date_part}-{secrets.token_hex(3).upper()}"


def serialize_order(row: sqlite3.Row) -> dict[str, Any]:
    result = dict(row)
    result["status_label"] = ORDER_STATUS_LABELS.get(result.get("order_status"), result.get("order_status"))
    return result


def csv_values(raw: str) -> list[str]:
    return [item.strip() for item in (raw or "").split(",") if item.strip()]


def worker_compatibility(worker: sqlite3.Row, order: sqlite3.Row) -> bool:
    """Workers are not filtered by the game's name; only service capability applies."""
    services = [x.casefold() for x in csv_values(worker["services"])]
    return order["service_type"].casefold() in services


def worker_supports_service(worker: sqlite3.Row, service_type: str) -> bool:
    services = [x.casefold() for x in csv_values(worker["services"])]
    return service_type.casefold() in services


def available_workers(db: sqlite3.Connection, service_type: str) -> list[dict[str, Any]]:
    """Return active, non-full workers for a service; game name is not a filter."""
    rows = db.execute("SELECT * FROM workers WHERE is_active=1 ORDER BY name COLLATE NOCASE").fetchall()
    result: list[dict[str, Any]] = []
    for worker in rows:
        if not worker_supports_service(worker, service_type):
            continue
        active = worker_load(db, worker["id"])
        capacity = int(worker["max_active_orders"])
        if active >= capacity:
            continue
        result.append({
            "id": worker["id"],
            "name": worker["name"],
            "active_orders": active,
            "max_active_orders": capacity,
            "available_slots": capacity - active,
        })
    return result


def worker_load(db: sqlite3.Connection, worker_id: int) -> int:
    placeholders = ",".join("?" for _ in ACTIVE_ORDER_STATUSES)
    row = db.execute(
        f"SELECT COUNT(*) AS total FROM orders WHERE assigned_worker_id=? AND order_status IN ({placeholders})",
        (worker_id, *ACTIVE_ORDER_STATUSES),
    ).fetchone()
    return int(row["total"])


def choose_worker(db: sqlite3.Connection, order: sqlite3.Row) -> sqlite3.Row | None:
    candidates = db.execute("SELECT * FROM workers WHERE is_active=1 ORDER BY id").fetchall()
    ranked: list[tuple[float, int, int, sqlite3.Row]] = []
    for worker in candidates:
        if not worker_compatibility(worker, order):
            continue
        active = worker_load(db, worker["id"])
        capacity = max(1, int(worker["max_active_orders"]))
        if active >= capacity:
            continue
        # Utamakan rasio beban paling rendah; jika seri, pilih jumlah pekerjaan aktif paling sedikit.
        ranked.append((active / capacity, active, worker["id"], worker))
    if not ranked:
        return None
    ranked.sort(key=lambda item: (item[0], item[1], item[2]))
    return ranked[0][3]


def assign_order(db: sqlite3.Connection, order_id: int, worker_id: int | None, assigned_by: str, strategy: str) -> str:
    order = db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
    if not order:
        raise ValueError("Pesanan tidak ditemukan.")
    if order["payment_status"] != "paid_demo":
        raise ValueError("Pesanan hanya dapat ditugaskan setelah status pembayaran tercatat lunas dalam simulasi.")
    if order["order_status"] != "paid_waiting_worker":
        raise ValueError("Pesanan tidak sedang menunggu penugasan pekerja.")

    if worker_id is None:
        worker = choose_worker(db, order)
        if worker is None:
            return "Tidak ada pekerja aktif dengan layanan yang sesuai atau semua pekerja sedang penuh. Pesanan tetap menunggu pekerja."
        worker_id = int(worker["id"])
    else:
        worker = db.execute("SELECT * FROM workers WHERE id=? AND is_active=1", (worker_id,)).fetchone()
        if not worker:
            raise ValueError("Pekerja tidak ditemukan atau sedang nonaktif.")
        if not worker_compatibility(worker, order):
            raise ValueError("Pekerja tersebut belum terdaftar untuk menangani jenis layanan pesanan ini.")
        if worker_load(db, worker_id) >= int(worker["max_active_orders"]):
            raise ValueError("Kapasitas pekerja tersebut sedang penuh.")

    assigned_at = now_iso()
    db.execute(
        "UPDATE orders SET assigned_worker_id=?, order_status='assigned', assigned_at=? WHERE id=?",
        (worker_id, assigned_at, order_id),
    )
    db.execute(
        "INSERT INTO assignment_history(order_id, worker_id, assigned_by, strategy, assigned_at) VALUES(?,?,?,?,?)",
        (order_id, worker_id, assigned_by, strategy, assigned_at),
    )
    return f"Pesanan {order['order_code']} berhasil ditugaskan kepada {worker['name']}."


@app.get("/")
def home():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/workers/available")
def api_available_workers():
    service = clean_text(request.args.get("serviceType"), 40, "Layanan", True)
    if service not in SERVICE_PRICES:
        return jsonify({"ok": False, "error": "Pilihan layanan tidak valid."}), 400
    with get_db() as db:
        workers = available_workers(db, service)
    return jsonify({"ok": True, "workers": workers, "filter": "service_and_capacity_only"})


@app.get("/api/my-orders")
def api_my_orders():
    customer_key = request.headers.get("X-Customer-Key", "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{32,80}", customer_key):
        return jsonify({"ok": False, "error": "Identitas pelanggan tidak valid pada perangkat ini."}), 400
    with get_db() as db:
        customer = db.execute("SELECT id FROM customers WHERE customer_key=?", (customer_key,)).fetchone()
        if not customer:
            return jsonify({"ok": True, "orders": []})
        rows = db.execute("""
            SELECT o.order_code, o.game_name, o.player_id, o.service_type, o.duration_hours,
                   o.amount, o.payment_status, o.payment_method, o.order_status, o.created_at,
                   o.paid_at, o.preferred_worker_id, o.assigned_worker_id,
                   aw.name AS assigned_worker_name, pw.name AS preferred_worker_name
            FROM orders o
            LEFT JOIN workers aw ON aw.id=o.assigned_worker_id
            LEFT JOIN workers pw ON pw.id=o.preferred_worker_id
            WHERE o.customer_id=?
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT 100
        """, (customer["id"],)).fetchall()
    result = []
    for row in rows:
        item = dict(row)
        item["status_label"] = ORDER_STATUS_LABELS.get(item["order_status"], item["order_status"])
        item["payment_label"] = "Lunas · Demo" if item["payment_status"] == "paid_demo" else "Belum dibayar"
        result.append(item)
    return jsonify({"ok": True, "orders": result})


@app.post("/api/orders")
def api_create_order():
    try:
        payload = request.get_json(silent=True) or {}
        name = clean_text(payload.get("customerName"), 50, "Nama pelanggan", True)
        game = clean_text(payload.get("gameName"), 60, "Nama game", True)
        player_id = clean_text(payload.get("playerId"), 50, "Player ID")
        service = clean_text(payload.get("serviceType"), 40, "Layanan", True)
        note = clean_text(payload.get("orderNote"), 300, "Catatan")
        preferred_date = clean_text(payload.get("preferredDate"), 10, "Tanggal pilihan")
        customer_key = clean_text(payload.get("customerKey"), 80, "Identitas pelanggan", True)
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,80}", customer_key):
            raise ValueError("Identitas pelanggan tidak valid. Muat ulang halaman lalu coba lagi.")
        if service not in SERVICE_PRICES:
            raise ValueError("Pilihan layanan tidak valid.")
        duration = int(payload.get("durationHours") or 1)
        if duration not in (1, 2, 3):
            raise ValueError("Durasi harus antara 1 sampai 3 jam.")
        if service == "Progress Support" and payload.get("complianceConfirm") is not True:
            raise ValueError("Konfirmasi aturan game diperlukan untuk Progress Support.")
        if preferred_date:
            try:
                if date.fromisoformat(preferred_date) < date.today():
                    raise ValueError("Tanggal pilihan tidak boleh berada di masa lalu.")
            except ValueError as exc:
                if "masa lalu" in str(exc):
                    raise
                raise ValueError("Format tanggal pilihan tidak valid.") from exc

        preferred_worker_id = payload.get("preferredWorkerId")
        if preferred_worker_id in (None, "", 0, "0"):
            preferred_worker_id = None
        else:
            preferred_worker_id = int(preferred_worker_id)

        price = SERVICE_PRICES[service]
        amount = price["base_price"] * duration if price["billing"] == "hour" else price["base_price"]
        amount_note = "Harga awal; nominal akhir dikonfirmasi admin sebelum layanan dimulai." if service == "Progress Support" else "Estimasi berdasarkan durasi yang dipilih."
        created = now_iso()
        code = create_order_code()
        with get_db() as db:
            if preferred_worker_id is not None:
                worker = db.execute("SELECT * FROM workers WHERE id=? AND is_active=1", (preferred_worker_id,)).fetchone()
                if not worker or not worker_supports_service(worker, service):
                    raise ValueError("Pekerja pilihan tidak tersedia untuk layanan ini. Silakan pilih pekerja lain atau biarkan admin memilih.")
                if worker_load(db, preferred_worker_id) >= int(worker["max_active_orders"]):
                    raise ValueError("Kapasitas pekerja pilihan sedang penuh. Silakan pilih pekerja lain atau biarkan admin memilih.")
                preferred_worker_name = worker["name"]
            else:
                preferred_worker_name = ""

            customer = db.execute("SELECT id FROM customers WHERE customer_key=?", (customer_key,)).fetchone()
            if customer:
                customer_id = customer["id"]
                db.execute("UPDATE customers SET name=? WHERE id=?", (name, customer_id))
            else:
                cursor = db.execute("INSERT INTO customers(name, customer_key, created_at) VALUES(?,?,?)", (name, customer_key, created))
                customer_id = cursor.lastrowid
            cursor = db.execute("""
                INSERT INTO orders(
                    order_code, customer_id, game_name, player_id, service_type, duration_hours,
                    preferred_date, order_note, amount, amount_note, payment_status,
                    payment_mode, order_status, preferred_worker_id, created_at
                ) VALUES(?,?,?,?,?,?,?,?,?,?, 'pending', 'local_demo', 'awaiting_payment', ?, ?)
            """, (code, customer_id, game, player_id, service, duration, preferred_date, note, amount, amount_note, preferred_worker_id, created))
            order_id = cursor.lastrowid
        return jsonify({"ok": True, "order": {
            "id": order_id, "order_code": code, "customer_name": name, "game_name": game,
            "player_id": player_id, "service_type": service, "duration_hours": duration,
            "preferred_date": preferred_date, "order_note": note, "amount": amount,
            "amount_note": amount_note, "payment_status": "pending", "order_status": "awaiting_payment",
            "preferred_worker_id": preferred_worker_id, "preferred_worker_name": preferred_worker_name,
            "created_at": created,
        }}), 201
    except (ValueError, TypeError) as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except sqlite3.Error:
        app.logger.exception("Database error saat membuat pesanan")
        return jsonify({"ok": False, "error": "Pesanan belum dapat disimpan. Coba lagi."}), 500

@app.post("/api/orders/<order_code>/simulate-payment")
def api_simulate_payment(order_code: str):
    payload = request.get_json(silent=True) or {}
    customer_key = clean_text(payload.get("customerKey"), 80, "Identitas pelanggan", True)
    if not re.fullmatch(r"[A-Za-z0-9_-]{32,80}", customer_key):
        return jsonify({"ok": False, "error": "Identitas pelanggan tidak valid."}), 400
    method = clean_text(payload.get("paymentMethod"), 30, "Metode pembayaran", True)
    if method not in ("QRIS", "Virtual Account", "E-Wallet"):
        return jsonify({"ok": False, "error": "Metode pembayaran tidak valid."}), 400
    reference = f"DEMO-{secrets.token_hex(4).upper()}"
    paid_at = now_iso()
    assigned_worker_name = ""
    selected_worker_unavailable = False
    with get_db() as db:
        order = db.execute("SELECT * FROM orders WHERE order_code=?", (order_code,)).fetchone()
        if not order:
            return jsonify({"ok": False, "error": "Pesanan tidak ditemukan."}), 404
        customer = db.execute("SELECT customer_key FROM customers WHERE id=?", (order["customer_id"],)).fetchone()
        # New customer records are bound to a random browser key. Legacy demo records
        # with an empty key remain manageable for backward compatibility.
        if customer and customer["customer_key"] and not secrets.compare_digest(customer["customer_key"], customer_key):
            return jsonify({"ok": False, "error": "Pesanan ini tidak terhubung dengan perangkat pelanggan ini."}), 403
        if order["payment_status"] == "paid_demo":
            current = db.execute("""
                SELECT o.order_status, w.name AS worker_name FROM orders o
                LEFT JOIN workers w ON w.id=o.assigned_worker_id WHERE o.id=?
            """, (order["id"],)).fetchone()
            return jsonify({"ok": True, "already_paid": True, "payment_status": "paid_demo", "order_status": current["order_status"], "assigned_worker_name": current["worker_name"] or "", "message": "Pesanan ini sudah berstatus lunas dalam simulasi."})
        db.execute("""
            UPDATE orders SET payment_status='paid_demo', payment_method=?, payment_reference=?,
            paid_at=?, order_status='paid_waiting_worker' WHERE id=?
        """, (method, reference, paid_at, order["id"]))

        # Jika pelanggan memilih pekerja, coba tugaskan setelah pembayaran tercatat.
        # Bila pekerja menjadi penuh saat checkout, pesanan tetap menunggu admin.
        if order["preferred_worker_id"] is not None:
            try:
                assign_order(db, order["id"], int(order["preferred_worker_id"]), "customer", "customer_choice")
            except ValueError:
                selected_worker_unavailable = True
        current = db.execute("""
            SELECT o.order_status, w.name AS worker_name FROM orders o
            LEFT JOIN workers w ON w.id=o.assigned_worker_id WHERE o.id=?
        """, (order["id"],)).fetchone()
        assigned_worker_name = current["worker_name"] or ""
        final_order_status = current["order_status"]
    return jsonify({
        "ok": True, "payment_status": "paid_demo", "order_status": final_order_status,
        "payment_method": method, "payment_reference": reference, "paid_at": paid_at,
        "assigned_worker_name": assigned_worker_name,
        "selected_worker_unavailable": selected_worker_unavailable,
    })

@app.get("/admin/login")
def admin_login():
    if session.get("admin_logged_in"):
        return redirect(url_for("admin_dashboard"))
    return render_template("login.html")


@app.post("/admin/login")
def admin_login_post():
    verify_csrf()
    username = request.form.get("username", "")
    password = request.form.get("password", "")
    if secrets.compare_digest(username, ADMIN_USERNAME) and secrets.compare_digest(password, ADMIN_PASSWORD):
        session.clear()
        session["admin_logged_in"] = True
        session["admin_username"] = username
        session["csrf_token"] = secrets.token_urlsafe(32)
        flash("Berhasil masuk ke dashboard LEVELUP.", "success")
        next_url = request.args.get("next", "")
        return redirect(next_url if next_url.startswith("/admin") else url_for("admin_dashboard"))
    flash("Username atau password tidak sesuai.", "error")
    return redirect(url_for("admin_login"))


@app.post("/admin/logout")
@admin_required
def admin_logout():
    verify_csrf()
    session.clear()
    flash("Kamu sudah keluar dari dashboard.", "success")
    return redirect(url_for("admin_login"))


@app.get("/admin")
@admin_required
def admin_dashboard():
    status_filter = request.args.get("status", "all")
    search = request.args.get("q", "").strip()[:80]
    allowed_statuses = set(ORDER_STATUS_LABELS)
    if status_filter not in allowed_statuses and status_filter != "all":
        status_filter = "all"
    where: list[str] = []
    params: list[Any] = []
    if status_filter != "all":
        where.append("o.order_status=?")
        params.append(status_filter)
    if search:
        where.append("(o.order_code LIKE ? OR c.name LIKE ? OR o.game_name LIKE ? OR o.service_type LIKE ?)")
        params.extend([f"%{search}%"] * 4)
    where_sql = (" WHERE " + " AND ".join(where)) if where else ""
    with get_db() as db:
        stats = {
            "total": db.execute("SELECT COUNT(*) FROM orders").fetchone()[0],
            "awaiting_payment": db.execute("SELECT COUNT(*) FROM orders WHERE order_status='awaiting_payment'").fetchone()[0],
            "waiting_worker": db.execute("SELECT COUNT(*) FROM orders WHERE order_status='paid_waiting_worker'").fetchone()[0],
            "active": db.execute("SELECT COUNT(*) FROM orders WHERE order_status IN ('assigned','in_progress')").fetchone()[0],
            "completed": db.execute("SELECT COUNT(*) FROM orders WHERE order_status='completed'").fetchone()[0],
        }
        orders = db.execute(f"""
            SELECT o.*, c.name AS customer_name, w.name AS worker_name, pw.name AS preferred_worker_name
            FROM orders o JOIN customers c ON c.id=o.customer_id
            LEFT JOIN workers w ON w.id=o.assigned_worker_id
            LEFT JOIN workers pw ON pw.id=o.preferred_worker_id
            {where_sql}
            ORDER BY o.created_at DESC LIMIT 250
        """, params).fetchall()
        workers = db.execute("SELECT * FROM workers ORDER BY is_active DESC, name COLLATE NOCASE").fetchall()
        worker_loads = {worker["id"]: worker_load(db, worker["id"]) for worker in workers}
        histories = {}
        for row in db.execute("""
            SELECT h.order_id, h.assigned_by, h.strategy, h.assigned_at, w.name AS worker_name
            FROM assignment_history h JOIN workers w ON w.id=h.worker_id
            ORDER BY h.assigned_at DESC
        """).fetchall():
            histories.setdefault(row["order_id"], []).append(dict(row))
        compatible_workers = {}
        for order in orders:
            compatible_workers[order["id"]] = [dict(w) for w in workers if w["is_active"] and worker_compatibility(w, order) and worker_loads[w["id"]] < w["max_active_orders"]]
    return render_template(
        "admin.html", stats=stats, orders=orders, workers=workers,
        worker_loads=worker_loads, compatible_workers=compatible_workers,
        histories=histories, status_filter=status_filter, search=search,
        status_options=ORDER_STATUS_LABELS,
    )


@app.get("/admin/api/summary")
@admin_required
def admin_api_summary():
    with get_db() as db:
        summary = {
            "total": db.execute("SELECT COUNT(*) FROM orders").fetchone()[0],
            "awaiting_payment": db.execute("SELECT COUNT(*) FROM orders WHERE order_status='awaiting_payment'").fetchone()[0],
            "waiting_worker": db.execute("SELECT COUNT(*) FROM orders WHERE order_status='paid_waiting_worker'").fetchone()[0],
        }
        latest = db.execute("SELECT order_code FROM orders ORDER BY id DESC LIMIT 1").fetchone()
        summary["latest_order_code"] = latest["order_code"] if latest else ""
    return jsonify({"ok": True, "summary": summary})


@app.post("/admin/orders/<int:order_id>/assign")
@admin_required
def admin_assign_order(order_id: int):
    verify_csrf()
    worker_value = request.form.get("worker_id", "")
    try:
        with get_db() as db:
            message = assign_order(db, order_id, int(worker_value), session.get("admin_username", "admin"), "manual")
        flash(message, "success")
    except (ValueError, TypeError) as exc:
        flash(str(exc), "error")
    return redirect(url_for("admin_dashboard") + f"#order-{order_id}")


@app.post("/admin/orders/<int:order_id>/auto-assign")
@admin_required
def admin_auto_assign_order(order_id: int):
    verify_csrf()
    try:
        with get_db() as db:
            message = assign_order(db, order_id, None, session.get("admin_username", "admin"), "auto_least_load")
        flash(message, "success" if message.startswith("Pesanan") else "warning")
    except ValueError as exc:
        flash(str(exc), "error")
    return redirect(url_for("admin_dashboard") + f"#order-{order_id}")


@app.post("/admin/auto-assign-all")
@admin_required
def admin_auto_assign_all():
    verify_csrf()
    assigned = 0
    waiting = 0
    with get_db() as db:
        orders = db.execute("SELECT * FROM orders WHERE payment_status='paid_demo' AND order_status='paid_waiting_worker' ORDER BY paid_at, id").fetchall()
        for order in orders:
            message = assign_order(db, order["id"], None, session.get("admin_username", "admin"), "auto_least_load")
            if message.startswith("Pesanan"):
                assigned += 1
            else:
                waiting += 1
    flash(f"Penugasan otomatis selesai: {assigned} pesanan ditugaskan, {waiting} masih menunggu pekerja yang cocok.", "success" if waiting == 0 else "warning")
    return redirect(url_for("admin_dashboard"))


@app.post("/admin/orders/<int:order_id>/status")
@admin_required
def admin_update_order_status(order_id: int):
    verify_csrf()
    new_status = request.form.get("order_status", "")
    with get_db() as db:
        order = db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
        if not order:
            flash("Pesanan tidak ditemukan.", "error")
        elif new_status == "in_progress" and order["order_status"] == "assigned":
            db.execute("UPDATE orders SET order_status='in_progress' WHERE id=?", (order_id,))
            flash("Status pesanan diperbarui menjadi sedang dikerjakan.", "success")
        elif new_status == "completed" and order["order_status"] == "in_progress":
            db.execute("UPDATE orders SET order_status='completed', completed_at=? WHERE id=?", (now_iso(), order_id))
            flash("Pesanan berhasil ditandai selesai.", "success")
        elif new_status == "cancelled" and order["order_status"] in ("awaiting_payment", "paid_waiting_worker", "assigned", "in_progress"):
            db.execute("UPDATE orders SET order_status='cancelled' WHERE id=?", (order_id,))
            flash("Pesanan ditandai dibatalkan.", "warning")
        else:
            flash("Perubahan status tersebut tidak diizinkan.", "error")
    return redirect(url_for("admin_dashboard") + f"#order-{order_id}")


@app.post("/admin/workers")
@admin_required
def admin_add_worker():
    verify_csrf()
    try:
        name = clean_text(request.form.get("name"), 70, "Nama pekerja", True)
        contact = clean_text(request.form.get("contact"), 80, "Kontak")
        games = clean_text(request.form.get("games") or "*", 250, "Daftar game")
        services = request.form.getlist("services")
        valid_services = set(SERVICE_PRICES)
        services = [item for item in services if item in valid_services]
        if not services:
            raise ValueError("Pilih minimal satu jenis layanan.")
        capacity = int(request.form.get("max_active_orders") or 3)
        if not 1 <= capacity <= 20:
            raise ValueError("Kapasitas harus antara 1 dan 20 pesanan aktif.")
        with get_db() as db:
            db.execute("""
                INSERT INTO workers(name, contact, games, services, max_active_orders, is_active, created_at)
                VALUES(?,?,?,?,?,1,?)
            """, (name, contact, games, ",".join(services), capacity, now_iso()))
        flash(f"Pekerja {name} berhasil ditambahkan.", "success")
    except (ValueError, TypeError) as exc:
        flash(str(exc), "error")
    return redirect(url_for("admin_dashboard") + "#workers")


@app.post("/admin/workers/<int:worker_id>/toggle")
@admin_required
def admin_toggle_worker(worker_id: int):
    verify_csrf()
    with get_db() as db:
        worker = db.execute("SELECT * FROM workers WHERE id=?", (worker_id,)).fetchone()
        if not worker:
            flash("Pekerja tidak ditemukan.", "error")
        else:
            new_value = 0 if worker["is_active"] else 1
            db.execute("UPDATE workers SET is_active=? WHERE id=?", (new_value, worker_id))
            flash(f"Status pekerja {worker['name']} diperbarui.", "success")
    return redirect(url_for("admin_dashboard") + "#workers")


@app.get("/admin/export/orders.csv")
@admin_required
def admin_export_orders():
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Kode Pesanan", "Pelanggan", "Game", "Player ID", "Layanan", "Durasi", "Nominal", "Pembayaran", "Status", "Pekerja", "Dibuat", "Dibayar"])
    with get_db() as db:
        rows = db.execute("""
            SELECT o.order_code, c.name, o.game_name, o.player_id, o.service_type, o.duration_hours,
            o.amount, o.payment_status, o.order_status, COALESCE(w.name,''), o.created_at, o.paid_at
            FROM orders o JOIN customers c ON c.id=o.customer_id
            LEFT JOIN workers w ON w.id=o.assigned_worker_id ORDER BY o.created_at DESC
        """).fetchall()
        writer.writerows([tuple(row) for row in rows])
    return Response("\ufeff" + output.getvalue(), mimetype="text/csv; charset=utf-8", headers={"Content-Disposition": "attachment; filename=levelup_orders.csv"})


@app.errorhandler(400)
def bad_request(error):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": getattr(error, "description", "Permintaan tidak valid.")}), 400
    return render_template("error.html", code=400, message=getattr(error, "description", "Permintaan tidak valid.")), 400


@app.errorhandler(404)
def not_found(error):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": "Data tidak ditemukan."}), 404
    return render_template("error.html", code=404, message="Halaman yang kamu cari tidak ditemukan."), 404


if __name__ == "__main__":
    init_db()
    print("\nLEVELUP local server is running")
    print("Website : http://127.0.0.1:5000")
    print("Admin   : http://127.0.0.1:5000/admin")
    print(f"SQLite  : {DB_PATH}")
    print(f"Login   : {ADMIN_USERNAME} / {'(set via LEVELUP_ADMIN_PASSWORD)' if 'LEVELUP_ADMIN_PASSWORD' in os.environ else 'admin123 (demo)'}\n")
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")), debug=False)
