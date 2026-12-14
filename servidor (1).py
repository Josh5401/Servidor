from flask import Flask, request, jsonify, send_from_directory, render_template, Response
import os
import re
import time
import json
import shutil
import base64
import hashlib
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
import sqlite3
from datetime import datetime
from werkzeug.utils import secure_filename

app = Flask(__name__, static_folder='static', template_folder='templates')
app.config['MAX_CONTENT_LENGTH'] = 105 * 1024 * 1024  # 105 MB máx.

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))
UPLOAD_FOLDER = '/tmp/uploads' if IS_VERCEL else os.path.join(BASE_DIR, 'uploads')
LIVE_CODE_DIR = '/tmp/live_code' if IS_VERCEL else BASE_DIR
DB_PATH = '/tmp/logic_system.db' if IS_VERCEL else os.path.join(BASE_DIR, 'logic_system.db')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
if IS_VERCEL:
    os.makedirs(LIVE_CODE_DIR, exist_ok=True)
    # Si existe una base de datos precargada en el repositorio, copiarla al arranque
    if not os.path.exists(DB_PATH):
        for candidate in ('logic_system.db', 'usuarios_sistema.db'):
            repo_db = os.path.join(BASE_DIR, candidate)
            if os.path.exists(repo_db):
                try:
                    shutil.copy2(repo_db, DB_PATH)
                    break
                except Exception:
                    pass

ADMIN_MASTER_EMAIL = "avion18040@gmail.com"
ADMIN_MASTER_PASS = os.environ.get("ADMIN_PASSWORD", "admin123").strip() or "admin123"
YOUTUBE_CHANNEL_HANDLE = "@korean-studio01"
YOUTUBE_CHANNEL_URL = "https://youtube.com/@korean-studio01?si=PN0PnOPpdT0P6LsA"
YOUTUBE_CACHE = {"channel_id": "", "videos": [], "fetched_at": 0}

# --- TURSO CLOUD (OPCIONAL SI ESTÁN CONFIGURADAS LAS VARIABLES DE ENTORNO) ---
TURSO_URL = os.environ.get("TURSO_DATABASE_URL", "").strip()
TURSO_TOKEN = os.environ.get("TURSO_AUTH_TOKEN", "").strip()


def turso_http_url():
    if not TURSO_URL:
        return ""
    if TURSO_URL.startswith("libsql://"):
        return "https://" + TURSO_URL[len("libsql://"):] + "/v2/pipeline"
    if TURSO_URL.startswith("https://") or TURSO_URL.startswith("http://"):
        return TURSO_URL.rstrip("/") + "/v2/pipeline"
    return ""


def _turso_arg(val):
    if val is None:
        return {"type": "null"}
    if isinstance(val, int):
        return {"type": "integer", "value": str(val)}
    if isinstance(val, float):
        return {"type": "float", "value": val}
    return {"type": "text", "value": str(val)}


def db_execute(sql, params=None):
    params = params or []
    http_url = turso_http_url()
    if http_url and TURSO_TOKEN:
        payload = {
            "requests": [
                {
                    "type": "execute",
                    "stmt": {
                        "sql": sql,
                        "args": [_turso_arg(p) for p in params]
                    }
                },
                {"type": "close"}
            ]
        }
        req = urllib.request.Request(
            http_url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {TURSO_TOKEN}",
                "Content-Type": "application/json"
            },
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        res0 = data.get("results", [{}])[0]
        if res0.get("type") == "error":
            raise RuntimeError(res0.get("error", {}).get("message", "Error Turso"))
        result_obj = res0.get("response", {}).get("result", {})
        cols = [c.get("name") for c in result_obj.get("cols", [])]
        rows = []
        for r in result_obj.get("rows", []):
            row_dict = {}
            for idx, col_name in enumerate(cols):
                cell = r[idx]
                row_dict[col_name] = None if cell.get("type") == "null" else cell.get("value")
            rows.append(row_dict)
        last_id = result_obj.get("last_insert_rowid")
        return rows, last_id

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute(sql, params)
    rows = [dict(r) for r in cur.fetchall()] if cur.description else []
    last_id = cur.lastrowid
    conn.commit()
    conn.close()
    return rows, last_id


def db_mode_label():
    return "TURSO CLOUD" if (turso_http_url() and TURSO_TOKEN) else "SQLITE LOCAL"


def ensure_column(table, col_name, col_def):
    try:
        db_execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")
    except Exception:
        pass


