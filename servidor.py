from flask import Flask, render_template, render_template_string, request, jsonify, send_from_directory
import sqlite3
import os
import shutil
import base64
import json
import urllib.request
import urllib.error
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)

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
                "User-Agent": "LogicSystem/2.11"
            },
            method="POST"
        )

        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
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
    return sqlite3.connect(DB_PATH)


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
        "User-Agent": "LogicSystem-Admin"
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
    try:
        conn = get_db()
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
                user_unico TEXT UNIQUE
            )
        ''')

        mi_correo = "avion18040@gmail.com"
        cur.execute("SELECT id FROM usuarios WHERE correo = ?", (mi_correo,))
        existe = cur.fetchone()

        if not existe:
            hash_pass = generate_password_hash('123095', method='pbkdf2:sha256')
            cur.execute('''
                INSERT INTO usuarios (nombre, correo, password, rango, user_unico, fecha_nac)
                VALUES ('Admin Logic', ?, ?, 'Admin', 'Avion18', 'B2.11')
            ''', (mi_correo, hash_pass))

        conn.commit()
        conn.close()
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
        <rect width="100" height="100" fill="#1a2a6c"/>
        <circle cx="50" cy="38" r="18" fill="#ffffff"/>
        <path d="M20 88 C20 65, 80 65, 80 88" fill="#ffffff"/>
    </svg>'''
    return svg, 200, {'Content-Type': 'image/svg+xml'}


@app.route('/api/register', methods=['POST'])
def register():
    data = request.json
    try:
        conn = get_db()
        cur = conn.cursor()
        hash_pass = generate_password_hash(data['password'], method='pbkdf2:sha256')

        cur.execute('''
            INSERT INTO usuarios (nombre, correo, password, fecha_nac, user_unico, rango)
            VALUES (?, ?, ?, ?, ?, 'User')
        ''', (
            data['nombre'],
            data['correo'],
            hash_pass,
            data['fecha_nac'],
            data['user_unico']
        ))

        conn.commit()
        conn.close()
        return jsonify({"status": "success"})

    except Exception as e:
        err = str(e)
        if "UNIQUE" in err.upper() or "CONSTRAINT" in err.upper():
            return jsonify({"status": "error", "message": "El correo o usuario ya existe"})
        return jsonify({"status": "error", "message": err})


@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("SELECT * FROM usuarios WHERE correo = ?", (data['email'],))
        user = fetch_one_dict(cur)
        conn.close()

        if user and check_password_hash(user['password'], data['password']):
            return jsonify({"status": "success", **user})

        return jsonify({"status": "error", "message": "Denegado"})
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
        mime = foto.mimetype or 'image/png'

        if USE_TURSO and len(raw_bytes) <= 450 * 1024:
            valor_foto = f"data:{mime};base64,{base64.b64encode(raw_bytes).decode('utf-8')}"
        else:
            nombre_archivo = f"user_{correo.replace('@', '_')}.png"
            ruta = os.path.join(app.config['UPLOAD_FOLDER'], nombre_archivo)
            with open(ruta, 'wb') as f:
                f.write(raw_bytes)
            valor_foto = nombre_archivo

        conn = get_db()
        cur = conn.cursor()
        cur.execute("UPDATE usuarios SET foto=? WHERE correo=?", (valor_foto, correo))
        conn.commit()
        conn.close()

        return jsonify({"status": "success", "foto": valor_foto})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/users', methods=['GET', 'POST'])
def admin_users():
    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute(
            "SELECT id, nombre, correo, foto, rango, fecha_nac, user_unico FROM usuarios ORDER BY id ASC"
        )
        users = fetch_all_dicts(cur)
        conn.close()
        return jsonify({"status": "success", "users": users})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/toggle_rank', methods=['POST'])
def admin_toggle_rank():
    data = request.json
    user_id = data.get('id')
    nuevo_rango = data.get('rango')

    if nuevo_rango not in ('Admin', 'User'):
        return jsonify({"status": "error", "message": "Rango inválido"})

    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,))
        row = cur.fetchone()
        if not row:
            conn.close()
            return jsonify({"status": "error", "message": "Usuario no encontrado"})
        if row[0] == "avion18040@gmail.com":
            conn.close()
            return jsonify({"status": "error", "message": "No se puede modificar el administrador principal"})

        cur.execute("UPDATE usuarios SET rango = ? WHERE id = ?", (nuevo_rango, user_id))
        conn.commit()
        conn.close()
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/delete_user', methods=['POST'])
def admin_delete_user():
    user_id = request.json.get('id')
    try:
        conn = get_db()
        cur = conn.cursor()
        cur.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,))
        row = cur.fetchone()
        if not row:
            conn.close()
            return jsonify({"status": "error", "message": "Usuario no encontrado"})
        if row[0] == "avion18040@gmail.com":
            conn.close()
            return jsonify({"status": "error", "message": "No se puede eliminar al administrador principal"})

        cur.execute("DELETE FROM usuarios WHERE id = ?", (user_id,))
        conn.commit()
        conn.close()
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
