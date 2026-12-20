import re
import os
from flask import Flask, render_template, render_template_string, send_from_directory
from database import BASE_DIR, IS_VERCEL, UPLOAD_FOLDER, LIVE_CODE_DIR, init_db
from helpers import get_file_map, read_project_file
from routes.auth import auth_bp
from routes.audio import audio_bp
from routes.content import content_bp
from routes.admin import admin_bp

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 105 * 1024 * 1024
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

init_db()

app.register_blueprint(auth_bp)
app.register_blueprint(audio_bp)
app.register_blueprint(content_bp)
app.register_blueprint(admin_bp)


@app.route('/')
def index():
    if IS_VERCEL and LIVE_CODE_DIR and os.path.exists(os.path.join(LIVE_CODE_DIR, 'html.txt')):
        return render_template_string(read_project_file('html'))
    return render_template('index.html')


@app.route('/static/css/<filename>')
def serve_static_css(filename):
    if IS_VERCEL and LIVE_CODE_DIR:
        for key, (repo_path, _) in get_file_map().items():
            if repo_path == f"static/css/{filename}" and os.path.exists(os.path.join(LIVE_CODE_DIR, f"{key}.txt")):
                return read_project_file(key), 200, {'Content-Type': 'text/css; charset=utf-8'}
    return send_from_directory(os.path.join(BASE_DIR, 'static', 'css'), filename)


@app.route('/static/js/<filename>')
def serve_static_js(filename):
    if IS_VERCEL and LIVE_CODE_DIR:
        for key, (repo_path, _) in get_file_map().items():
            if repo_path == f"static/js/{filename}" and os.path.exists(os.path.join(LIVE_CODE_DIR, f"{key}.txt")):
                return read_project_file(key), 200, {'Content-Type': 'application/javascript; charset=utf-8'}
    return send_from_directory(os.path.join(BASE_DIR, 'static', 'js'), filename)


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


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)), debug=True)