def init_db():
    db_execute("""
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            correo TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            user_unico TEXT NOT NULL,
            rango TEXT DEFAULT 'User',
            foto TEXT DEFAULT 'default.png',
            cumpleanos TEXT DEFAULT '',
            fecha_nac TEXT DEFAULT 'BETA 4.1',
            last_seen INTEGER DEFAULT 0,
            session_start INTEGER DEFAULT 0,
            active_minutes INTEGER DEFAULT 0
        )
    """)
    ensure_column("usuarios", "cumpleanos", "TEXT DEFAULT ''")
    ensure_column("usuarios", "fecha_nac", "TEXT DEFAULT 'BETA 4.1'")
    ensure_column("usuarios", "last_seen", "INTEGER DEFAULT 0")
    ensure_column("usuarios", "session_start", "INTEGER DEFAULT 0")
    ensure_column("usuarios", "active_minutes", "INTEGER DEFAULT 0")

    db_execute("""
        CREATE TABLE IF NOT EXISTS user_images (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            titulo TEXT DEFAULT '',
            imagen TEXT NOT NULL,
            created_at TEXT DEFAULT ''
        )
    """)

    db_execute("""
        CREATE TABLE IF NOT EXISTS audio_folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT DEFAULT '',
            nombre TEXT NOT NULL,
            color TEXT DEFAULT '#b388ff',
            created_at TEXT DEFAULT ''
        )
    """)

    db_execute("""
        CREATE TABLE IF NOT EXISTS user_audios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT DEFAULT '',
            folder_id INTEGER,
            num_disco TEXT DEFAULT '',
            num_cancion TEXT DEFAULT '',
            titulo TEXT DEFAULT '',
            artista TEXT DEFAULT '',
            productor TEXT DEFAULT '',
            album TEXT DEFAULT '',
            genero TEXT DEFAULT '',
            anio TEXT DEFAULT '',
            comentarios TEXT DEFAULT '',
            portada TEXT DEFAULT '',
            audio_src TEXT NOT NULL,
            filename TEXT DEFAULT '',
            created_at TEXT DEFAULT ''
        )
    """)
    ensure_column("user_audios", "num_disco", "TEXT DEFAULT ''")
    ensure_column("user_audios", "num_cancion", "TEXT DEFAULT ''")
    ensure_column("user_audios", "productor", "TEXT DEFAULT ''")

    db_execute("""
        CREATE TABLE IF NOT EXISTS feedback_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            correo TEXT NOT NULL,
            nombre TEXT DEFAULT '',
            user_unico TEXT DEFAULT '',
            foto TEXT DEFAULT 'default.png',
            categoria TEXT DEFAULT 'Sugerencia',
            mensaje TEXT NOT NULL,
            admin_respuesta TEXT DEFAULT '',
            replied_at TEXT DEFAULT '',
            created_at TEXT DEFAULT ''
        )
    """)

    db_execute("""
        CREATE TABLE IF NOT EXISTS site_settings (
            setting_key TEXT PRIMARY KEY,
            setting_value TEXT DEFAULT ''
        )
    """)
    rows_about, _ = db_execute("SELECT setting_value FROM site_settings WHERE setting_key = ?", ["about_me"])
    if not rows_about:
        db_execute("INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)", ["about_me", ""])

    rows, _ = db_execute("SELECT id FROM usuarios WHERE lower(correo) = ?", [ADMIN_MASTER_EMAIL])
    if not rows:
        db_execute(
            "INSERT INTO usuarios (nombre, correo, password, user_unico, rango, foto, fecha_nac) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ["Joshi Admin", ADMIN_MASTER_EMAIL, ADMIN_MASTER_PASS, "joshi_admin", "Admin", "default.png", "BETA 4.1"]
        )


def is_admin_email(correo):
    c = (correo or "").strip().lower()
    if not c:
        return False
    if c == ADMIN_MASTER_EMAIL:
        return True
    rows, _ = db_execute("SELECT rango FROM usuarios WHERE lower(correo) = ?", [c])
    return bool(rows and str(rows[0].get("rango", "")).lower() == "admin")


init_db()


# --- RUTAS PRINCIPALES Y ESTÁTICOS ---
@app.route('/')
def index():
    if IS_VERCEL:
        live_html = os.path.join(LIVE_CODE_DIR, "index.html")
        if os.path.exists(live_html):
            with open(live_html, "r", encoding="utf-8") as f:
                return Response(f.read(), mimetype="text/html")
    return render_template('index.html')


