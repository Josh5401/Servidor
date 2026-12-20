import os
import time
from flask import Blueprint, request, jsonify
from database import IS_VERCEL, USE_TURSO, LIVE_CODE_DIR, run_db, fetch_all_dicts, touch_presence
from helpers import get_file_map, read_project_file, push_to_github

admin_bp = Blueprint('admin', __name__)


@admin_bp.route('/api/admin/users', methods=['GET', 'POST'])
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


@admin_bp.route('/api/admin/toggle_rank', methods=['POST'])
def admin_toggle_rank():
    data = request.get_json(silent=True) or {}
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


@admin_bp.route('/api/admin/delete_user', methods=['POST'])
def admin_delete_user():
    data = request.get_json(silent=True) or {}
    user_id = data.get('id')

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


@admin_bp.route('/api/admin/load_file', methods=['POST'])
def load_file():
    data = request.get_json(silent=True) or {}
    filename = data.get('file')
    try:
        return jsonify({"status": "success", "content": read_project_file(filename)})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)})


@admin_bp.route('/api/admin/save_file', methods=['POST'])
def save_file():
    data = request.get_json(silent=True) or {}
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
