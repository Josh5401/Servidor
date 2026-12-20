import os
import json
import base64
import hashlib
import hmac
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from database import BASE_DIR, IS_VERCEL, LIVE_CODE_DIR

YOUTUBE_CACHE = {"ts": 0, "videos": []}


def generate_s3_presigned_put(endpoint, region, bucket, access_key, secret_key, object_key, content_type, expires=900):
    now = datetime.now(timezone.utc)
    amz_date = now.strftime('%Y%m%dT%H%M%SZ')
    date_stamp = now.strftime('%Y%m%d')
    parsed = urllib.parse.urlparse(endpoint.rstrip('/'))
    host = parsed.netloc
    base_path = parsed.path.rstrip('/')
    encoded_key = urllib.parse.quote(object_key, safe='/')
    canonical_uri = f"{base_path}/{bucket}/{encoded_key}"

    credential_scope = f"{date_stamp}/{region}/s3/aws4_request"
    query_params = {
        'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
        'X-Amz-Credential': f"{access_key}/{credential_scope}",
        'X-Amz-Date': amz_date,
        'X-Amz-Expires': str(expires),
        'X-Amz-SignedHeaders': 'content-type;host'
    }
    canonical_querystring = '&'.join(
        f"{urllib.parse.quote(k, safe='')}={urllib.parse.quote(v, safe='')}"
        for k, v in sorted(query_params.items())
    )
    canonical_headers = f"content-type:{content_type}\nhost:{host}\n"
    signed_headers = "content-type;host"
    canonical_request = (
        f"PUT\n{canonical_uri}\n{canonical_querystring}\n"
        f"{canonical_headers}\n{signed_headers}\nUNSIGNED-PAYLOAD"
    )

    string_to_sign = (
        f"AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n"
        f"{hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()}"
    )

    def _sign(key, msg):
        return hmac.new(key, msg.encode('utf-8'), hashlib.sha256).digest()

    k_date = _sign(f"AWS4{secret_key}".encode('utf-8'), date_stamp)
    k_region = _sign(k_date, region)
    k_service = _sign(k_region, 's3')
    k_signing = _sign(k_service, 'aws4_request')
    signature = hmac.new(k_signing, string_to_sign.encode('utf-8'), hashlib.sha256).hexdigest()

    return f"{parsed.scheme}://{host}{canonical_uri}?{canonical_querystring}&X-Amz-Signature={signature}"



def get_file_map():
    return {
        'html': ('templates/index.html', os.path.join(BASE_DIR, 'templates', 'index.html')),
        'css_base': ('static/css/base.css', os.path.join(BASE_DIR, 'static', 'css', 'base.css')),
        'css_layout': ('static/css/layout.css', os.path.join(BASE_DIR, 'static', 'css', 'layout.css')),
        'css_modules': ('static/css/modules.css', os.path.join(BASE_DIR, 'static', 'css', 'modules.css')),
        'js_core': ('static/js/core.js', os.path.join(BASE_DIR, 'static', 'js', 'core.js')),
        'js_auth': ('static/js/auth.js', os.path.join(BASE_DIR, 'static', 'js', 'auth.js')),
        'js_audio': ('static/js/audio.js', os.path.join(BASE_DIR, 'static', 'js', 'audio.js')),
        'js_sections': ('static/js/sections.js', os.path.join(BASE_DIR, 'static', 'js', 'sections.js')),
        'js_admin': ('static/js/admin.js', os.path.join(BASE_DIR, 'static', 'js', 'admin.js')),
        'js_main': ('static/js/main.js', os.path.join(BASE_DIR, 'static', 'js', 'main.js')),
        'py': ('servidor.py', os.path.join(BASE_DIR, 'servidor.py')),
        'py_db': ('database.py', os.path.join(BASE_DIR, 'database.py')),
        'py_helpers': ('helpers.py', os.path.join(BASE_DIR, 'helpers.py')),
        'py_auth': ('routes/auth.py', os.path.join(BASE_DIR, 'routes', 'auth.py')),
        'py_audio': ('routes/audio.py', os.path.join(BASE_DIR, 'routes', 'audio.py')),
        'py_content': ('routes/content.py', os.path.join(BASE_DIR, 'routes', 'content.py')),
        'py_admin': ('routes/admin.py', os.path.join(BASE_DIR, 'routes', 'admin.py'))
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
        "User-Agent": "JoshiArchive-Admin"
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