@app.route('/static/js/main.js')
def serve_main_js():
    if IS_VERCEL:
        live_js = os.path.join(LIVE_CODE_DIR, "main.js")
        if os.path.exists(live_js):
            with open(live_js, "r", encoding="utf-8") as f:
                return Response(f.read(), mimetype="application/javascript")
    return send_from_directory(os.path.join(BASE_DIR, 'static', 'js'), 'main.js')


@app.route('/uploads/<path:filename>')
def uploaded_file(filename):
    if filename == 'default.png':
        local_default = os.path.join(UPLOAD_FOLDER, 'default.png')
        if not os.path.exists(local_default):
            svg = (
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">'
                '<rect width="120" height="120" rx="60" fill="#1a1a1a"/>'
                '<circle cx="60" cy="45" r="21" fill="#ff2e2e"/>'
                '<path d="M24 104c4-21 19-32 36-32s32 11 36 32" fill="#ff2e2e"/>'
                '</svg>'
            )
            return svg, 200, {'Content-Type': 'image/svg+xml'}
    return send_from_directory(UPLOAD_FOLDER, filename)


# --- AUTENTICACIÓN Y PERFIL ---
@app.route('/api/register', methods=['POST'])
def api_register():
    data = request.get_json(silent=True) or {}
    nombre = (data.get('nombre') or '').strip()
    correo = (data.get('correo') or '').strip().lower()
    password = data.get('password') or ''
    user_unico = (data.get('user_unico') or '').strip().lstrip('@')
    cumpleanos = (data.get('cumpleanos') or '').strip()
    fecha_nac = (data.get('fecha_nac') or 'BETA 4.1').strip()

    if not nombre or not correo or not password or not user_unico:
        return jsonify({"status": "error", "message": "Todos los campos obligatorios deben completarse."}), 400

    existing, _ = db_execute("SELECT id FROM usuarios WHERE lower(correo) = ?", [correo])
    if existing:
        return jsonify({"status": "error", "message": "Este correo ya está registrado."}), 400

    rango = "Admin" if correo == ADMIN_MASTER_EMAIL else "User"
    db_execute(
        "INSERT INTO usuarios (nombre, correo, password, user_unico, rango, foto, cumpleanos, fecha_nac) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [nombre, correo, password, user_unico, rango, "default.png", cumpleanos, fecha_nac]
    )
    return jsonify({"status": "success"})


@app.route('/api/login', methods=['POST'])
def api_login():
    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''

    rows, _ = db_execute("SELECT * FROM usuarios WHERE lower(correo) = ? AND password = ?", [email, password])

    # Respaldo seguro para la cuenta maestra de administrador con ADMIN_PASSWORD (por defecto admin123)
    if not rows and email == ADMIN_MASTER_EMAIL and password == ADMIN_MASTER_PASS:
        admin_rows, _ = db_execute("SELECT * FROM usuarios WHERE lower(correo) = ?", [ADMIN_MASTER_EMAIL])
        if admin_rows:
            db_execute("UPDATE usuarios SET password = ?, rango = 'Admin' WHERE id = ?", [ADMIN_MASTER_PASS, admin_rows[0]['id']])
        else:
            db_execute(
                "INSERT INTO usuarios (nombre, correo, password, user_unico, rango, foto, fecha_nac) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ["Joshi Admin", ADMIN_MASTER_EMAIL, ADMIN_MASTER_PASS, "joshi_admin", "Admin", "default.png", "BETA 4.1"]
            )
        rows, _ = db_execute("SELECT * FROM usuarios WHERE lower(correo) = ?", [ADMIN_MASTER_EMAIL])

    if not rows:
        hint = " (Recuerda que si la base temporal se reinició, la clave inicial de admin es admin123)" if email == ADMIN_MASTER_EMAIL else ""
        return jsonify({"status": "error", "message": f"Error de acceso: correo o contraseña incorrectos.{hint}"}), 401

    u = rows[0]
    now = int(time.time())
    db_execute("UPDATE usuarios SET last_seen = ?, session_start = ? WHERE id = ?", [now, now, u['id']])

    return jsonify({
        "status": "success",
        "nombre": u['nombre'],
        "rango": u['rango'],
        "foto": u['foto'] or 'default.png',
        "correo": u['correo'],
        "user_unico": u['user_unico'],
        "cumpleanos": u.get('cumpleanos') or ''
    })


