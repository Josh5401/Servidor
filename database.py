import os
import shutil
import sqlite3
import json
import time
import urllib.request
import urllib.error
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = os.environ.get('VERCEL') == '1'
TURSO_URL = (os.environ.get('TURSO_DATABASE_URL') or '').strip()
TURSO_TOKEN = (os.environ.get('TURSO_AUTH_TOKEN') or '').strip()
USE_TURSO = bool(TURSO_URL and TURSO_TOKEN)
MAX_AUDIO_BYTES = 100 * 1024 * 1024  # 100 MB máximo por archivo completo

if IS_VERCEL:
    DB_PATH = '/tmp/usuarios_sistema.db'
    UPLOAD_FOLDER = '/tmp/uploads'
    LIVE_CODE_DIR = '/tmp/live_code'
    origen_db = os.path.join(BASE_DIR, 'usuarios_sistema.db')
    if not os.path.exists(DB_PATH) and os.path.exists(origen_db):
        shutil.copy2(origen_db, DB_PATH)
    os.makedirs(LIVE_CODE_DIR, exist_ok=True)
else:
    DB_PATH = os.path.join(BASE_DIR, 'usuarios_sistema.db')
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')
    LIVE_CODE_DIR = None

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


class TursoHTTPCursor:
    def __init__(self, http_url, token):
        self.http_url = http_url
        self.token = token
        self.description = []
        self._rows = []
        self._idx = 0

    def _encode_arg(self, val):
        if val is None:
            return {"type": "null"}
        if isinstance(val, bool):
            return {"type": "integer", "value": "1" if val else "0"}
        if isinstance(val, int):
            return {"type": "integer", "value": str(val)}
        if isinstance(val, float):
            return {"type": "float", "value": val}
        return {"type": "text", "value": str(val)}

    def _decode_cell(self, cell):
        t = cell.get("type")
        if t == "null":
            return None
        if t == "integer":
            return int(cell["value"])
        if t == "float":
            return float(cell["value"])
        if t == "blob":
            return cell.get("base64", "")
        return cell.get("value", "")

    def execute(self, sql, params=()):
        stmt = {"sql": sql}
        if params:
            stmt["args"] = [self._encode_arg(p) for p in params]

        payload = json.dumps({
            "requests": [
                {"type": "execute", "stmt": stmt},
                {"type": "close"}
            ]
        }).encode("utf-8")

        req = urllib.request.Request(
            f"{self.http_url}/v2/pipeline",
            data=payload,
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "User-Agent": "JoshiArchive/4.3-oficial"
            },
            method="POST"
        )

        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Turso HTTP {e.code}: {detail}")

        first = data["results"][0]
        if first.get("type") == "error":
            raise RuntimeError(first.get("error", {}).get("message", "Error SQL en Turso"))

        result = first["response"]["result"]
        cols = [c["name"] for c in result.get("cols", [])]
        self.description = [(c,) for c in cols]
        self._rows = [
            tuple(self._decode_cell(cell) for cell in row)
            for row in result.get("rows", [])
        ]
        self._idx = 0
        return self

    def fetchone(self):
        if self._idx >= len(self._rows):
            return None
        row = self._rows[self._idx]
        self._idx += 1
        return row

    def fetchall(self):
        rem = self._rows[self._idx:]
        self._idx = len(self._rows)
        return rem


class TursoHTTPConnection:
    def __init__(self, url, token):
        if url.startswith("libsql://"):
            url = "https://" + url[len("libsql://"):]
        elif url.startswith("turso://"):
            url = "https://" + url[len("turso://"):]
        self.http_url = url.rstrip("/")
        self.token = token

    def cursor(self):
        return TursoHTTPCursor(self.http_url, self.token)

    def commit(self):
        pass

    def close(self):
        pass


