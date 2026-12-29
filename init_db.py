"""Initialize the local LEVELUP SQLite database without starting the web server."""
from pathlib import Path
import os
import sqlite3

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("LEVELUP_DB_PATH", BASE_DIR / "instance" / "levelup.sqlite3"))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
SCHEMA_PATH = BASE_DIR / "schema.sql"

with sqlite3.connect(DB_PATH) as db:
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    db.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    db.execute("CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
    db.execute("INSERT OR REPLACE INTO app_meta(key,value) VALUES('schema_version','1')")

print(f"Database LEVELUP siap: {DB_PATH}")
print("Tabel: customers, workers, orders, assignment_history, app_meta")