@app.route('/api/ping', methods=['POST'])
def api_ping():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not correo:
        return jsonify({"status": "ok"})
    now = int(time.time())
    rows, _ = db_execute("SELECT id, session_start FROM usuarios WHERE lower(correo) = ?", [correo])
    if rows:
        u = rows[0]
        start = int(u.get('session_start') or now)
        if data.get('init') or start <= 0:
            start = now
        mins = max(0, int((now - start) // 60))
        db_execute(
            "UPDATE usuarios SET last_seen = ?, session_start = ?, active_minutes = ? WHERE id = ?",
            [now, start, mins, u['id']]
        )
    return jsonify({"status": "ok"})


@app.route('/api/upload_photo', methods=['POST'])
def api_upload_photo():
    correo = (request.form.get('correo') or '').strip().lower()
    file = request.files.get('foto')
    if not correo or not file:
        return jsonify({"status": "error", "message": "Faltan datos"}), 400

    raw = file.read()
    mime = file.mimetype or 'image/jpeg'
    b64 = base64.b64encode(raw).decode('utf-8')
    data_url = f"data:{mime};base64,{b64}"

    db_execute("UPDATE usuarios SET foto = ? WHERE lower(correo) = ?", [data_url, correo])
    return jsonify({"status": "success", "foto": data_url})


@app.route('/api/update_profile', methods=['POST'])
def api_update_profile():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    nombre = (data.get('nombre') or '').strip()
    user_unico = (data.get('user_unico') or '').strip().lstrip('@')
    cumpleanos = (data.get('cumpleanos') or '').strip()

    if not correo or not nombre or not user_unico:
        return jsonify({"status": "error", "message": "Nombre y apodo son obligatorios"}), 400

    db_execute(
        "UPDATE usuarios SET nombre = ?, user_unico = ?, cumpleanos = ? WHERE lower(correo) = ?",
        [nombre, user_unico, cumpleanos, correo]
    )
    return jsonify({
        "status": "success",
        "user": {"nombre": nombre, "user_unico": user_unico, "cumpleanos": cumpleanos}
    })


# --- SECCIÓN SOBRE MÍ ---
@app.route('/api/about/get', methods=['POST'])
def api_about_get():
    rows, _ = db_execute("SELECT setting_value FROM site_settings WHERE setting_key = ?", ["about_me"])
    content = rows[0].get("setting_value", "") if rows else ""
    return jsonify({"status": "success", "content": content or ""})


@app.route('/api/about/save', methods=['POST'])
def api_about_save():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede editar esta sección."}), 403
    content = data.get('content') or ''
    rows, _ = db_execute("SELECT setting_key FROM site_settings WHERE setting_key = ?", ["about_me"])
    if rows:
        db_execute("UPDATE site_settings SET setting_value = ? WHERE setting_key = ?", [content, "about_me"])
    else:
        db_execute("INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)", ["about_me", content])
    return jsonify({"status": "success"})


# --- CANAL DE YOUTUBE (@korean-studio01) EN VIVO ---
def extract_handle_from_input(raw_handle):
    text = (raw_handle or YOUTUBE_CHANNEL_HANDLE).strip()
    if "youtube.com/" in text:
        parsed = urllib.parse.urlparse(text)
        path_part = parsed.path.strip("/").split("/")[0]
        if path_part.startswith("@"):
            return path_part
    return text if text.startswith("@") else f"@{text}"


def resolve_youtube_channel_id(handle, force=False):
    if not force and YOUTUBE_CACHE.get("channel_id"):
        return YOUTUBE_CACHE["channel_id"]

    clean_handle = extract_handle_from_input(handle)
    url = f"https://www.youtube.com/{urllib.parse.quote(clean_handle)}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
            "Accept-Language": "es-MX,es;q=0.9,en;q=0.8"
        }
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        html = resp.read().decode("utf-8", errors="ignore")

    # Solo etiquetas canónicas propias del canal visitado (evita atrapar canales recomendados)
    strict_patterns = [
        r'<link\s+rel="canonical"\s+href="https://www\.youtube\.com/channel/(UC[a-zA-Z0-9_-]{22})"',
        r'<meta\s+itemprop="identifier"\s+content="(UC[a-zA-Z0-9_-]{22})"',
        r'<meta\s+property="og:url"\s+content="https://www\.youtube\.com/channel/(UC[a-zA-Z0-9_-]{22})"',
        r'"channelMetadataRenderer"\s*:\s*\{[^{}]{0,400}"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"',
        r'"c4TabbedHeaderRenderer"\s*:\s*\{\s*"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"'
    ]
    for pat in strict_patterns:
        m = re.search(pat, html)
        if m:
            YOUTUBE_CACHE["channel_id"] = m.group(1)
            return m.group(1)
    return ""


@app.route('/api/youtube_feed', methods=['POST'])
def api_youtube_feed():
    data = request.get_json(silent=True) or {}
    handle = (data.get('handle') or YOUTUBE_CHANNEL_HANDLE).strip()
    force = bool(data.get('force'))
    now = time.time()

    if force:
        YOUTUBE_CACHE["channel_id"] = ""
        YOUTUBE_CACHE["videos"] = []
        YOUTUBE_CACHE["fetched_at"] = 0

    if not force and YOUTUBE_CACHE["videos"] and (now - YOUTUBE_CACHE["fetched_at"]) < 300:
        return jsonify({"status": "success", "videos": YOUTUBE_CACHE["videos"]})

    try:
        channel_id = resolve_youtube_channel_id(handle, force=force)
        if not channel_id:
            return jsonify({"status": "error", "message": "No se pudo localizar el ID del canal @korean-studio01."})

        rss_url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
        req = urllib.request.Request(rss_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=12) as resp:
            xml_bytes = resp.read()

        root = ET.fromstring(xml_bytes)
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
            vid_id = vid_el.text.strip() if (vid_el is not None and vid_el.text) else ""
            if not vid_id:
                continue
            title = title_el.text.strip() if (title_el is not None and title_el.text) else "Video de YouTube"
            pub_raw = pub_el.text.strip()[:10] if (pub_el is not None and pub_el.text) else ""
            videos.append({
                "id": vid_id,
                "title": title,
                "url": f"https://www.youtube.com/watch?v={vid_id}",
                "thumbnail": f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg",
                "published": pub_raw
            })

        YOUTUBE_CACHE["videos"] = videos
        YOUTUBE_CACHE["fetched_at"] = now
        return jsonify({"status": "success", "videos": videos})
    except Exception as e:
        return jsonify({"status": "error", "message": f"Error al consultar YouTube: {str(e)}"})


# --- COMENTARIOS Y SUGERENCIAS (CON RESPUESTAS INDIVIDUALES DEL ADMIN) ---
@app.route('/api/feedback/list', methods=['POST'])
def api_feedback_list():
    rows, _ = db_execute("SELECT * FROM feedback_messages ORDER BY id DESC")
    return jsonify({"status": "success", "items": rows})


@app.route('/api/feedback/create', methods=['POST'])
def api_feedback_create():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    categoria = (data.get('categoria') or 'Sugerencia').strip()
    mensaje = (data.get('mensaje') or '').strip()

    if not correo or not mensaje:
        return jsonify({"status": "error", "message": "El mensaje no puede estar vacío."}), 400

    u_rows, _ = db_execute("SELECT nombre, user_unico, foto FROM usuarios WHERE lower(correo) = ?", [correo])
    if u_rows:
        nombre = u_rows[0].get('nombre') or 'Usuario'
        user_unico = u_rows[0].get('user_unico') or ''
        foto = u_rows[0].get('foto') or 'default.png'
    else:
        nombre = correo.split('@')[0]
        user_unico = ''
        foto = 'default.png'

    created_at = datetime.now().strftime("%d/%m/%Y %H:%M")
    db_execute(
        """INSERT INTO feedback_messages
           (correo, nombre, user_unico, foto, categoria, mensaje, admin_respuesta, replied_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [correo, nombre, user_unico, foto, categoria, mensaje, "", "", created_at]
    )
    return jsonify({"status": "success"})


@app.route('/api/feedback/reply', methods=['POST'])
def api_feedback_reply():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    msg_id = data.get('id')
    respuesta = (data.get('admin_respuesta') or '').strip()

    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede responder comentarios."}), 403
    if not msg_id or not respuesta:
        return jsonify({"status": "error", "message": "Escribe una respuesta válida."}), 400

    replied_at = datetime.now().strftime("%d/%m/%Y %H:%M")
    db_execute(
        "UPDATE feedback_messages SET admin_respuesta = ?, replied_at = ? WHERE id = ?",
        [respuesta, replied_at, int(msg_id)]
    )
    return jsonify({"status": "success"})


@app.route('/api/feedback/delete', methods=['POST'])
def api_feedback_delete():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    msg_id = data.get('id')
    if not msg_id or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos."}), 400

    if is_admin_email(correo):
        db_execute("DELETE FROM feedback_messages WHERE id = ?", [int(msg_id)])
    else:
        db_execute("DELETE FROM feedback_messages WHERE id = ? AND lower(correo) = ?", [int(msg_id), correo])
    return jsonify({"status": "success"})


# --- GESTOR DE CARPETAS Y AUDIOS COMPARTIDOS ---
@app.route('/api/audio_folders/list', methods=['POST'])
def api_audio_folders_list():
    rows, _ = db_execute("SELECT * FROM audio_folders ORDER BY id ASC")
    return jsonify({"status": "success", "folders": rows})


@app.route('/api/audio_folders/create', methods=['POST'])
def api_audio_folders_create():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede crear carpetas."}), 403
    nombre = (data.get('nombre') or '').strip()
    color = (data.get('color') or '#b388ff').strip()
    if not nombre:
        return jsonify({"status": "error", "message": "Nombre requerido."}), 400
    created_at = datetime.now().strftime("%d/%m/%Y")
    db_execute("INSERT INTO audio_folders (correo, nombre, color, created_at) VALUES (?, ?, ?, ?)", [correo, nombre, color, created_at])
    return jsonify({"status": "success"})


@app.route('/api/audio_folders/update', methods=['POST'])
def api_audio_folders_update():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede editar carpetas."}), 403
    fid = data.get('id')
    nombre = (data.get('nombre') or '').strip()
    color = (data.get('color') or '#b388ff').strip()
    if not fid or not nombre:
        return jsonify({"status": "error", "message": "Datos incompletos."}), 400
    db_execute("UPDATE audio_folders SET nombre = ?, color = ? WHERE id = ?", [nombre, color, int(fid)])
    return jsonify({"status": "success"})


@app.route('/api/audio_folders/delete', methods=['POST'])
def api_audio_folders_delete():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede eliminar carpetas."}), 403
    fid = data.get('id')
    if not fid:
        return jsonify({"status": "error", "message": "ID requerido."}), 400
    db_execute("UPDATE user_audios SET folder_id = NULL WHERE folder_id = ?", [int(fid)])
    db_execute("DELETE FROM audio_folders WHERE id = ?", [int(fid)])
    return jsonify({"status": "success"})


@app.route('/api/user_audios/list', methods=['POST'])
def api_user_audios_list():
    rows, _ = db_execute("SELECT * FROM user_audios ORDER BY id ASC")
    return jsonify({"status": "success", "audios": rows})


@app.route('/api/user_audios/prepare_upload', methods=['POST'])
def api_user_audios_prepare_upload():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede subir audios."}), 403

    cld_cloud = os.environ.get("CLOUDINARY_CLOUD_NAME", "").strip()
    cld_key = os.environ.get("CLOUDINARY_API_KEY", "").strip()
    cld_secret = os.environ.get("CLOUDINARY_API_SECRET", "").strip()

    if cld_cloud and cld_key and cld_secret:
        timestamp = int(time.time())
        folder = "joshi_archive_audios"
        to_sign = f"folder={folder}&timestamp={timestamp}{cld_secret}"
        signature = hashlib.sha1(to_sign.encode("utf-8")).hexdigest()
        return jsonify({
            "status": "success",
            "mode": "cloudinary",
            "upload_url": f"https://api.cloudinary.com/v1_1/{cld_cloud}/video/upload",
            "fields": {
                "api_key": cld_key,
                "timestamp": str(timestamp),
                "folder": folder,
                "signature": signature
            }
        })

    return jsonify({"status": "success", "mode": "direct"})


@app.route('/api/user_audios/save_cloud', methods=['POST'])
def api_user_audios_save_cloud():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede guardar audios."}), 403

    audio_url = (data.get('audio_url') or '').strip()
    if not audio_url:
        return jsonify({"status": "error", "message": "URL de audio vacía."}), 400

    folder_raw = data.get('folder_id')
    folder_id = int(folder_raw) if str(folder_raw).isdigit() else None
    num_disco = (data.get('num_disco') or '').strip()
    num_cancion = (data.get('num_cancion') or '').strip()
    titulo = (data.get('titulo') or 'Sin título').strip()
    artista = (data.get('artista') or '').strip()
    productor = (data.get('productor') or '').strip()
    album = (data.get('album') or '').strip()
    genero = (data.get('genero') or '').strip()
    anio = (data.get('anio') or '').strip()
    comentarios = (data.get('comentarios') or '').strip()
    portada = (data.get('portada') or '').strip()
    filename = (data.get('filename') or 'audio.mp3').strip()
    created_at = datetime.now().strftime("%d/%m/%Y")

    db_execute(
        """INSERT INTO user_audios
           (correo, folder_id, num_disco, num_cancion, titulo, artista, productor, album, genero, anio, comentarios, portada, audio_src, filename, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [correo, folder_id, num_disco, num_cancion, titulo, artista, productor, album, genero, anio, comentarios, portada, audio_url, filename, created_at]
    )
    return jsonify({"status": "success"})


@app.route('/api/user_audios/upload_direct', methods=['POST'])
def api_user_audios_upload_direct():
    correo = (request.form.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede subir audios."}), 403

    file = request.files.get('audio')
    if not file:
        return jsonify({"status": "error", "message": "Archivo de audio no recibido."}), 400

    safe_name = f"{int(time.time())}_{secure_filename(file.filename or 'audio.mp3')}"
    save_path = os.path.join(UPLOAD_FOLDER, safe_name)
    file.save(save_path)

    folder_raw = request.form.get('folder_id')
    folder_id = int(folder_raw) if str(folder_raw).isdigit() else None
    num_disco = (request.form.get('num_disco') or '').strip()
    num_cancion = (request.form.get('num_cancion') or '').strip()
    titulo = (request.form.get('titulo') or safe_name).strip()
    artista = (request.form.get('artista') or '').strip()
    productor = (request.form.get('productor') or '').strip()
    album = (request.form.get('album') or '').strip()
    genero = (request.form.get('genero') or '').strip()
    anio = (request.form.get('anio') or '').strip()
    comentarios = (request.form.get('comentarios') or '').strip()
    portada = (request.form.get('portada') or '').strip()
    created_at = datetime.now().strftime("%d/%m/%Y")

    db_execute(
        """INSERT INTO user_audios
           (correo, folder_id, num_disco, num_cancion, titulo, artista, productor, album, genero, anio, comentarios, portada, audio_src, filename, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [correo, folder_id, num_disco, num_cancion, titulo, artista, productor, album, genero, anio, comentarios, portada, safe_name, file.filename or safe_name, created_at]
    )
    return jsonify({"status": "success"})


@app.route('/api/user_audios/update', methods=['POST'])
def api_user_audios_update():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede editar etiquetas."}), 403

    aid = data.get('id')
    if not aid:
        return jsonify({"status": "error", "message": "ID requerido."}), 400

    folder_raw = data.get('folder_id')
    folder_id = int(folder_raw) if str(folder_raw).isdigit() else None
    num_disco = (data.get('num_disco') or '').strip()
    num_cancion = (data.get('num_cancion') or '').strip()
    titulo = (data.get('titulo') or 'Sin título').strip()
    artista = (data.get('artista') or '').strip()
    productor = (data.get('productor') or '').strip()
    album = (data.get('album') or '').strip()
    genero = (data.get('genero') or '').strip()
    anio = (data.get('anio') or '').strip()
    comentarios = (data.get('comentarios') or '').strip()
    portada = (data.get('portada') or '').strip()

    db_execute(
        """UPDATE user_audios
           SET folder_id = ?, num_disco = ?, num_cancion = ?, titulo = ?, artista = ?, productor = ?, album = ?, genero = ?, anio = ?, comentarios = ?, portada = ?
           WHERE id = ?""",
        [folder_id, num_disco, num_cancion, titulo, artista, productor, album, genero, anio, comentarios, portada, int(aid)]
    )
    return jsonify({"status": "success"})


@app.route('/api/user_audios/delete', methods=['POST'])
def api_user_audios_delete():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    if not is_admin_email(correo):
        return jsonify({"status": "error", "message": "Solo el administrador puede eliminar audios."}), 403
    aid = data.get('id')
    if not aid:
        return jsonify({"status": "error", "message": "ID requerido."}), 400
    db_execute("DELETE FROM user_audios WHERE id = ?", [int(aid)])
    return jsonify({"status": "success"})


# --- IMÁGENES SUBIDAS POR USUARIO ---
@app.route('/api/user_images/list', methods=['POST'])
def api_user_images_list():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    rows, _ = db_execute("SELECT * FROM user_images WHERE lower(correo) = ? ORDER BY id DESC", [correo])
    return jsonify({"status": "success", "images": rows})


@app.route('/api/user_images/upload', methods=['POST'])
def api_user_images_upload():
    correo = (request.form.get('correo') or '').strip().lower()
    titulo = (request.form.get('titulo') or '').strip()
    file = request.files.get('foto')
    if not correo or not file:
        return jsonify({"status": "error", "message": "Faltan datos"}), 400

    raw = file.read()
    mime = file.mimetype or 'image/jpeg'
    data_url = f"data:{mime};base64,{base64.b64encode(raw).decode('utf-8')}"
    created_at = datetime.now().strftime("%d/%m/%Y")

    db_execute(
        "INSERT INTO user_images (correo, titulo, imagen, created_at) VALUES (?, ?, ?, ?)",
        [correo, titulo, data_url, created_at]
    )
    return jsonify({"status": "success"})


@app.route('/api/user_images/delete', methods=['POST'])
def api_user_images_delete():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    img_id = data.get('id')
    if not correo or not img_id:
        return jsonify({"status": "error", "message": "Datos incompletos"}), 400
    db_execute("DELETE FROM user_images WHERE id = ? AND lower(correo) = ?", [int(img_id), correo])
    return jsonify({"status": "success"})


# --- ADMINISTRACIÓN DE USUARIOS Y EDITOR DE CÓDIGO ---
@app.route('/api/admin/users', methods=['POST'])
def api_admin_users():
    rows, _ = db_execute("SELECT id, nombre, correo, user_unico, rango, foto, cumpleanos, fecha_nac, last_seen, active_minutes FROM usuarios ORDER BY id ASC")
    return jsonify({
        "status": "success",
        "users": rows,
        "server_now": int(time.time()),
        "db_mode": db_mode_label()
    })


@app.route('/api/admin/toggle_rank', methods=['POST'])
def api_admin_toggle_rank():
    data = request.get_json(silent=True) or {}
    uid = data.get('id')
    rango = data.get('rango', 'User')
    if not uid:
        return jsonify({"status": "error", "message": "ID requerido"}), 400
    db_execute("UPDATE usuarios SET rango = ? WHERE id = ?", [rango, int(uid)])
    return jsonify({"status": "success"})


@app.route('/api/admin/delete_user', methods=['POST'])
def api_admin_delete_user():
    data = request.get_json(silent=True) or {}
    uid = data.get('id')
    if not uid:
        return jsonify({"status": "error", "message": "ID requerido"}), 400
    db_execute("DELETE FROM usuarios WHERE id = ? AND lower(correo) != ?", [int(uid), ADMIN_MASTER_EMAIL])
    return jsonify({"status": "success"})


FILE_MAP = {
    "html": ("index.html", os.path.join(BASE_DIR, "templates", "index.html")),
    "js": ("main.js", os.path.join(BASE_DIR, "static", "js", "main.js")),
    "py": ("servidor.py", os.path.join(BASE_DIR, "servidor.py"))
}


@app.route('/api/admin/load_file', methods=['POST'])
def api_admin_load_file():
    data = request.get_json(silent=True) or {}
    entry = FILE_MAP.get(data.get('file'))
    if not entry:
        return jsonify({"status": "error", "message": "Archivo no encontrado"}), 404
    live_name, repo_path = entry
    if IS_VERCEL:
        live_path = os.path.join(LIVE_CODE_DIR, live_name)
        if os.path.exists(live_path):
            with open(live_path, "r", encoding="utf-8") as f:
                return jsonify({"status": "success", "content": f.read()})
    if not os.path.exists(repo_path):
        return jsonify({"status": "error", "message": "Archivo no encontrado"}), 404
    with open(repo_path, "r", encoding="utf-8") as f:
        return jsonify({"status": "success", "content": f.read()})


@app.route('/api/admin/save_file', methods=['POST'])
def api_admin_save_file():
    data = request.get_json(silent=True) or {}
    entry = FILE_MAP.get(data.get('file'))
    content = data.get('content', '')
    if not entry:
        return jsonify({"status": "error", "message": "Archivo inválido"}), 400
    live_name, repo_path = entry
    try:
        if IS_VERCEL:
            live_path = os.path.join(LIVE_CODE_DIR, live_name)
            with open(live_path, "w", encoding="utf-8") as f:
                f.write(content)
            return jsonify({"status": "success", "message": "Archivo actualizado en sesión en vivo (recuerda subirlo a GitHub para hacerlo permanente)."})
        with open(repo_path, "w", encoding="utf-8") as f:
            f.write(content)
        return jsonify({"status": "success", "message": "Archivo actualizado correctamente"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get("PORT", 5000)), debug=False)
