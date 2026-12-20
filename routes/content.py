import re
import os
import re
import time
import json
import base64
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from flask import Blueprint, request, jsonify, current_app
from database import (
    USE_TURSO, run_db, fetch_one_dict, fetch_all_dicts, is_admin_user,
    ensure_drive_links_table, ensure_about_table, ensure_feedback_table,
    ensure_user_images_table
)
from helpers import YOUTUBE_CACHE

content_bp = Blueprint('content', __name__)


# --- SECCIÓN GOOGLE DRIVE (SOLO ADMIN SUBE LINKS, ADAPTADOS POR NOMBRE DE CARPETA) ---
@content_bp.route('/api/drive_links/list', methods=['POST'])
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


@content_bp.route('/api/drive_links/create', methods=['POST'])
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


@content_bp.route('/api/drive_links/update', methods=['POST'])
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


@content_bp.route('/api/drive_links/delete', methods=['POST'])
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
@content_bp.route('/api/about/get', methods=['POST'])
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


@content_bp.route('/api/about/save', methods=['POST'])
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
        cur.execute("SELECT valor FROM site_settings WHERE clave = 'about_me'")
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


# --- FEED AUTOMÁTICO DE YOUTUBE (@korean-studio01 y @KoreanStudioClips) ---
ALLOWED_YOUTUBE_HANDLES = {
    "@korean-studio01": "@korean-studio01",
    "@koreanstudioclips": "@KoreanStudioClips"
}


def _extract_youtube_channel_id(html_page):
    patterns = [
        r'"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"',
        r'"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"',
        r'"browseId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"',
        r'channel_id=(UC[a-zA-Z0-9_-]{22})',
        r'youtube\.com/channel/(UC[a-zA-Z0-9_-]{22})'
    ]
    for pat in patterns:
        m = re.search(pat, html_page)
        if m:
            return m.group(1)
    return None


@content_bp.route('/api/youtube_feed', methods=['POST'])
def youtube_feed():
    data = request.get_json(silent=True) or {}
    raw_handle = (data.get('handle') or '@korean-studio01').strip()
    if not raw_handle.startswith('@'):
        raw_handle = '@' + raw_handle
    handle = ALLOWED_YOUTUBE_HANDLES.get(raw_handle.lower(), raw_handle)
    cache_key = handle.lower()

    now = time.time()
    cached = YOUTUBE_CACHE.get(cache_key)
    if cached and cached.get("videos") and (now - cached.get("ts", 0)) < 300:
        return jsonify({
            "status": "success",
            "handle": handle,
            "channel_url": f"https://www.youtube.com/{handle}",
            "videos": cached["videos"]
        })

    handle_url = f"https://www.youtube.com/{urllib.parse.quote(handle, safe='@-_.')}"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
        "Cookie": "SOCS=CAI; CONSENT=YES+cb"
    }

    try:
        req = urllib.request.Request(handle_url, headers=headers)
        with urllib.request.urlopen(req, timeout=14) as resp:
            html_page = resp.read().decode("utf-8", errors="ignore")

        channel_id = _extract_youtube_channel_id(html_page)
        if not channel_id:
            return jsonify({"status": "error", "message": f"No se encontró el ID del canal {handle}"})

        rss_url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
        req_rss = urllib.request.Request(rss_url, headers=headers)
        with urllib.request.urlopen(req_rss, timeout=14) as rresp:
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
                "channel": handle,
                "title": title_el.text.strip() if title_el is not None and title_el.text else "Video",
                "url": f"https://www.youtube.com/watch?v={vid_id}",
                "thumbnail": f"https://i.ytimg.com/vi/{vid_id}/hqdefault.jpg",
                "published": pub_str
            })

        YOUTUBE_CACHE[cache_key] = {"ts": now, "videos": videos}
        return jsonify({
            "status": "success",
            "handle": handle,
            "channel_url": f"https://www.youtube.com/{handle}",
            "videos": videos
        })
    except Exception as e:
        if cached and cached.get("videos"):
            return jsonify({
                "status": "success",
                "handle": handle,
                "channel_url": f"https://www.youtube.com/{handle}",
                "videos": cached["videos"]
            })
        return jsonify({"status": "error", "message": str(e)})


# --- COMENTARIOS Y SUGERENCIAS ---
@content_bp.route('/api/feedback/list', methods=['POST'])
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


@content_bp.route('/api/feedback/create', methods=['POST'])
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


@content_bp.route('/api/feedback/reply', methods=['POST'])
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


@content_bp.route('/api/feedback/delete', methods=['POST'])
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


@content_bp.route('/api/user_images/list', methods=['POST'])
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


@content_bp.route('/api/user_images/upload', methods=['POST'])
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
            ruta = os.path.join(current_app.config['UPLOAD_FOLDER'], nombre_archivo)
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


@content_bp.route('/api/user_images/delete', methods=['POST'])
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
