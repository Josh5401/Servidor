import os
import time
import base64
from flask import Blueprint, request, jsonify, current_app
from werkzeug.security import generate_password_hash, check_password_hash
from database import USE_TURSO, run_db, fetch_one_dict, touch_presence

auth_bp = Blueprint('auth', __name__)


def _ensure_user_extra_cols(cur):
    for col_sql in (
        "ALTER TABLE usuarios ADD COLUMN cumpleanos TEXT",
        "ALTER TABLE usuarios ADD COLUMN beta_opt_in TEXT DEFAULT 'auto'",
    ):
        try:
            cur.execute(col_sql)
        except Exception:
            pass


@auth_bp.route('/api/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    now_str = str(int(time.time()))
    nombre = (data.get('nombre') or '').strip()
    correo = (data.get('correo') or '').strip().lower()
    password = data.get('password') or ''
    apodo = (data.get('user_unico') or '').strip().lstrip('@')
    cumpleanos = (data.get('cumpleanos') or '').strip()
    beta_opt_in = (data.get('beta_opt_in') or 'auto').strip().lower()
    if beta_opt_in not in ('auto', 'on', 'off'):
        beta_opt_in = 'auto'

    if not nombre or not correo or not password:
        return jsonify({"status": "error", "message": "Completa todos los campos obligatorios"})
    if len(apodo) < 3:
        return jsonify({"status": "error", "message": "El apodo debe tener al menos 3 caracteres"})

    def _insert(conn):
        cur = conn.cursor()
        _ensure_user_extra_cols(cur)

        hash_pass = generate_password_hash(password, method='pbkdf2:sha256')
        cur.execute('''
            INSERT INTO usuarios (nombre, correo, password, fecha_nac, user_unico, cumpleanos, beta_opt_in, rango, last_seen, session_start, active_minutes)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'User', ?, ?, 0)
        ''', (
            nombre,
            correo,
            hash_pass,
            data.get('fecha_nac', 'OFICIAL 4.2'),
            apodo,
            cumpleanos,
            beta_opt_in,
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


@auth_bp.route('/api/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get('email') or '').strip()
    password = data.get('password') or ''

    if not email or not password:
        return jsonify({"status": "error", "message": "Completa correo y contraseña"})

    def _auth(conn):
        cur = conn.cursor()
        _ensure_user_extra_cols(cur)
        cur.execute("SELECT * FROM usuarios WHERE LOWER(correo) = LOWER(?)", (email,))
        user = fetch_one_dict(cur)
        if user and check_password_hash(user['password'], password):
            touch_presence(cur, user['correo'], is_init=True)
            user.pop('password', None)
            if user.get('beta_opt_in') not in ('auto', 'on', 'off'):
                user['beta_opt_in'] = 'auto'
            return user
        return None

    try:
        user = run_db(_auth)
        if user:
            return jsonify({"status": "success", **user})
        return jsonify({"status": "error", "message": "Denegado"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@auth_bp.route('/api/beta_preference', methods=['POST'])
def update_beta_preference():
    data = request.get_json(silent=True) or {}
    correo = (data.get('correo') or '').strip().lower()
    beta_opt_in = (data.get('beta_opt_in') or 'auto').strip().lower()

    if not correo:
        return jsonify({"status": "error", "message": "Correo requerido"})
    if beta_opt_in not in ('auto', 'on', 'off'):
        return jsonify({"status": "error", "message": "Modo beta inválido"})

    def _save_pref(conn):
        cur = conn.cursor()
        _ensure_user_extra_cols(cur)
        cur.execute(
            "UPDATE usuarios SET beta_opt_in = ? WHERE LOWER(correo) = LOWER(?)",
            (beta_opt_in, correo)
        )
        touch_presence(cur, correo, is_init=False)

    try:
        run_db(_save_pref)
        return jsonify({"status": "success", "beta_opt_in": beta_opt_in})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@auth_bp.route('/api/update_profile', methods=['POST'])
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
        _ensure_user_extra_cols(cur)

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
            "SELECT id, nombre, correo, foto, rango, fecha_nac, user_unico, cumpleanos, beta_opt_in FROM usuarios WHERE LOWER(correo) = LOWER(?)",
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


@auth_bp.route('/api/verify_password', methods=['POST'])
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


@auth_bp.route('/api/change_password', methods=['POST'])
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


@auth_bp.route('/api/ping', methods=['POST'])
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


@auth_bp.route('/api/upload_photo', methods=['POST'])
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
            ruta = os.path.join(current_app.config['UPLOAD_FOLDER'], nombre_archivo)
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