def get_db():
    if USE_TURSO:
        return TursoHTTPConnection(TURSO_URL, TURSO_TOKEN)
    conn = sqlite3.connect(DB_PATH, timeout=30.0, check_same_thread=False)
    conn.execute("PRAGMA busy_timeout = 30000")
    return conn


def run_db(fn):
    last_err = None
    for attempt in range(5):
        conn = None
        try:
            conn = get_db()
            result = fn(conn)
            conn.commit()
            return result
        except Exception as e:
            last_err = e
            if "locked" in str(e).lower() and attempt < 4:
                time.sleep(0.25 * (attempt + 1))
                continue
            raise
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
    raise last_err


def fetch_one_dict(cursor):
    row = cursor.fetchone()
    if not row:
        return None
    cols = [col[0] for col in cursor.description]
    return dict(zip(cols, row))


def fetch_all_dicts(cursor):
    rows = cursor.fetchall()
    if not rows:
        return []
    cols = [col[0] for col in cursor.description]
    return [dict(zip(cols, r)) for r in rows]


def is_admin_user(cur, correo):
    if not correo:
        return False
    cur.execute("SELECT rango FROM usuarios WHERE LOWER(correo) = LOWER(?)", (correo,))
    row = cur.fetchone()
    return bool(row and str(row[0] or '').strip().lower() == 'admin')


def ensure_user_images_table(cur):
    cur.execute('''
        CREATE TABLE IF NOT EXISTS user_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            titulo TEXT,
            imagen TEXT NOT NULL,
            created_at TEXT
        )
    ''')


def ensure_audio_tables(cur):
    cur.execute('''
        CREATE TABLE IF NOT EXISTS audio_folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            nombre TEXT NOT NULL,
            color TEXT DEFAULT '#b388ff',
            created_at TEXT
        )
    ''')
    cur.execute('''
        CREATE TABLE IF NOT EXISTS user_audios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            folder_id INTEGER,
            num_disco TEXT,
            num_cancion TEXT,
            titulo TEXT,
            artista TEXT,
            album_artist TEXT,
            productor TEXT,
            album TEXT,
            genero TEXT,
            anio TEXT,
            comentarios TEXT,
            portada TEXT,
            audio_src TEXT NOT NULL,
            filename TEXT,
            mime_type TEXT,
            created_at TEXT
        )
    ''')
    for col_def in [
        "num_disco TEXT",
        "num_cancion TEXT",
        "album_artist TEXT",
        "productor TEXT"
    ]:
        try:
            cur.execute(f"ALTER TABLE user_audios ADD COLUMN {col_def}")
        except Exception:
            pass


def ensure_drive_links_table(cur):
    cur.execute('''
        CREATE TABLE IF NOT EXISTS drive_links (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            nombre_carpeta TEXT NOT NULL,
            color_carpeta TEXT DEFAULT '#00e676',
            titulo TEXT NOT NULL,
            url TEXT NOT NULL,
            descripcion TEXT,
            created_at TEXT
        )
    ''')


def ensure_about_table(cur):
    cur.execute('''
        CREATE TABLE IF NOT EXISTS site_settings (
            clave TEXT PRIMARY KEY,
            valor TEXT
        )
    ''')
    try:
        cur.execute("PRAGMA table_info(site_settings)")
        cols = [str(row[1]).strip().lower() for row in cur.fetchall() if len(row) > 1]
        if cols and ('clave' not in cols or 'valor' not in cols):
            if 'key' in cols and 'value' in cols:
                cur.execute("ALTER TABLE site_settings RENAME TO site_settings_legacy")
                cur.execute('''
                    CREATE TABLE site_settings (
                        clave TEXT PRIMARY KEY,
                        valor TEXT
                    )
                ''')
                cur.execute("INSERT OR IGNORE INTO site_settings (clave, valor) SELECT key, value FROM site_settings_legacy")
                cur.execute("DROP TABLE site_settings_legacy")
            else:
                if 'clave' not in cols:
                    cur.execute("ALTER TABLE site_settings ADD COLUMN clave TEXT")
                if 'valor' not in cols:
                    cur.execute("ALTER TABLE site_settings ADD COLUMN valor TEXT")
    except Exception:
        pass


