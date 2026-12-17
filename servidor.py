from flask import Flask, render_template, render_template_string, request, jsonify, send_from_directory
import sqlite3
import os
import re
import shutil
import base64
import hashlib
import hmac
import json
import time
import xml.etree.ElementTree as ET
import urllib.parse
import urllib.request
import urllib.error
from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)

MAX_AUDIO_BYTES = 100 * 1024 * 1024  # 100 MB máximo por archivo completo
app.config['MAX_CONTENT_LENGTH'] = 105 * 1024 * 1024

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = os.environ.get('VERCEL') == '1'
TURSO_URL = (os.environ.get('TURSO_DATABASE_URL') or '').strip()
TURSO_TOKEN = (os.environ.get('TURSO_AUTH_TOKEN') or '').strip()
USE_TURSO = bool(TURSO_URL and TURSO_TOKEN)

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
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

YOUTUBE_CACHE = {"ts": 0, "videos": []}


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
                "User-Agent": "JoshiArchive/4.2-oficial"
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


def generate_s3_presigned_put(endpoint, region, bucket, access_key, secret_key, object_key, content_type, expires=900):
    now = datetime.now(timezone.utc)
    amz_date = now.strftime('%Y%m%dT%H%M%SZ')
    date_stamp = now.strftime('%Y%m%d')
    parsed = urllib.parse.urlparse(endpoint.rstrip('/'))
    host = parsed.netloc
    base_path = parsed.path.rstrip('/')
    encoded_key = urllib.parse.quote(object_key, safe='/')
    canonical_uri = f"{base_path}/{bucket}/{encoded_key}"

    credential_scope = f"{date_stamp}/{region}/s3/aws4_request"
    query_params = {
        'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
        'X-Amz-Credential': f"{access_key}/{credential_scope}",
        'X-Amz-Date': amz_date,
        'X-Amz-Expires': str(expires),
        'X-Amz-SignedHeaders': 'content-type;host'
    }
    canonical_querystring = '&'.join(
        f"{urllib.parse.quote(k, safe='')}={urllib.parse.quote(v, safe='')}"
        for k, v in sorted(query_params.items())
    )
    canonical_headers = f"content-type:{content_type}\nhost:{host}\n"
    signed_headers = "content-type;host"
    canonical_request = (
        f"PUT\n{canonical_uri}\n{canonical_querystring}\n"
        f"{canonical_headers}\n{signed_headers}\nUNSIGNED-PAYLOAD"
    )

    string_to_sign = (
        f"AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n"
        f"{hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()}"
    )

    def _sign(key, msg):
        return hmac.new(key, msg.encode('utf-8'), hashlib.sha256).digest()

    k_date = _sign(f"AWS4{secret_key}".encode('utf-8'), date_stamp)
    k_region = _sign(k_date, region)
    k_service = _sign(k_region, 's3')
    k_signing = _sign(k_service, 'aws4_request')
    signature = hmac.new(k_signing, string_to_sign.encode('utf-8'), hashlib.sha256).hexdigest()

    return f"{parsed.scheme}://{host}{canonical_uri}?{canonical_querystring}&X-Amz-Signature={signature}"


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


def get_file_map():
    return {
        'html': ('templates/index.html', os.path.join(BASE_DIR, 'templates', 'index.html')),
        'js': ('static/js/main.js', os.path.join(BASE_DIR, 'static', 'js', 'main.js')),
        'py': ('servidor.py', os.path.join(BASE_DIR, 'servidor.py'))
    }


def read_project_file(key):
    _, orig_path = get_file_map()[key]
    if IS_VERCEL and LIVE_CODE_DIR:
        live_path = os.path.join(LIVE_CODE_DIR, f"{key}.txt")
        if os.path.exists(live_path):
            with open(live_path, 'r', encoding='utf-8') as f:
                return f.read()
    with open(orig_path, 'r', encoding='utf-8') as f:
        return f.read()


def push_to_github(repo_path, content, token):
    api_url = f"https://api.github.com/repos/Josh5401/Servidor/contents/{repo_path}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "User-Agent": "JoshiArchive-Admin"
    }
    req_get = urllib.request.Request(api_url, headers=headers)
    with urllib.request.urlopen(req_get) as resp:
        sha = json.loads(resp.read().decode('utf-8'))['sha']

    payload = json.dumps({
        "message": f"Actualización desde panel admin: {repo_path}",
        "content": base64.b64encode(content.encode('utf-8')).decode('utf-8'),
        "sha": sha
    }).encode('utf-8')

    req_put = urllib.request.Request(api_url, data=payload, headers=headers, method='PUT')
    urllib.request.urlopen(req_put)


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
                VALUES ('Admin Joshi', ?, ?, 'Admin', 'Avion18', 'OFICIAL 4.2')
            ''', (mi_correo, hash_pass))

    try:
        run_db(_setup)
    except Exception as e:
        print("Aviso init_db:", e)


init_db()


@app.route('/')
def index():
    if IS_VERCEL and LIVE_CODE_DIR and os.path.exists(os.path.join(LIVE_CODE_DIR, 'html.txt')):
        return render_template_string(read_project_file('html'))
    return render_template('index.html')


@app.route('/static/js/main.js')
def serve_main_js():
    if IS_VERCEL and LIVE_CODE_DIR and os.path.exists(os.path.join(LIVE_CODE_DIR, 'js.txt')):
        return read_project_file('js'), 200, {'Content-Type': 'application/javascript; charset=utf-8'}
    return send_from_directory(os.path.join(BASE_DIR, 'static', 'js'), 'main.js')


@app.route('/uploads/<filename>')
def get_upload(filename):
    ruta_tmp = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if os.path.exists(ruta_tmp):
        return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

    ruta_static = os.path.join(BASE_DIR, 'static', 'uploads', filename)
    if os.path.exists(ruta_static):
        return send_from_directory(os.path.join(BASE_DIR, 'static', 'uploads'), filename)

    svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <rect width="100" height="100" fill="#6b0000"/>
        <circle cx="50" cy="38" r="18" fill="#ffffff"/>
        <path d="M20 88 C20 65, 80 65, 80 88" fill="#ffffff"/>
    </svg>'''
    return svg, 200, {'Content-Type': 'image/svg+xml'}


