const app = {
    currentUser: null,
    lastView: 'authView',
    tempAuth: null,
    usersCache: [],
    serverNow: Math.floor(Date.now() / 1000),
    pingTimer: null,
    usersRefreshTimer: null,
    pendingAvatarFile: null,

    init() { console.log("Logic System Beta 3.1 Online"); },

    photoUrl(foto, cacheBust = false) {
        if (!foto) return '/uploads/default.png';
        if (foto.startsWith('data:')) return foto;
        return `/uploads/${foto}${cacheBust ? '?t=' + Date.now() : ''}`;
    },

    compressImage(file, maxSize = 360, quality = 0.85) {
        return new Promise((resolve) => {
            if (!file || !file.type.startsWith('image/')) return resolve(file);
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let { width, height } = img;
                    if (width > maxSize || height > maxSize) {
                        if (width > height) {
                            height = Math.round((height * maxSize) / width);
                            width = maxSize;
                        } else {
                            width = Math.round((width * maxSize) / height);
                            height = maxSize;
                        }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    canvas.toBlob((blob) => {
                        if (!blob) return resolve(file);
                        resolve(new File([blob], 'image.jpg', { type: 'image/jpeg' }));
                    }, 'image/jpeg', quality);
                };
                img.onerror = () => resolve(file);
                img.src = e.target.result;
            };
            reader.onerror = () => resolve(file);
            reader.readAsDataURL(file);
        });
    },

    openReg() {
        const regBox = document.getElementById('regBox');
        if (!regBox) {
            alert("No se encontró el panel de registro en index.html.");
            return;
        }
        document.getElementById('loginBox')?.classList.add('hidden');
        document.getElementById('welcomeBox')?.classList.add('hidden');
        ['regNombre', 'regUser', 'regCorreo', 'regPass', 'regCumple', 'regFoto'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        const prev = document.getElementById('regFotoPreview');
        if (prev) prev.src = '/uploads/default.png';
        regBox.classList.remove('hidden');
    },

    closeReg() {
        document.getElementById('regBox')?.classList.add('hidden');
        document.getElementById('welcomeBox')?.classList.add('hidden');
        document.getElementById('loginBox')?.classList.remove('hidden');
    },

    regStep(n) {
        if (n === 1) this.openReg();
        else this.closeReg();
    },

    previewRegPhoto(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            document.getElementById('regFotoPreview').src = e.target.result;
        };
        reader.readAsDataURL(file);
    },

    async finishReg() {
        const nombre = document.getElementById('regNombre').value.trim();
        const apodo = document.getElementById('regUser').value.trim().replace(/^@+/, '');
        const correo = document.getElementById('regCorreo').value.trim().toLowerCase();
        const password = document.getElementById('regPass').value;
        const cumpleanos = document.getElementById('regCumple').value;

        if (!nombre) return alert("Por favor escribe tu nombre completo.");
        if (apodo.length < 3) return alert("El apodo debe tener al menos 3 caracteres.");
        if (!correo || !correo.includes('@')) return alert("Por favor escribe un correo válido.");
        if (!password) return alert("Por favor crea una contraseña.");

        const btn = document.getElementById('btnFinishReg');
        btn.disabled = true;
        btn.innerText = "CREANDO...";

        const data = {
            nombre,
            correo,
            password,
            user_unico: apodo,
            cumpleanos,
            fecha_nac: 'B3.1'
        };

        try {
            const response = await fetch('/api/register', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(data)
            });

            const raw = await response.text();
            let res = null;
            try {
                res = JSON.parse(raw);
            } catch (e) {
                alert(`Error del servidor (${response.status}) al crear usuario.`);
                return;
            }

            if (res.status === 'success') {
                const foto = document.getElementById('regFoto').files[0];
                if (foto) {
                    try { await this.uploadPhoto(foto, data.correo); }
                    catch (e) { console.warn("Error subiendo foto:", e); }
                }
                document.getElementById('regBox').classList.add('hidden');
                document.getElementById('welcomeBox').classList.remove('hidden');
                document.getElementById('welcomeMsg').innerText = data.nombre;
                this.tempAuth = { email: data.correo, pass: data.password };
            } else {
                alert("Error en registro: " + (res.message || "Intenta de nuevo"));
            }
        } catch (e) {
            alert("Sin conexión con el servidor: " + (e.message || ""));
        } finally {
            btn.disabled = false;
            btn.innerText = "CREAR CUENTA";
        }
    },

    async uploadPhoto(file, correo = null) {
        const optimizada = await this.compressImage(file);
        const formData = new FormData();
        formData.append('foto', optimizada);
        formData.append('correo', correo || this.currentUser.correo);
        const res = await fetch('/api/upload_photo', { method: 'POST', body: formData }).then(r => r.json());
        if (res.status === 'success' && this.currentUser) {
            this.currentUser.foto = res.foto;
            const path = this.photoUrl(res.foto, true);
            document.getElementById('topIcon').src = path;
            document.getElementById('setFoto').src = path;
            const editPrev = document.getElementById('editFotoPreview');
            if (editPrev) editPrev.src = path;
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
            this.currentUser = {
                nombre: res.nombre,
                tipo: res.rango.toLowerCase(),
                foto: res.foto,
                correo: res.correo,
                user_unico: res.user_unico || '',
                cumpleanos: res.cumpleanos || ''
            };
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

    formatBirthday(dateStr) {
        if (!dateStr) return 'Sin asignar';
        const parts = dateStr.split('-');
        if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
        return dateStr;
    },

    updateProfileUI() {
        if (!this.currentUser) return;
        const path = this.photoUrl(this.currentUser.foto);
        document.getElementById('topIcon').src = path;
        document.getElementById('setFoto').src = path;
        document.getElementById('setNombre').innerText = this.currentUser.nombre;
        document.getElementById('setApodo').innerText = this.currentUser.user_unico ? `@${this.currentUser.user_unico}` : '@usuario';
        document.getElementById('setCumple').innerText = `Cumpleaños: ${this.formatBirthday(this.currentUser.cumpleanos)}`;
        document.getElementById('setUserRank').innerText = this.currentUser.tipo.toUpperCase();
    },

    async sync() {
        document.getElementById('topIcon').classList.remove('hidden');
        this.updateProfileUI();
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
        if (v === 'settings') {
            this.closeEditProfile();
            this.updateProfileUI();
            document.getElementById('settingsView').classList.remove('hidden');
        } else if (v === 'admin') {
            document.getElementById('adminView').classList.remove('hidden');
            this.lastView = 'adminView';
        } else if (v === 'userPanel') {
            document.getElementById('userPanelView').classList.remove('hidden');
            this.lastView = 'userPanelView';
        } else if (v === 'back') {
            this.closeEditProfile();
            document.getElementById('settingsView').classList.add('hidden');
            document.getElementById(this.lastView).classList.remove('hidden');
        }
    },

    openEditProfile() {
        if (!this.currentUser) return;
        this.pendingAvatarFile = null;
        document.getElementById('editFotoInput').value = '';
        document.getElementById('editFotoPreview').src = this.photoUrl(this.currentUser.foto);
        document.getElementById('editNombre').value = this.currentUser.nombre || '';
        document.getElementById('editApodo').value = this.currentUser.user_unico || '';
        document.getElementById('editCumple').value = this.currentUser.cumpleanos || '';

        document.getElementById('settingsMainView').classList.add('hidden');
        document.getElementById('settingsEditView').classList.remove('hidden');
    },

    closeEditProfile() {
        this.pendingAvatarFile = null;
        document.getElementById('settingsEditView').classList.add('hidden');
        document.getElementById('settingsMainView').classList.remove('hidden');
    },

    previewEditPhoto(file) {
        if (!file) return;
        this.pendingAvatarFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            document.getElementById('editFotoPreview').src = e.target.result;
        };
        reader.readAsDataURL(file);
    },

    async saveProfile() {
        if (!this.currentUser) return;
        const nombre = document.getElementById('editNombre').value.trim();
        const apodo = document.getElementById('editApodo').value.trim().replace(/^@+/, '');
        const cumpleanos = document.getElementById('editCumple').value;

        if (!nombre) return alert("Por favor escribe tu nombre.");
        if (apodo.length < 3) return alert("El apodo debe tener al menos 3 caracteres.");

        const btn = document.getElementById('btnSaveProfile');
        btn.disabled = true;
        btn.innerText = "GUARDANDO...";

        try {
            const response = await fetch('/api/update_profile', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    correo: this.currentUser.correo,
                    nombre,
                    user_unico: apodo,
                    cumpleanos
                })
            });

            const raw = await response.text();
            let res = null;
            try {
                res = JSON.parse(raw);
            } catch (parseErr) {
                if (response.status === 404) {
                    alert("Falta actualizar servidor.py en GitHub (error 404).");
                } else {
                    alert(`Error del servidor (${response.status}). Revisa que servidor.py esté actualizado en GitHub.`);
                }
                return;
            }

            if (res.status !== 'success') {
                alert("Error: " + (res.message || "No se pudo actualizar el perfil"));
                return;
            }

            this.currentUser.nombre = res.user.nombre;
            this.currentUser.user_unico = res.user.user_unico;
            this.currentUser.cumpleanos = res.user.cumpleanos || '';

            if (this.pendingAvatarFile) {
                const up = await this.uploadPhoto(this.pendingAvatarFile, this.currentUser.correo);
                if (up.status !== 'success') {
                    alert("Datos guardados, pero hubo un error con la foto: " + (up.message || ""));
                }
            }

            this.updateProfileUI();
            this.closeEditProfile();

            if (this.currentUser.tipo === 'admin' && document.getElementById('fileSel')?.value === 'users') {
                await this.loadUsers(true);
            }

            alert("Perfil actualizado correctamente");
        } catch (e) {
            alert("Sin conexión con el servidor: " + (e.message || ""));
        } finally {
            btn.disabled = false;
            btn.innerText = "GUARDAR CAMBIOS";
        }
    },

    userTab(tab) {
        const tabs = {
            version: { btn: 'navVersion', sec: 'userSecVersion' },
            notes: { btn: 'navNotes', sec: 'userSecNotes' },
            images: { btn: 'navImages', sec: 'userSecImages' },
            math: { btn: 'navMath', sec: 'userSecMath' }
        };
        Object.values(tabs).forEach(t => {
            document.getElementById(t.btn).classList.remove('active');
            document.getElementById(t.sec).classList.add('hidden');
        });
        document.getElementById(tabs[tab].btn).classList.add('active');
        document.getElementById(tabs[tab].sec).classList.remove('hidden');
        if (tab === 'notes') this.renderNotes();
        if (tab === 'images') this.loadUserImages();
    },

    async loadUserImages() {
        const panel = document.getElementById('imagesGalleryPanel');
        if (!panel || !this.currentUser) return;
        panel.innerHTML = '<p class="images-empty-msg">Cargando imágenes...</p>';

        try {
            const res = await fetch('/api/user_images/list', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ correo: this.currentUser.correo })
            }).then(r => r.json());

            if (res.status !== 'success') {
                panel.innerHTML = `<p class="images-empty-msg" style="color:#ff6b6b;">Error: ${this.escapeHtml(res.message || 'No se pudieron cargar')}</p>`;
                return;
            }

            const images = res.images || [];
            if (images.length === 0) {
                panel.innerHTML = '<p class="images-empty-msg">Sube una imagen para poder verlo</p>';
                return;
            }

            panel.innerHTML = `<div class="images-grid">${images.map(img => {
                const src = this.photoUrl(img.imagen);
                const titulo = img.titulo ? this.escapeHtml(img.titulo) : 'Imagen subida';
                return `
                    <div class="image-card">
                        <img src="${src}" class="image-card-thumb" onclick="app.openLightbox('${img.id}')">
                        <div class="image-card-body">
                            <div class="image-card-title">${titulo}</div>
                            <div class="image-card-footer">
                                <span>${this.escapeHtml(img.created_at || '')}</span>
                                <button class="btn-note-del" onclick="app.deleteUserImage(${img.id})">ELIMINAR</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('')}</div>`;
            this._userImagesCache = images;
        } catch (e) {
            panel.innerHTML = '<p class="images-empty-msg">Sube una imagen para poder verlo</p>';
        }
    },

    async uploadGalleryImage(file) {
        if (!file || !this.currentUser) return;
        const btn = document.getElementById('btnUploadGalleryImg');
        const inputFile = document.getElementById('galleryImageInput');
        const inputTitle = document.getElementById('galleryImageTitle');

        btn.disabled = true;
        btn.innerText = "SUBIENDO...";

        try {
            const optimizada = await this.compressImage(file, 720, 0.85);
            const formData = new FormData();
            formData.append('foto', optimizada);
            formData.append('correo', this.currentUser.correo);
            formData.append('titulo', (inputTitle?.value || '').trim());

            const res = await fetch('/api/user_images/upload', {
                method: 'POST',
                body: formData
            }).then(r => r.json());

            if (res.status === 'success') {
                if (inputTitle) inputTitle.value = '';
                if (inputFile) inputFile.value = '';
                await this.loadUserImages();
            } else {
                alert("Error al subir imagen: " + (res.message || "Intenta de nuevo"));
            }
        } catch (e) {
            alert("Sin conexión al subir la imagen.");
        } finally {
            btn.disabled = false;
            btn.innerText = "SUBIR IMAGEN";
        }
    },

    async deleteUserImage(id) {
        if (!confirm("¿Eliminar esta imagen de tu galería?")) return;
        try {
            const res = await fetch('/api/user_images/delete', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ id, correo: this.currentUser.correo })
            }).then(r => r.json());

            if (res.status === 'success') {
                await this.loadUserImages();
            } else {
                alert("Error: " + (res.message || "No se pudo eliminar"));
            }
        } catch (e) {
            alert("Error de conexión al eliminar imagen.");
        }
    },

    openLightbox(id) {
        const item = (this._userImagesCache || []).find(i => String(i.id) === String(id));
        if (!item) return;
        document.getElementById('lightboxImg').src = this.photoUrl(item.imagen);
        document.getElementById('lightboxCaption').innerText = item.titulo || '';
        document.getElementById('imageLightbox').classList.remove('hidden');
    },

    closeLightbox() {
        document.getElementById('imageLightbox').classList.add('hidden');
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
            const cumpleText = u.cumpleanos ? `<div style="font-size:0.75rem; color:#888; margin-top:3px;">Cumple: ${this.escapeHtml(this.formatBirthday(u.cumpleanos))}</div>` : '';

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
                    <td>${this.escapeHtml(u.fecha_nac || 'B3.1')}${cumpleText}</td>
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