def ensure_feedback_table(cur):
    cur.execute('''
        CREATE TABLE IF NOT EXISTS feedback_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            nombre TEXT,
            user_unico TEXT,
            foto TEXT,
            categoria TEXT DEFAULT 'Sugerencia',
            mensaje TEXT NOT NULL,
            admin_respuesta TEXT,
            created_at TEXT,
            replied_at TEXT
        )
    ''')



def touch_presence(cur, correo, is_init=False):
    if not correo:
        return
    now = int(time.time())
    cur.execute("SELECT last_seen, session_start FROM usuarios WHERE LOWER(correo) = LOWER(?)", (correo,))
    row = cur.fetchone()
    if not row:
        return
    prev_seen = int(row[0]) if row[0] and str(row[0]).isdigit() else 0
    sess_start = int(row[1]) if row[1] and str(row[1]).isdigit() else 0

    if is_init or prev_seen == 0 or sess_start == 0 or (now - prev_seen) > 600:
        sess_start = now
        mins = 0
    else:
        mins = max(1, (now - sess_start) // 60)

    cur.execute(
        "UPDATE usuarios SET last_seen = ?, session_start = ?, active_minutes = ? WHERE LOWER(correo) = LOWER(?)",
        (str(now), str(sess_start), mins, correo)
    )



def init_db():
    def _setup(conn):
        cur = conn.cursor()
        cur.execute('''
            CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nombre TEXT,
                correo TEXT UNIQUE,
                password TEXT,
                foto TEXT DEFAULT 'default.png',
                rango TEXT DEFAULT 'User',
                fecha_nac TEXT,
                user_unico TEXT UNIQUE,
                cumpleanos TEXT,
                last_seen TEXT,
                session_start TEXT,
                active_minutes INTEGER DEFAULT 0
            )
        ''')

        ensure_user_images_table(cur)
        ensure_audio_tables(cur)
        ensure_drive_links_table(cur)
        ensure_about_table(cur)
        ensure_feedback_table(cur)

        for col_def in [
            "cumpleanos TEXT",
            "last_seen TEXT",
            "session_start TEXT",
            "active_minutes INTEGER DEFAULT 0"
        ]:
            try:
                cur.execute(f"ALTER TABLE usuarios ADD COLUMN {col_def}")
            except Exception:
                pass

        if USE_TURSO:
            cur.execute("SELECT COUNT(*) FROM usuarios")
            total = cur.fetchone()[0]
            local_seed = os.path.join(BASE_DIR, 'usuarios_sistema.db')
            if total == 0 and os.path.exists(local_seed):
                try:
                    lconn = sqlite3.connect(local_seed)
                    lcur = lconn.cursor()
                    lcur.execute("SELECT nombre, correo, password, foto, rango, fecha_nac, user_unico FROM usuarios")
                    for row in lcur.fetchall():
                        cur.execute('''
                            INSERT OR IGNORE INTO usuarios (nombre, correo, password, foto, rango, fecha_nac, user_unico)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        ''', row)
                    lconn.close()
                except Exception as me:
                    print("Aviso migración Turso:", me)

        mi_correo = "avion18040@gmail.com"
        cur.execute("SELECT id FROM usuarios WHERE correo = ?", (mi_correo,))
        if not cur.fetchone():
            hash_pass = generate_password_hash('123095', method='pbkdf2:sha256')
            cur.execute('''
                INSERT INTO usuarios (nombre, correo, password, rango, user_unico, fecha_nac)
                VALUES ('Admin Joshi', ?, ?, 'Admin', 'Avion18', 'OFICIAL 4.3')
            ''', (mi_correo, hash_pass))

    try:
        run_db(_setup)
    except Exception as e:
        print("Aviso init_db:", e)