@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    now_str = str(int(time.time()))
    nombre = (data.get('nombre') or '').strip()
    correo = (data.get('correo') or '').strip().lower()
    password = data.get('password') or ''
    apodo = (data.get('user_unico') or '').strip().lstrip('@')
    cumpleanos = (data.get('cumpleanos') or '').strip()

    if not nombre or not correo or not password:
        return jsonify({"status": "error", "message": "Completa todos los campos obligatorios"})
    if len(apodo) < 3:
        return jsonify({"status": "error", "message": "El apodo debe tener al menos 3 caracteres"})

    def _insert(conn):
        cur = conn.cursor()
        try:
            cur.execute("ALTER TABLE usuarios ADD COLUMN cumpleanos TEXT")
        except Exception:
            pass

        hash_pass = generate_password_hash(password, method='pbkdf2:sha256')
        cur.execute('''
            INSERT INTO usuarios (nombre, correo, password, fecha_nac, user_unico, cumpleanos, rango, last_seen, session_start, active_minutes)
            VALUES (?, ?, ?, ?, ?, ?, 'User', ?, ?, 0)
        ''', (
            nombre,
            correo,
            hash_pass,
            data.get('fecha_nac', 'OFICIAL 4.2'),
            apodo,
            cumpleanos,
            now_str,
            now_str
        ))

    try:
        run_db(_insert)
        return jsonify({"status": "success"})
    except Exception as e:
        err = str(e)
        if "UNIQUE" in err.upper() or "CONSTRAINT" in err.upper():
            return jsonify({"status": "error", "message": "El correo o apodo ya existe"})
        return jsonify({"status": "error", "message": err})


