from flask import Flask, render_template, request, jsonify, send_from_directory
import sqlite3
import os
import shutil
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IS_VERCEL = os.environ.get('VERCEL') == '1'

if IS_VERCEL:
    DB_PATH = '/tmp/usuarios_sistema.db'
    UPLOAD_FOLDER = '/tmp/uploads'
    origen_db = os.path.join(BASE_DIR, 'usuarios_sistema.db')
    if not os.path.exists(DB_PATH) and os.path.exists(origen_db):
        shutil.copy2(origen_db, DB_PATH)
else:
    DB_PATH = os.path.join(BASE_DIR, 'usuarios_sistema.db')
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER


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
    return render_template('index.html')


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


@app.route('/api/admin/load_file', methods=['POST'])
def load_file():
    filename = request.json.get('file')
    paths = {
        'html': os.path.join(BASE_DIR, 'templates', 'index.html'),
        'js': os.path.join(BASE_DIR, 'static', 'js', 'main.js'),
        'py': os.path.join(BASE_DIR, 'servidor.py')
    }
    try:
        with open(paths[filename], 'r', encoding='utf-8') as f:
            return jsonify({"status": "success", "content": f.read()})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@app.route('/api/admin/save_file', methods=['POST'])
def save_file():
    data = request.json
    paths = {
        'html': os.path.join(BASE_DIR, 'templates', 'index.html'),
        'js': os.path.join(BASE_DIR, 'static', 'js', 'main.js'),
        'py': os.path.join(BASE_DIR, 'servidor.py')
    }
    try:
        with open(paths[data['file']], 'w', encoding='utf-8') as f:
            f.write(data['content'])
        return jsonify({"status": "success"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)), debug=True)
