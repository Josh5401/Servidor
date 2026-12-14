const app = {
    currentUser: null,
    lastView: 'authView',
    tempAuth: null,
    usersCache: [],
    serverNow: Math.floor(Date.now() / 1000),
    pingTimer: null,
    usersRefreshTimer: null,

    init() { console.log("Logic System Beta 2.11 Online"); },

    photoUrl(foto, cacheBust = false) {
        if (!foto) return '/uploads/default.png';
        if (foto.startsWith('data:')) return foto;
        return `/uploads/${foto}${cacheBust ? '?t=' + Date.now() : ''}`;
    },

    regStep(n) {
        const steps = ['loginBox', 'regStep1', 'regStep2', 'regStep3', 'welcomeBox'];
        steps.forEach(s => document.getElementById(s).classList.add('hidden'));
        document.getElementById('regStep' + n)?.classList.remove('hidden');
    },

    checkStep1() {
        const ok = ['regNombre', 'regCorreo', 'regPass'].every(id => document.getElementById(id).value.trim() !== "");
        document.getElementById('btnNext1').disabled = !ok;
    },

    async finishReg() {
        const data = {
            nombre: document.getElementById('regNombre').value,
            correo: document.getElementById('regCorreo').value.trim().toLowerCase(),
            password: document.getElementById('regPass').value,
            user_unico: document.getElementById('regUser').value,
            fecha_nac: 'B2.11'
        };
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        }).then(r => r.json());

        if (res.status === 'success') {
            const foto = document.getElementById('regFoto').files[0];
            if (foto) {
                try { await this.uploadPhoto(foto, data.correo); }
                catch (e) { console.warn("Error subiendo foto:", e); }
            }
            document.getElementById('regStep3').classList.add('hidden');
            document.getElementById('welcomeBox').classList.remove('hidden');
            document.getElementById('welcomeMsg').innerText = data.nombre;
            this.tempAuth = { email: data.correo, pass: data.password };
        } else {
            alert("Error en registro: " + (res.message || "Intenta de nuevo"));
        }
    },

    async uploadPhoto(file, correo = null) {
        const formData = new FormData();
        formData.append('foto', file);
        formData.append('correo', correo || this.currentUser.correo);
        const res = await fetch('/api/upload_photo', { method: 'POST', body: formData }).then(r => r.json());
        if (res.status === 'success' && this.currentUser) {
            this.currentUser.foto = res.foto;
            const path = this.photoUrl(res.foto, true);
            document.getElementById('topIcon').src = path;
            document.getElementById('setFoto').src = path;
        }
        return res;
    },

    async login(isFromReg = false) {
        const email = isFromReg ? this.tempAuth.email : document.getElementById('email').value.trim().toLowerCase();
        const password = isFromReg ? this.tempAuth.pass : document.getElementById('pass').value;
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ email, password })
        }).then(r => r.json());

        if (res.status === 'success') {
            this.currentUser = { nombre: res.nombre, tipo: res.rango.toLowerCase(), foto: res.foto, correo: res.correo };
            await this.sync();
        } else { alert("Error de acceso"); }
    },

    async sendPing(isInit = false) {
        if (!this.currentUser) return;
        try {
            await fetch('/api/ping', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ correo: this.currentUser.correo, init: isInit })
            });
        } catch (e) {}
    },

    async startHeartbeat() {
        if (this.pingTimer) clearInterval(this.pingTimer);
        await this.sendPing(true);
        this.pingTimer = setInterval(() => this.sendPing(false), 60000);
    },

    async sync() {
        document.getElementById('topIcon').classList.remove('hidden');
        const path = this.photoUrl(this.currentUser.foto);
        document.getElementById('topIcon').src = path;
        document.getElementById('setFoto').src = path;
        document.getElementById('setNombre').innerText = this.currentUser.nombre;
        document.getElementById('setUserRank').innerText = this.currentUser.tipo.toUpperCase();
        document.getElementById('authView').classList.add('hidden');
        await this.startHeartbeat();
        if (this.currentUser.tipo === 'admin') {
            this.view('admin');
            this.loadCode();
        } else {
            this.view('userPanel');
            this.userTab('version');
        }
    },

    view(v) {
        if (v !== 'settings' && v !== 'back') {
            ['authView', 'adminView', 'userPanelView'].forEach(id => document.getElementById(id).classList.add('hidden'));
        }
        if (v === 'settings') document.getElementById('settingsView').classList.remove('hidden');
        else if (v === 'admin') { document.getElementById('adminView').classList.remove('hidden'); this.lastView = 'adminView'; }
        else if (v === 'userPanel') { document.getElementById('userPanelView').classList.remove('hidden'); this.lastView = 'userPanelView'; }
        else if (v === 'back') { document.getElementById('settingsView').classList.add('hidden'); document.getElementById(this.lastView).classList.remove('hidden'); }
    },

    userTab(tab) {
        const tabs = {
            version: { btn: 'navVersion', sec: 'userSecVersion' },
            notes: { btn: 'navNotes', sec: 'userSecNotes' },
            math: { btn: 'navMath', sec: 'userSecMath' }
        };
        Object.values(tabs).forEach(t => {
            document.getElementById(t.btn).classList.remove('active');
            document.getElementById(t.sec).classList.add('hidden');
        });
        document.getElementById(tabs[tab].btn).classList.add('active');
        document.getElementById(tabs[tab].sec).classList.remove('hidden');
        if (tab === 'notes') this.renderNotes();
    },

    getNotesKey() {
        return `logic_notes_${this.currentUser?.correo || 'guest'}`;
    },

    saveNote() {
        const title = document.getElementById('noteTitle').value.trim();
        const body = document.getElementById('noteBody').value.trim();
        if (!title && !body) return alert("Escribe un título o contenido para la nota.");

        const notes = JSON.parse(localStorage.getItem(this.getNotesKey()) || '[]');
        notes.unshift({
            id: Date.now(),
            title: title || 'Sin título',
            body,
            date: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
        });
        localStorage.setItem(this.getNotesKey(), JSON.stringify(notes));
        document.getElementById('noteTitle').value = '';
        document.getElementById('noteBody').value = '';
        this.renderNotes();
    },

    deleteNote(id) {
        const notes = JSON.parse(localStorage.getItem(this.getNotesKey()) || '[]').filter(n => n.id !== id);
        localStorage.setItem(this.getNotesKey(), JSON.stringify(notes));
        this.renderNotes();
    },

    escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    },

    isUserOnline(u) {
        if (this.currentUser && u.correo && u.correo.toLowerCase() === this.currentUser.correo.toLowerCase()) {
            return true;
        }
        const seen = parseInt(u.last_seen, 10);
        if (!seen) return false;
        return (this.serverNow - seen) <= 120;
    },

    formatLastSeen(lastSeenStr) {
        const seen = parseInt(lastSeenStr, 10);
        if (!seen) return 'Nunca conectado';
        const diff = Math.max(0, this.serverNow - seen);
        if (diff < 60) return 'Hace unos segundos';
        const mins = Math.floor(diff / 60);
        if (mins < 60) return `Hace ${mins} min`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `Hace ${hours} h ${mins % 60} min`;
        const d = new Date(seen * 1000);
        return d.toLocaleString('es-MX', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    },

    renderNotes() {
        const container = document.getElementById('notesList');
        const notes = JSON.parse(localStorage.getItem(this.getNotesKey()) || '[]');
        if (notes.length === 0) {
            container.innerHTML = '<p style="color:#777; font-family:monospace; grid-column:1/-1; text-align:center; padding:15px;">Aún no tienes notas guardadas.</p>';
            return;
        }
        container.innerHTML = notes.map(n => `
            <div class="note-card">
                <div>
                    <h4>${this.escapeHtml(n.title)}</h4>
                    <p style="margin-top:8px;">${this.escapeHtml(n.body)}</p>
                </div>
                <div class="note-footer">
                    <span>${n.date}</span>
                    <button class="btn-note-del" onclick="app.deleteNote(${n.id})">ELIMINAR</button>
                </div>
            </div>
        `).join('');
    },

    async loadCode() {
        const file = document.getElementById('fileSel').value;
        const editorBox = document.getElementById('codeEditorContainer');
        const usersBox = document.getElementById('usersListContainer');

        if (file === 'users') {
            editorBox.classList.add('hidden');
            usersBox.classList.remove('hidden');
            await this.loadUsers();
            if (this.usersRefreshTimer) clearInterval(this.usersRefreshTimer);
            this.usersRefreshTimer = setInterval(() => {
                if (document.getElementById('fileSel')?.value === 'users') {
                    this.loadUsers(true);
                }
            }, 25000);
            return;
        }

        if (this.usersRefreshTimer) {
            clearInterval(this.usersRefreshTimer);
            this.usersRefreshTimer = null;
        }
        usersBox.classList.add('hidden');
        editorBox.classList.remove('hidden');

        const res = await fetch('/api/admin/load_file', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ file })
        }).then(r => r.json());
        if (res.status === 'success') document.getElementById('editor').value = res.content;
    },

    async loadUsers(silent = false) {
        const tbody = document.getElementById('usersTableBody');
        if (!silent) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">Cargando usuarios...</td></tr>';
        }

        const res = await fetch('/api/admin/users', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ correo: this.currentUser?.correo || '' })
        }).then(r => r.json());

        if (res.status === 'success') {
            this.usersCache = res.users;
            this.serverNow = res.server_now || Math.floor(Date.now() / 1000);

            document.getElementById('statTotalUsers').innerText = res.users.length;
            document.getElementById('statTotalAdmins').innerText = res.users.filter(u => u.rango.toLowerCase() === 'admin').length;
            document.getElementById('statOnlineUsers').innerText = res.users.filter(u => this.isUserOnline(u)).length;

            const badge = document.getElementById('dbModeBadge');
            if (badge && res.db_mode) {
                badge.innerText = `DB: ${res.db_mode}`;
                badge.className = `db-badge ${res.db_mode.includes('TURSO') ? 'db-turso' : 'db-local'}`;
            }

            this.renderUsers();
        } else if (!silent) {
            tbody.innerHTML = `<tr><td colspan="9" style="color:red; text-align:center;">Error: ${res.message}</td></tr>`;
        }
    },

    renderUsers() {
        const tbody = document.getElementById('usersTableBody');
        const query = (document.getElementById('userSearchInput')?.value || '').trim().toLowerCase();

        const filtrados = this.usersCache.filter(u =>
            (u.nombre || '').toLowerCase().includes(query) ||
            (u.user_unico || '').toLowerCase().includes(query) ||
            (u.correo || '').toLowerCase().includes(query)
        );

        if (filtrados.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; color:#888;">No se encontraron usuarios</td></tr>';
            return;
        }

        tbody.innerHTML = filtrados.map(u => {
            const isAdmin = u.rango.toLowerCase() === 'admin';
            const isProtected = u.correo === 'avion18040@gmail.com' || (this.currentUser && u.correo === this.currentUser.correo);
            const online = this.isUserOnline(u);
            const activeMins = parseInt(u.active_minutes, 10) || 0;

            const statusHtml = online
                ? `<div class="status-box">
                        <div class="status-line" style="color:#00e676;"><span class="dot-online"></span> EN LÍNEA</div>
                        <div class="status-sub">${activeMins > 0 ? activeMins + ' min activo' : 'Recién conectado'}</div>
                   </div>`
                : `<div class="status-box">
                        <div class="status-line" style="color:#888;"><span class="dot-offline"></span> DESCONECTADO</div>
                        <div class="status-sub">Última vez: ${this.formatLastSeen(u.last_seen)}</div>
                   </div>`;

            const actionButtons = isProtected
                ? `<span style="color:#666; font-size:0.85rem;">CUENTA PROTEGIDA</span>`
                : `<div class="actions-cell">
                        <button class="btn-action ${isAdmin ? 'btn-demote' : 'btn-promote'}" onclick="app.changeRank(${u.id}, '${isAdmin ? 'User' : 'Admin'}')">
                            ${isAdmin ? 'QUITAR ADMIN' : 'DAR ADMIN'}
                        </button>
                        <button class="btn-action btn-delete" onclick="app.deleteUser(${u.id})">
                            ELIMINAR
                        </button>
                   </div>`;

            return `
                <tr>
                    <td>#${u.id}</td>
                    <td><img src="${this.photoUrl(u.foto)}" class="table-avatar"></td>
                    <td>${this.escapeHtml(u.nombre)}</td>
                    <td style="color:var(--blue-light);">@${this.escapeHtml(u.user_unico)}</td>
                    <td>${this.escapeHtml(u.correo)}</td>
                    <td><span class="badge-rank ${isAdmin ? 'badge-admin' : 'badge-user'}">${u.rango.toUpperCase()}</span></td>
                    <td>${statusHtml}</td>
                    <td>${this.escapeHtml(u.fecha_nac || 'G1.0')}</td>
                    <td>${actionButtons}</td>
                </tr>
            `;
        }).join('');
    },

    async changeRank(id, nuevoRango) {
        const accion = nuevoRango === 'Admin' ? 'dar acceso de ADMINISTRADOR a' : 'quitar acceso de administrador a';
        if (!confirm(`¿Seguro que deseas ${accion} este usuario?`)) return;

        const res = await fetch('/api/admin/toggle_rank', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ id, rango: nuevoRango })
        }).then(r => r.json());

        if (res.status === 'success') {
            await this.loadUsers();
        } else {
            alert("Error: " + (res.message || "No se pudo cambiar el rango"));
        }
    },

    async deleteUser(id) {
        const usuario = this.usersCache.find(u => u.id === id);
        const nombre = usuario ? usuario.nombre : `#${id}`;
        if (!confirm(`¿Eliminar permanentemente al usuario "${nombre}"? Esta acción no se puede deshacer.`)) return;

        const res = await fetch('/api/admin/delete_user', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ id })
        }).then(r => r.json());

        if (res.status === 'success') {
            await this.loadUsers();
        } else {
            alert("Error: " + (res.message || "No se pudo eliminar el usuario"));
        }
    },

    async save() {
        const file = document.getElementById('fileSel').value;
        if (file === 'users') return;
        const content = document.getElementById('editor').value;
        const res = await fetch('/api/admin/save_file', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ file, content })
        }).then(r => r.json());
        if (res.status === 'success') {
            alert(res.message || "Kernel Actualizado");
        } else {
            alert("Error al guardar: " + (res.message || "No se pudo guardar"));
        }
    },

    logic(val) {
        const disp = document.getElementById('logicDisplay');
        if (val === 'C') { disp.value = ''; document.getElementById('tableResult').innerHTML = ''; }
        else disp.value += val;
    },

    generateTable() {
        const expr = document.getElementById('logicDisplay').value;
        if (!expr) return;
        const vars = [...new Set(expr.match(/[A-Z]/g))].sort();
        const subExps = [...new Set([...(expr.match(/¬[A-Z]/g) || []), ...(expr.match(/[A-Z]\s*[∧∨]\s*[A-Z]/g) || []), expr])];
        
        let html = '<table style="width:100%; border-collapse:collapse; text-align:center;"><tr>';
        [...vars, ...subExps].forEach(h => html += `<th style="border:1px solid #333; padding:5px;">${h}</th>`);
        html += '</tr>';

        for (let i = 0; i < Math.pow(2, vars.length); i++) {
            let rowVals = {};
            html += '<tr>';
            vars.forEach((v, idx) => {
                rowVals[v] = !!(i & (1 << (vars.length - 1 - idx)));
                html += `<td style="border:1px solid #333; color:${rowVals[v]?'#0f0':'#f00'}">${rowVals[v]?'V':'F'}</td>`;
            });
            subExps.forEach(sub => {
                let ev = sub.replace(/∧/g, '&&').replace(/∨/g, '||').replace(/¬/g, '!').replace(/[A-Z]/g, m => rowVals[m]);
                let res = eval(ev);
                html += `<td style="border:1px solid #333; color:${res?'#0f0':'#f00'}">${res?'V':'F'}</td>`;
            });
            html += '</tr>';
        }
        document.getElementById('tableResult').innerHTML = html + '</table>';
    }
};

window.onload = () => app.init();