@app.route('/api/login', methods=['POST'])
def login():
    data = request.json

    def _auth(conn):
        cur = conn.cursor()
        cur.execute("SELECT * FROM usuarios WHERE LOWER(correo) = LOWER(?)", (data['email'],))
        user = fetch_one_dict(cur)
        if user and check_password_hash(user['password'], data['password']):
            touch_presence(cur, user['correo'], is_init=True)
            user.pop('password', None)
            return user
        return None

    try:
        user = run_db(_auth)
        if user:
            return jsonify({"status": "success", **user})
        return jsonify({"status": "error", "message": "Denegado"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/update_profile', methods=['POST'])
def update_profile():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    nombre = (data.get('nombre') or '').strip()
    apodo = (data.get('user_unico') or '').strip().lstrip('@')
    cumpleanos = (data.get('cumpleanos') or '').strip()

    if not correo or not nombre:
        return jsonify({"status": "error", "message": "El nombre no puede estar vacío"})
    if len(apodo) < 3:
        return jsonify({"status": "error", "message": "El apodo debe tener al menos 3 caracteres"})

    def _update(conn):
        cur = conn.cursor()
        try:
            cur.execute("ALTER TABLE usuarios ADD COLUMN cumpleanos TEXT")
        except Exception:
            pass

        cur.execute(
            "SELECT id FROM usuarios WHERE LOWER(user_unico) = LOWER(?) AND LOWER(correo) != LOWER(?)",
            (apodo, correo)
        )
        if cur.fetchone():
            return None, "Ese apodo ya está ocupado por otro usuario"

        cur.execute(
            """UPDATE usuarios
               SET nombre = ?, user_unico = ?, cumpleanos = ?
               WHERE LOWER(correo) = LOWER(?)""",
            (nombre, apodo, cumpleanos, correo)
        )
        cur.execute(
            "SELECT id, nombre, correo, foto, rango, fecha_nac, user_unico, cumpleanos FROM usuarios WHERE LOWER(correo) = LOWER(?)",
            (correo,)
        )
        return fetch_one_dict(cur), None

    try:
        updated_user, err_msg = run_db(_update)
        if err_msg:
            return jsonify({"status": "error", "message": err_msg})
        if not updated_user:
            return jsonify({"status": "error", "message": "Usuario no encontrado"})
        return jsonify({"status": "success", "user": updated_user})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/verify_password', methods=['POST'])
def verify_password():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    password = data.get('password') or ''

    if not correo or not password:
        return jsonify({"status": "error", "message": "La contraseña es incorrecta"})

    def _verify(conn):
        cur = conn.cursor()
        cur.execute("SELECT password FROM usuarios WHERE LOWER(correo) = LOWER(?)", (correo,))
        user = fetch_one_dict(cur)
        if user and check_password_hash(user['password'], password):
            touch_presence(cur, correo, is_init=False)
            return True
        return False

    try:
        if run_db(_verify):
            return jsonify({"status": "success"})
        return jsonify({"status": "error", "message": "La contraseña es incorrecta"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/change_password', methods=['POST'])
def change_password():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    old_password = data.get('old_password') or ''
    new_password = data.get('new_password') or ''

    if not correo or not old_password:
        return jsonify({"status": "error", "message": "La contraseña es incorrecta"})
    if len(new_password.strip()) < 4:
        return jsonify({"status": "error", "message": "La nueva contraseña debe tener al menos 4 caracteres"})

    def _change(conn):
        cur = conn.cursor()
        cur.execute("SELECT password FROM usuarios WHERE LOWER(correo) = LOWER(?)", (correo,))
        user = fetch_one_dict(cur)
        if not user:
            return "Usuario no encontrado"
        if not check_password_hash(user['password'], old_password):
            return "La contraseña es incorrecta"

        new_hash = generate_password_hash(new_password, method='pbkdf2:sha256')
        cur.execute(
            "UPDATE usuarios SET password = ? WHERE LOWER(correo) = LOWER(?)",
            (new_hash, correo)
        )
        touch_presence(cur, correo, is_init=False)
        return None

    try:
        err_msg = run_db(_change)
        if err_msg:
            return jsonify({"status": "error", "message": err_msg})
        return jsonify({"status": "success", "message": "Contraseña actualizada y guardada"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/ping', methods=['POST'])
def ping_activity():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    is_init = bool(data.get('init'))
    if not correo:
        return jsonify({"status": "ignored"})

    try:
        run_db(lambda conn: touch_presence(conn.cursor(), correo, is_init=is_init))
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/upload_photo', methods=['POST'])
def upload_photo():
    foto = request.files.get('foto')
    correo = request.form.get('correo')

    if not foto or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    try:
        raw_bytes = foto.read()
        mime = foto.mimetype or 'image/jpeg'

        if USE_TURSO and len(raw_bytes) <= 450 * 1024:
            valor_foto = f"data:{mime};base64,{base64.b64encode(raw_bytes).decode('utf-8')}"
        else:
            nombre_archivo = f"user_{correo.replace('@', '_')}.png"
            ruta = os.path.join(app.config['UPLOAD_FOLDER'], nombre_archivo)
            with open(ruta, 'wb') as f:
                f.write(raw_bytes)
            valor_foto = nombre_archivo

        def _save_photo(conn):
            cur = conn.cursor()
            cur.execute("UPDATE usuarios SET foto=? WHERE LOWER(correo)=LOWER(?)", (valor_foto, correo))

        run_db(_save_photo)
        return jsonify({"status": "success", "foto": valor_foto})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


# --- SECCIÓN GOOGLE DRIVE (SOLO ADMIN SUBE LINKS, ADAPTADOS POR NOMBRE DE CARPETA) ---
@app.route('/api/drive_links/list', methods=['POST'])
def list_drive_links():
    def _get(conn):
        cur = conn.cursor()
        ensure_drive_links_table(cur)
        cur.execute(
            """SELECT id, nombre_carpeta, color_carpeta, titulo, url, descripcion, created_at
               FROM drive_links ORDER BY LOWER(nombre_carpeta) ASC, id DESC"""
        )
        return fetch_all_dicts(cur)

    try:
        links = run_db(_get)
        return jsonify({"status": "success", "links": links})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/drive_links/create', methods=['POST'])
def create_drive_link():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    nombre_carpeta = (data.get('nombre_carpeta') or '').strip()
    color_carpeta = (data.get('color_carpeta') or '#00e676').strip()
    titulo = (data.get('titulo') or '').strip()
    url = (data.get('url') or '').strip()
    descripcion = (data.get('descripcion') or '').strip()

    if not correo or not nombre_carpeta or not titulo or not url:
        return jsonify({"status": "error", "message": "Completa carpeta, título y enlace de Google Drive"})

    fecha_str = time.strftime("%d/%m/%Y %H:%M")

    def _ins(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede subir enlaces de Google Drive"
        ensure_drive_links_table(cur)
        cur.execute(
            """INSERT INTO drive_links
               (correo, nombre_carpeta, color_carpeta, titulo, url, descripcion, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (correo, nombre_carpeta, color_carpeta, titulo, url, descripcion, fecha_str)
        )
        return None

    try:
        err = run_db(_ins)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/drive_links/update', methods=['POST'])
def update_drive_link():
    data = request.get_json(silent=True) or {}
    link_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()
    nombre_carpeta = (data.get('nombre_carpeta') or '').strip()
    color_carpeta = (data.get('color_carpeta') or '#00e676').strip()
    titulo = (data.get('titulo') or '').strip()
    url = (data.get('url') or '').strip()
    descripcion = (data.get('descripcion') or '').strip()

    if not link_id or not correo or not nombre_carpeta or not titulo or not url:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _upd(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede editar enlaces de Google Drive"
        ensure_drive_links_table(cur)
        cur.execute(
            """UPDATE drive_links
               SET nombre_carpeta = ?, color_carpeta = ?, titulo = ?, url = ?, descripcion = ?
               WHERE id = ?""",
            (nombre_carpeta, color_carpeta, titulo, url, descripcion, link_id)
        )
        return None

    try:
        err = run_db(_upd)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/drive_links/delete', methods=['POST'])
def delete_drive_link():
    data = request.get_json(silent=True) or {}
    link_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not link_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _del(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede eliminar enlaces de Google Drive"
        ensure_drive_links_table(cur)
        cur.execute("DELETE FROM drive_links WHERE id = ?", (link_id,))
        return None

    try:
        err = run_db(_del)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


# --- SECCIÓN SOBRE MÍ (PÚBLICA EN LECTURA, EDITABLE POR ADMIN) ---
@app.route('/api/about/get', methods=['POST'])
def get_about():
    def _get(conn):
        cur = conn.cursor()
        ensure_about_table(cur)
        cur.execute("SELECT valor FROM site_settings WHERE clave = 'about_me'")
        row = cur.fetchone()
        return row[0] if row and row[0] is not None else ''

    try:
        content = run_db(_get)
        return jsonify({"status": "success", "content": content})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/about/save', methods=['POST'])
def save_about():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    content = data.get('content') or ''

    if not correo:
        return jsonify({"status": "error", "message": "Correo requerido"})

    def _save(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede editar Sobre Mí"
        ensure_about_table(cur)
        cur.execute("SELECT clave FROM site_settings WHERE clave = 'about_me'")
        if cur.fetchone():
            cur.execute("UPDATE site_settings SET valor = ? WHERE clave = 'about_me'", (content,))
        else:
            cur.execute("INSERT INTO site_settings (clave, valor) VALUES ('about_me', ?)", (content,))
        return None

    try:
        err = run_db(_save)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


# --- FEED AUTOMÁTICO DE YOUTUBE (@korean-studio01) ---
@app.route('/api/youtube_feed', methods=['POST'])
def youtube_feed():
    now = time.time()
    if YOUTUBE_CACHE["videos"] and (now - YOUTUBE_CACHE["ts"]) < 300:
        return jsonify({"status": "success", "videos": YOUTUBE_CACHE["videos"]})

    handle_url = "https://www.youtube.com/@korean-studio01"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8"
    }

    try:
        req = urllib.request.Request(handle_url, headers=headers)
        with urllib.request.urlopen(req, timeout=12) as resp:
            html_page = resp.read().decode("utf-8", errors="ignore")

        m = re.search(r'"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"', html_page)
        if not m:
            m = re.search(r'channel_id=(UC[a-zA-Z0-9_-]{22})', html_page)
        if not m:
            return jsonify({"status": "error", "message": "No se encontró el ID del canal"})

        channel_id = m.group(1)
        rss_url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
        req_rss = urllib.request.Request(rss_url, headers=headers)
        with urllib.request.urlopen(req_rss, timeout=12) as rresp:
            xml_text = rresp.read().decode("utf-8", errors="ignore")

        root = ET.fromstring(xml_text)
        ns = {
            "atom": "http://www.w3.org/2005/Atom",
            "yt": "http://www.youtube.com/xml/schemas/2015",
            "media": "http://search.yahoo.com/mrss/"
        }

        videos = []
        for entry in root.findall("atom:entry", ns)[:12]:
            vid_el = entry.find("yt:videoId", ns)
            title_el = entry.find("atom:title", ns)
            pub_el = entry.find("atom:published", ns)
            vid_id = vid_el.text.strip() if vid_el is not None and vid_el.text else ""
            if not vid_id:
                continue

            pub_str = ""
            if pub_el is not None and pub_el.text:
                pub_raw = pub_el.text.strip()[:10]
                parts = pub_raw.split("-")
                if len(parts) == 3:
                    pub_str = f"Publicado: {parts[2]}/{parts[1]}/{parts[0]}"

            videos.append({
                "id": vid_id,
                "title": title_el.text.strip() if title_el is not None and title_el.text else "Video",
                "url": f"https://www.youtube.com/watch?v={vid_id}",
                "thumbnail": f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg",
                "published": pub_str
            })

        YOUTUBE_CACHE["ts"] = now
        YOUTUBE_CACHE["videos"] = videos
        return jsonify({"status": "success", "videos": videos})
    except Exception as e:
        if YOUTUBE_CACHE["videos"]:
            return jsonify({"status": "success", "videos": YOUTUBE_CACHE["videos"]})
        return jsonify({"status": "error", "message": str(e)})


# --- COMENTARIOS Y SUGERENCIAS ---
@app.route('/api/feedback/list', methods=['POST'])
def list_feedback():
    def _get(conn):
        cur = conn.cursor()
        ensure_feedback_table(cur)
        cur.execute(
            """SELECT id, correo, nombre, user_unico, foto, categoria, mensaje,
                      admin_respuesta, created_at, replied_at
               FROM feedback_comments ORDER BY id DESC"""
        )
        return fetch_all_dicts(cur)

    try:
        items = run_db(_get)
        return jsonify({"status": "success", "items": items})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/feedback/create', methods=['POST'])
def create_feedback():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    categoria = (data.get('categoria') or 'Sugerencia').strip()
    mensaje = (data.get('mensaje') or '').strip()

    if not correo or not mensaje:
        return jsonify({"status": "error", "message": "Escribe un comentario o sugerencia"})

    fecha_str = time.strftime("%d/%m/%Y %H:%M")

    def _ins(conn):
        cur = conn.cursor()
        ensure_feedback_table(cur)
        cur.execute(
            "SELECT nombre, user_unico, foto FROM usuarios WHERE LOWER(correo) = LOWER(?)",
            (correo,)
        )
        u = cur.fetchone()
        nombre = u[0] if u and u[0] else correo.split('@')[0]
        apodo = u[1] if u and u[1] else ''
        foto = u[2] if u and u[2] else 'default.png'

        cur.execute(
            """INSERT INTO feedback_comments
               (correo, nombre, user_unico, foto, categoria, mensaje, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (correo, nombre, apodo, foto, categoria, mensaje, fecha_str)
        )

    try:
        run_db(_ins)
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/feedback/reply', methods=['POST'])
def reply_feedback():
    data = request.get_json(silent=True) or {}
    item_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()
    respuesta = (data.get('admin_respuesta') or '').strip()

    if not item_id or not correo or not respuesta:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    fecha_str = time.strftime("%d/%m/%Y %H:%M")

    def _upd(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede responder comentarios"
        ensure_feedback_table(cur)
        cur.execute(
            "UPDATE feedback_comments SET admin_respuesta = ?, replied_at = ? WHERE id = ?",
            (respuesta, fecha_str, item_id)
        )
        return None

    try:
        err = run_db(_upd)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/feedback/delete', methods=['POST'])
def delete_feedback():
    data = request.get_json(silent=True) or {}
    item_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not item_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _del(conn):
        cur = conn.cursor()
        ensure_feedback_table(cur)
        if is_admin_user(cur, correo):
            cur.execute("DELETE FROM feedback_comments WHERE id = ?", (item_id,))
        else:
            cur.execute(
                "DELETE FROM feedback_comments WHERE id = ? AND LOWER(correo) = LOWER(?)",
                (item_id, correo)
            )

    try:
        run_db(_del)
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_images/list', methods=['POST'])
def list_user_images():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not correo:
        return jsonify({"status": "error", "message": "Correo requerido"})

    def _get_imgs(conn):
        cur = conn.cursor()
        ensure_user_images_table(cur)
        cur.execute(
            "SELECT id, titulo, imagen, created_at FROM user_images WHERE LOWER(correo) = LOWER(?) ORDER BY id DESC",
            (correo,)
        )
        return fetch_all_dicts(cur)

    try:
        images = run_db(_get_imgs)
        return jsonify({"status": "success", "images": images})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_images/upload', methods=['POST'])
def upload_user_image():
    foto = request.files.get('foto')
    correo = (request.form.get('correo') or '').strip().lower()
    titulo = (request.form.get('titulo') or '').strip()

    if not foto or not correo:
        return jsonify({"status": "error", "message": "Selecciona una imagen primero"})

    try:
        raw_bytes = foto.read()
        if len(raw_bytes) > 850 * 1024:
            return jsonify({"status": "error", "message": "La imagen es demasiado pesada"})

        mime = foto.mimetype or 'image/jpeg'
        if USE_TURSO:
            valor_img = f"data:{mime};base64,{base64.b64encode(raw_bytes).decode('utf-8')}"
        else:
            nombre_archivo = f"gal_{int(time.time() * 1000)}_{correo.replace('@', '_')}.jpg"
            ruta = os.path.join(app.config['UPLOAD_FOLDER'], nombre_archivo)
            with open(ruta, 'wb') as f:
                f.write(raw_bytes)
            valor_img = nombre_archivo

        fecha_str = time.strftime("%d/%m/%Y %H:%M")

        def _insert_img(conn):
            cur = conn.cursor()
            ensure_user_images_table(cur)
            cur.execute(
                "INSERT INTO user_images (correo, titulo, imagen, created_at) VALUES (?, ?, ?, ?)",
                (correo, titulo, valor_img, fecha_str)
            )

        run_db(_insert_img)
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_images/delete', methods=['POST'])
def delete_user_image():
    data = request.get_json(silent=True) or {}
    img_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not img_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _del_img(conn):
        cur = conn.cursor()
        ensure_user_images_table(cur)
        cur.execute("DELETE FROM user_images WHERE id = ? AND LOWER(correo) = LOWER(?)", (img_id, correo))

    try:
        run_db(_del_img)
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


# --- CARPETAS DE AUDIO (COMPARTIDAS PARA TODOS; GESTIONADAS SOLO POR ADMIN) ---
@app.route('/api/audio_folders/list', methods=['POST'])
def list_audio_folders():
    def _get(conn):
        cur = conn.cursor()
        ensure_audio_tables(cur)
        cur.execute("SELECT id, nombre, color, created_at FROM audio_folders ORDER BY id ASC")
        return fetch_all_dicts(cur)

    try:
        folders = run_db(_get)
        return jsonify({"status": "success", "folders": folders})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/audio_folders/create', methods=['POST'])
def create_audio_folder():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    nombre = (data.get('nombre') or '').strip()
    color = (data.get('color') or '#b388ff').strip()

    if not correo or not nombre:
        return jsonify({"status": "error", "message": "Escribe un nombre para la carpeta"})

    fecha_str = time.strftime("%d/%m/%Y")

    def _ins(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede crear carpetas"
        ensure_audio_tables(cur)
        cur.execute(
            "INSERT INTO audio_folders (correo, nombre, color, created_at) VALUES (?, ?, ?, ?)",
            (correo, nombre, color, fecha_str)
        )
        return None

    try:
        err = run_db(_ins)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/audio_folders/update', methods=['POST'])
def update_audio_folder():
    data = request.get_json(silent=True) or {}
    folder_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()
    nombre = (data.get('nombre') or '').strip()
    color = (data.get('color') or '#b388ff').strip()

    if not folder_id or not correo or not nombre:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _upd(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede editar carpetas"
        ensure_audio_tables(cur)
        cur.execute(
            "UPDATE audio_folders SET nombre = ?, color = ? WHERE id = ?",
            (nombre, color, folder_id)
        )
        return None

    try:
        err = run_db(_upd)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/audio_folders/delete', methods=['POST'])
def delete_audio_folder():
    data = request.get_json(silent=True) or {}
    folder_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not folder_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _del(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede eliminar carpetas"
        ensure_audio_tables(cur)
        cur.execute("UPDATE user_audios SET folder_id = NULL WHERE folder_id = ?", (folder_id,))
        cur.execute("DELETE FROM audio_folders WHERE id = ?", (folder_id,))
        return None

    try:
        err = run_db(_del)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


# --- GESTOR DE AUDIO COMPARTIDO (CON N° DISCO, N° CANCIÓN, ARTISTA DEL ÁLBUM / ALBUMARTIST Y PRODUCTOR) ---
@app.route('/api/user_audios/list', methods=['POST'])
def list_user_audios():
    def _get(conn):
        cur = conn.cursor()
        ensure_audio_tables(cur)
        cur.execute(
            """SELECT id, folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
                      album, genero, anio, comentarios, portada, audio_src, filename,
                      mime_type, created_at
               FROM user_audios ORDER BY id ASC"""
        )
        return fetch_all_dicts(cur)

    try:
        audios = run_db(_get)
        return jsonify({"status": "success", "audios": audios})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_audios/prepare_upload', methods=['POST'])
def prepare_audio_upload():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    file_size = int(data.get('file_size') or 0)
    filename = (data.get('filename') or 'audio.mp3').strip()
    mime_type = (data.get('mime_type') or 'audio/mpeg').strip()

    if not correo:
        return jsonify({"status": "error", "message": "Correo requerido"})

    try:
        allowed = run_db(lambda conn: is_admin_user(conn.cursor(), correo))
        if not allowed:
            return jsonify({"status": "error", "message": "Solo el administrador puede subir audios."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})

    if file_size <= 0:
        return jsonify({"status": "error", "message": "El archivo de audio está vacío"})
    if file_size > MAX_AUDIO_BYTES:
        mb = round(file_size / (1024 * 1024), 1)
        return jsonify({"status": "error", "message": f"El audio pesa {mb} MB y supera el límite máximo de 100 MB."})

    cld_cloud = (os.environ.get('CLOUDINARY_CLOUD_NAME') or '').strip()
    cld_key = (os.environ.get('CLOUDINARY_API_KEY') or '').strip()
    cld_secret = (os.environ.get('CLOUDINARY_API_SECRET') or '').strip()

    if cld_cloud and cld_key and cld_secret:
        timestamp = str(int(time.time()))
        folder = 'joshi_archive_audios'
        to_sign = f"folder={folder}&timestamp={timestamp}{cld_secret}"
        signature = hashlib.sha1(to_sign.encode('utf-8')).hexdigest()
        return jsonify({
            "status": "success",
            "mode": "cloudinary",
            "upload_url": f"https://api.cloudinary.com/v1_1/{cld_cloud}/auto/upload",
            "fields": {
                "api_key": cld_key,
                "timestamp": timestamp,
                "folder": folder,
                "signature": signature
            }
        })

    s3_endpoint = (os.environ.get('S3_ENDPOINT') or '').strip()
    s3_bucket = (os.environ.get('S3_BUCKET') or '').strip()
    s3_access = (os.environ.get('S3_ACCESS_KEY') or '').strip()
    s3_secret = (os.environ.get('S3_SECRET_KEY') or '').strip()
    s3_public = (os.environ.get('S3_PUBLIC_URL') or '').strip()
    s3_region = (os.environ.get('S3_REGION') or 'auto').strip()

    if s3_endpoint and s3_bucket and s3_access and s3_secret and s3_public:
        ext = os.path.splitext(filename)[1].lower() or '.mp3'
        obj_key = f"audios/{int(time.time() * 1000)}_{correo.replace('@', '_')}{ext}"
        put_url = generate_s3_presigned_put(
            s3_endpoint, s3_region, s3_bucket, s3_access, s3_secret, obj_key, mime_type
        )
        return jsonify({
            "status": "success",
            "mode": "s3_put",
            "upload_url": put_url,
            "public_url": f"{s3_public.rstrip('/')}/{obj_key}",
            "content_type": mime_type
        })

    if not IS_VERCEL:
        return jsonify({"status": "success", "mode": "direct_server"})

    return jsonify({
        "status": "error",
        "message": (
            "Vercel bloquea archivos mayores a 4.5 MB en su servidor. "
            "Para subir audios completos de hasta 100 MB, agrega en Vercel "
            "(Settings -> Environment Variables): CLOUDINARY_CLOUD_NAME, "
            "CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET."
        )
    })


@app.route('/api/user_audios/save_cloud', methods=['POST'])
def save_cloud_audio():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    audio_url = (data.get('audio_url') or '').strip()

    if not correo or not audio_url:
        return jsonify({"status": "error", "message": "Falta el enlace del audio subido"})

    raw_folder = str(data.get('folder_id') or '').strip()
    folder_id = int(raw_folder) if raw_folder.isdigit() else None
    num_disco = str(data.get('num_disco') or '').strip()
    num_cancion = str(data.get('num_cancion') or '').strip()
    orig_name = (data.get('filename') or 'audio.mp3').strip()
    titulo = (data.get('titulo') or '').strip() or os.path.splitext(orig_name)[0]
    artista = (data.get('artista') or '').strip()
    album_artist = (data.get('album_artist') or '').strip()
    productor = (data.get('productor') or '').strip()
    album = (data.get('album') or '').strip()
    genero = (data.get('genero') or '').strip()
    anio = (data.get('anio') or '').strip()
    comentarios = (data.get('comentarios') or '').strip()
    portada = (data.get('portada') or '').strip()
    mime = (data.get('mime_type') or 'audio/mpeg').strip()
    fecha_str = time.strftime("%d/%m/%Y %H:%M")

    def _ins(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede guardar audios"
        ensure_audio_tables(cur)
        cur.execute(
            """INSERT INTO user_audios
               (correo, folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
                album, genero, anio, comentarios, portada, audio_src, filename, mime_type, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (correo, folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
             album, genero, anio, comentarios, portada, audio_url, orig_name, mime, fecha_str)
        )
        return None

    try:
        err = run_db(_ins)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_audios/upload_direct', methods=['POST'])
def upload_user_audio_direct():
    audio_file = request.files.get('audio')
    correo = (request.form.get('correo') or '').strip().lower()

    if not audio_file or not correo:
        return jsonify({"status": "error", "message": "Selecciona un archivo de audio"})

    try:
        allowed = run_db(lambda conn: is_admin_user(conn.cursor(), correo))
        if not allowed:
            return jsonify({"status": "error", "message": "Solo el administrador puede subir audios."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})

    raw_bytes = audio_file.read()
    if len(raw_bytes) > MAX_AUDIO_BYTES:
        return jsonify({"status": "error", "message": "El audio supera el límite máximo de 100 MB."})

    raw_folder = (request.form.get('folder_id') or '').strip()
    folder_id = int(raw_folder) if raw_folder.isdigit() else None
    num_disco = (request.form.get('num_disco') or '').strip()
    num_cancion = (request.form.get('num_cancion') or '').strip()
    orig_name = audio_file.filename or 'audio.mp3'
    titulo = (request.form.get('titulo') or '').strip() or os.path.splitext(orig_name)[0]
    artista = (request.form.get('artista') or '').strip()
    album_artist = (request.form.get('album_artist') or '').strip()
    productor = (request.form.get('productor') or '').strip()
    album = (request.form.get('album') or '').strip()
    genero = (request.form.get('genero') or '').strip()
    anio = (request.form.get('anio') or '').strip()
    comentarios = (request.form.get('comentarios') or '').strip()
    portada = (request.form.get('portada') or '').strip()
    mime = audio_file.mimetype or 'audio/mpeg'
    ext = os.path.splitext(orig_name)[1].lower() or '.mp3'

    try:
        safe_name = f"aud_{int(time.time() * 1000)}_{correo.replace('@', '_')}{ext}"
        ruta = os.path.join(app.config['UPLOAD_FOLDER'], safe_name)
        with open(ruta, 'wb') as f:
            f.write(raw_bytes)

        fecha_str = time.strftime("%d/%m/%Y %H:%M")

        def _ins(conn):
            cur = conn.cursor()
            ensure_audio_tables(cur)
            cur.execute(
                """INSERT INTO user_audios
                   (correo, folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
                    album, genero, anio, comentarios, portada, audio_src, filename, mime_type, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (correo, folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
                 album, genero, anio, comentarios, portada, safe_name, orig_name, mime, fecha_str)
            )

        run_db(_ins)
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_audios/update', methods=['POST'])
def update_user_audio():
    data = request.get_json(silent=True) or {}
    audio_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not audio_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    raw_folder = str(data.get('folder_id') or '').strip()
    folder_id = int(raw_folder) if raw_folder.isdigit() else None
    num_disco = str(data.get('num_disco') or '').strip()
    num_cancion = str(data.get('num_cancion') or '').strip()
    titulo = (data.get('titulo') or '').strip() or 'Sin título'
    artista = (data.get('artista') or '').strip()
    album_artist = (data.get('album_artist') or '').strip()
    productor = (data.get('productor') or '').strip()
    album = (data.get('album') or '').strip()
    genero = (data.get('genero') or '').strip()
    anio = (data.get('anio') or '').strip()
    comentarios = (data.get('comentarios') or '').strip()
    portada = (data.get('portada') or '').strip()

    def _upd(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede editar etiquetas"
        ensure_audio_tables(cur)
        cur.execute(
            """UPDATE user_audios
               SET folder_id = ?, num_disco = ?, num_cancion = ?, titulo = ?, artista = ?,
                   album_artist = ?, productor = ?, album = ?, genero = ?, anio = ?, comentarios = ?, portada = ?
               WHERE id = ?""",
            (folder_id, num_disco, num_cancion, titulo, artista, album_artist, productor,
             album, genero, anio, comentarios, portada, audio_id)
        )
        return None

    try:
        err = run_db(_upd)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/user_audios/delete', methods=['POST'])
def delete_user_audio():
    data = request.get_json(silent=True) or {}
    audio_id = data.get('id')
    correo = (data.get('correo') or '').strip().lower()

    if not audio_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    def _del(conn):
        cur = conn.cursor()
        if not is_admin_user(cur, correo):
            return "Solo el administrador puede eliminar audios"
        ensure_audio_tables(cur)
        cur.execute("SELECT audio_src FROM user_audios WHERE id = ?", (audio_id,))
        row = cur.fetchone()
        if row and row[0] and not str(row[0]).startswith(('http://', 'https://', 'data:')):
            ruta = os.path.join(app.config['UPLOAD_FOLDER'], row[0])
            if os.path.exists(ruta):
                try:
                    os.remove(ruta)
                except Exception:
                    pass
        cur.execute("DELETE FROM user_audios WHERE id = ?", (audio_id,))
        return None

    try:
        err = run_db(_del)
        if err:
            return jsonify({"status": "error", "message": err})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/users', methods=['GET', 'POST'])
def admin_users():
    data = request.get_json(silent=True) or {}
    viewer_correo = (data.get('correo') or '').strip().lower()

    def _list(conn):
        cur = conn.cursor()
        if viewer_correo:
            touch_presence(cur, viewer_correo, is_init=False)
        cur.execute(
            """SELECT id, nombre, correo, foto, rango, fecha_nac, user_unico, cumpleanos,
                      last_seen, session_start, active_minutes
               FROM usuarios ORDER BY id ASC"""
        )
        return fetch_all_dicts(cur)

    try:
        users = run_db(_list)
        return jsonify({
            "status": "success",
            "users": users,
            "server_now": int(time.time()),
            "db_mode": "TURSO CLOUD" if USE_TURSO else "SQLITE LOCAL"
        })
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/toggle_rank', methods=['POST'])
def admin_toggle_rank():
    data = request.json
    user_id = data.get('id')
    nuevo_rango = data.get('rango')

    if nuevo_rango not in ('Admin', 'User'):
        return jsonify({"status": "error", "message": "Rango inválido"})

    def _toggle(conn):
        cur = conn.cursor()
        cur.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,))
        row = cur.fetchone()
        if not row:
            return "Usuario no encontrado"
        if row[0] == "avion18040@gmail.com":
            return "No se puede modificar el administrador principal"
        cur.execute("UPDATE usuarios SET rango = ? WHERE id = ?", (nuevo_rango, user_id))
        return None

    try:
        err_msg = run_db(_toggle)
        if err_msg:
            return jsonify({"status": "error", "message": err_msg})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/delete_user', methods=['POST'])
def admin_delete_user():
    user_id = request.json.get('id')

    def _delete(conn):
        cur = conn.cursor()
        cur.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,))
        row = cur.fetchone()
        if not row:
            return "Usuario no encontrado"
        if row[0] == "avion18040@gmail.com":
            return "No se puede eliminar al administrador principal"
        cur.execute("DELETE FROM usuarios WHERE id = ?", (user_id,))
        return None

    try:
        err_msg = run_db(_delete)
        if err_msg:
            return jsonify({"status": "error", "message": err_msg})
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/load_file', methods=['POST'])
def load_file():
    filename = request.json.get('file')
    try:
        return jsonify({"status": "success", "content": read_project_file(filename)})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/save_file', methods=['POST'])
def save_file():
    data = request.json
    file_key = data['file']
    content = data['content']
    repo_path, orig_path = get_file_map()[file_key]

    try:
        if IS_VERCEL:
            with open(os.path.join(LIVE_CODE_DIR, f"{file_key}.txt"), 'w', encoding='utf-8') as f:
                f.write(content)

            gh_token = os.environ.get('GITHUB_TOKEN')
            if gh_token:
                push_to_github(repo_path, content, gh_token)
                return jsonify({"status": "success", "message": "Kernel Actualizado y sincronizado con GitHub"})

            return jsonify({"status": "success", "message": "Kernel Actualizado en vivo (recarga para ver cambios)"})
        else:
            with open(orig_path, 'w', encoding='utf-8') as f:
                f.write(content)
            return jsonify({"status": "success", "message": "Kernel Actualizado"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)), debug=True)
