from flask import Flask, render_template, request, jsonify
import sqlite3
import os
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
UPLOAD_FOLDER = 'static/uploads'
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER


def init_db():
    conn = sqlite3.connect('usuarios_sistema.db')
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

        hash_pass = generate_password_hash(
            '123095',
            method='pbkdf2:sha256'
        )

        cursor.execute('''
            INSERT INTO usuarios
            (nombre, correo, password, rango, user_unico)

            VALUES
            ('Admin Principal', ?, ?, 'Admin', 'Admin18')
        ''', (

            mi_correo,
            hash_pass

        ))

    conn.commit()
    conn.close()


# IMPORTANTE PARA RENDER
init_db()


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/api/register', methods=['POST'])
def register():

    data = request.json

    try:

        conn = sqlite3.connect(
            'usuarios_sistema.db'
        )

        hash_pass = generate_password_hash(
            data['password'],
            method='pbkdf2:sha256'
        )

        conn.execute('''
            INSERT INTO usuarios
            (
                nombre,
                correo,
                password,
                fecha_nac,
                user_unico,
                rango
            )

            VALUES
            (?, ?, ?, ?, ?, 'User')
        ''', (

            data['nombre'],
            data['correo'],
            hash_pass,
            data['fecha_nac'],
            data['user_unico']

        ))

        conn.commit()
        conn.close()

        return jsonify({
            "status": "success"
        })

    except Exception:

        return jsonify({
            "status": "error",
            "message": "Registro duplicado"
        })


@app.route('/api/login', methods=['POST'])
def login():

    data = request.json

    conn = sqlite3.connect(
        'usuarios_sistema.db'
    )

    conn.row_factory = sqlite3.Row

    user = conn.execute(
        """
        SELECT *
        FROM usuarios
        WHERE correo = ?
        """,
        (
            data['email'],
        )
    ).fetchone()

    conn.close()

    if user and check_password_hash(
        user['password'],
        data['password']
    ):

        return jsonify({
            "status": "success",
            **dict(user)
        })

    return jsonify({
        "status": "error",
        "message": "Denegado"
    })


@app.route(
    '/api/upload_photo',
    methods=['POST']
)
def upload_photo():

    foto = request.files.get(
        'foto'
    )

    correo = request.form.get(
        'correo'
    )

    if not foto or not correo:

        return jsonify({
            "status": "error",
            "message": "Datos incompletos"
        })

    nombre_archivo = (
        f"user_"
        f"{correo.replace('@','_')}"
        f".png"
    )

    ruta = os.path.join(
        app.config[
            'UPLOAD_FOLDER'
        ],
        nombre_archivo
    )

    foto.save(ruta)

    conn = sqlite3.connect(
        'usuarios_sistema.db'
    )

    conn.execute(
        """
        UPDATE usuarios
        SET foto=?
        WHERE correo=?
        """,
        (
            nombre_archivo,
            correo
        )
    )

    conn.commit()

    conn.close()

    return jsonify({

        "status": "success",
        "foto": nombre_archivo

    })


@app.route(
    '/api/admin/load_file',
    methods=['POST']
)
def load_file():

    filename = request.json.get(
        'file'
    )

    paths = {

        'html':
        'templates/index.html',

        'js':
        'static/js/main.js',

        'py':
        'servidor.py'

    }

    try:

        with open(
            paths[filename],
            'r',
            encoding='utf-8'
        ) as f:

            return jsonify({

                "status":
                "success",

                "content":
                f.read()

            })

    except Exception as e:

        return jsonify({

            "status":
            "error",

            "message":
            str(e)

        })


@app.route(
    '/api/admin/save_file',
    methods=['POST']
)
def save_file():

    data = request.json

    paths = {

        'html':
        'templates/index.html',

        'js':
        'static/js/main.js',

        'py':
        'servidor.py'

    }

    try:

        with open(
            paths[
                data['file']
            ],
            'w',
            encoding='utf-8'
        ) as f:

            f.write(
                data['content']
            )

        return jsonify({

            "status":
            "success"

        })

    except Exception as e:

        return jsonify({

            "status":
            "error",

            "message":
            str(e)

        })


if __name__ == '__main__':

    app.run(

        host='0.0.0.0',

        port=int(
            os.environ.get(
                'PORT',
                5000
            )
        ),

        debug=True

    )