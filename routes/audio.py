import os
import re
import time
import hashlib
from datetime import datetime
from flask import Blueprint, request, jsonify, current_app
from database import (
    BASE_DIR, IS_VERCEL, MAX_AUDIO_BYTES,
    run_db, fetch_one_dict, fetch_all_dicts, is_admin_user,
    ensure_audio_tables
)
from helpers import generate_s3_presigned_put

audio_bp = Blueprint('audio', __name__)


# --- CARPETAS DE AUDIO (COMPARTIDAS PARA TODOS; GESTIONADAS SOLO POR ADMIN) ---
@audio_bp.route('/api/audio_folders/list', methods=['POST'])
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


@audio_bp.route('/api/audio_folders/create', methods=['POST'])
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


@audio_bp.route('/api/audio_folders/update', methods=['POST'])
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


@audio_bp.route('/api/audio_folders/delete', methods=['POST'])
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
@audio_bp.route('/api/user_audios/list', methods=['POST'])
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


@audio_bp.route('/api/user_audios/prepare_upload', methods=['POST'])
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


@audio_bp.route('/api/user_audios/save_cloud', methods=['POST'])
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


@audio_bp.route('/api/user_audios/upload_direct', methods=['POST'])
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
        ruta = os.path.join(current_app.config['UPLOAD_FOLDER'], safe_name)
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


@audio_bp.route('/api/user_audios/update', methods=['POST'])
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


@audio_bp.route('/api/user_audios/delete', methods=['POST'])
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
            ruta = os.path.join(current_app.config['UPLOAD_FOLDER'], row[0])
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
