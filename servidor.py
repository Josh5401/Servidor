from flask import Flask, render_template, render_template_string, request, jsonify, send_from_directory
import sqlite3
import os
import shutil
import base64
import json
import urllib.request
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = os.environ.get('VERCEL') == '1'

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
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute('''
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
    existe = cursor.execute(
        "SELECT id FROM usuarios WHERE correo = ?",
        (mi_correo,)
    ).fetchone()

    if not existe:
        hash_pass = generate_password_hash('123095', method='pbkdf2:sha256')
        cursor.execute('''
            INSERT INTO usuarios (nombre, correo, password, rango, user_unico)
            VALUES ('Admin Principal', ?, ?, 'Admin', 'Admin18')
        ''', (mi_correo, hash_pass))

    conn.commit()
    conn.close()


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
        conn = sqlite3.connect(DB_PATH)
        hash_pass = generate_password_hash(data['password'], method='pbkdf2:sha256')

        conn.execute('''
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

    except sqlite3.IntegrityError:
        return jsonify({"status": "error", "message": "El correo o usuario ya existe"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    user = conn.execute(
        "SELECT * FROM usuarios WHERE correo = ?",
        (data['email'],)
    ).fetchone()
    conn.close()

    if user and check_password_hash(user['password'], data['password']):
        return jsonify({"status": "success", **dict(user)})

    return jsonify({"status": "error", "message": "Denegado"})


@app.route('/api/upload_photo', methods=['POST'])
def upload_photo():
    foto = request.files.get('foto')
    correo = request.form.get('correo')

    if not foto or not correo:
        return jsonify({"status": "error", "message": "Datos incompletos"})

    try:
        nombre_archivo = f"user_{correo.replace('@', '_')}.png"
        ruta = os.path.join(app.config['UPLOAD_FOLDER'], nombre_archivo)
        foto.save(ruta)

        conn = sqlite3.connect(DB_PATH)
        conn.execute(
            "UPDATE usuarios SET foto=? WHERE correo=?",
            (nombre_archivo, correo)
        )
        conn.commit()
        conn.close()

        return jsonify({"status": "success", "foto": nombre_archivo})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/users', methods=['GET', 'POST'])
def admin_users():
    try:
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            "SELECT id, nombre, correo, foto, rango, fecha_nac, user_unico FROM usuarios ORDER BY id ASC"
        ).fetchall()
        conn.close()
        return jsonify({"status": "success", "users": [dict(r) for r in rows]})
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
        conn = sqlite3.connect(DB_PATH)
        row = conn.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,)).fetchone()
        if not row:
            conn.close()
            return jsonify({"status": "error", "message": "Usuario no encontrado"})
        if row[0] == "avion18040@gmail.com":
            conn.close()
            return jsonify({"status": "error", "message": "No se puede modificar el administrador principal"})

        conn.execute("UPDATE usuarios SET rango = ? WHERE id = ?", (nuevo_rango, user_id))
        conn.commit()
        conn.close()
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/delete_user', methods=['POST'])
def admin_delete_user():
    user_id = request.json.get('id')
    try:
        conn = sqlite3.connect(DB_PATH)
        row = conn.execute("SELECT correo FROM usuarios WHERE id = ?", (user_id,)).fetchone()
        if not row:
            conn.close()
            return jsonify({"status": "error", "message": "Usuario no encontrado"})
        if row[0] == "avion18040@gmail.com":
            conn.close()
            return jsonify({"status": "error", "message": "No se puede eliminar al administrador principal"})

        conn.execute("DELETE FROM usuarios WHERE id = ?", (user_id,))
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
