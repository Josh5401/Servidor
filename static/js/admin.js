Object.assign(app, {
    /* --- PANEL DE ADMINISTRACIÓN --- */
    async loadCode() {
        const file = document.getElementById('fileSel').value;
        const editorBox = document.getElementById('codeEditorContainer');
        const usersBox = document.getElementById('usersListContainer');
        const audioBox = document.getElementById('adminAudioContainer');
        const driveBox = document.getElementById('adminDriveContainer');
        const aboutBox = document.getElementById('adminAboutContainer');
        const ytBox = document.getElementById('adminYoutubeContainer');
        const feedbackBox = document.getElementById('adminFeedbackContainer');

        editorBox.classList.add('hidden');
        usersBox.classList.add('hidden');
        audioBox.classList.add('hidden');
        driveBox?.classList.add('hidden');
        aboutBox?.classList.add('hidden');
        ytBox?.classList.add('hidden');
        feedbackBox?.classList.add('hidden');

        if (file !== 'users' && this.usersRefreshTimer) {
            clearInterval(this.usersRefreshTimer);
            this.usersRefreshTimer = null;
        }

        if (file === 'users') {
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

        if (file === 'audio') {
            audioBox.classList.remove('hidden');
            this.mountWorkspace('sharedAudioWorkspace', 'adminAudioContainer');
            await this.loadAudioWorkspace();
            return;
        }

        if (file === 'drive') {
            driveBox.classList.remove('hidden');
            this.mountWorkspace('sharedDriveWorkspace', 'adminDriveContainer');
            await this.loadDriveWorkspace();
            return;
        }

        if (file === 'about') {
            aboutBox.classList.remove('hidden');
            this.mountWorkspace('sharedAboutWorkspace', 'adminAboutContainer');
            this.updateSectionAccessUI();
            await this.loadAboutMe();
            return;
        }

        if (file === 'youtube') {
            ytBox.classList.remove('hidden');
            this.mountWorkspace('sharedYoutubeWorkspace', 'adminYoutubeContainer');
            await this.loadYoutubeFeed(false);
            return;
        }

        if (file === 'feedback') {
            feedbackBox.classList.remove('hidden');
            this.mountWorkspace('sharedFeedbackWorkspace', 'adminFeedbackContainer');
            this.updateSectionAccessUI();
            await this.loadFeedbackList();
            return;
        }

        editorBox.classList.remove('hidden');
        const res = await this.postJson('/api/admin/load_file', { file });
        if (res.status === 'success') document.getElementById('editor').value = res.content;
    },

    async loadUsers(silent = false) {
        const tbody = document.getElementById('usersTableBody');
        if (!silent) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">Cargando usuarios...</td></tr>';
        }

        const res = await this.postJson('/api/admin/users', { correo: this.currentUser?.correo || '' });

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
                    <td><img src="${this.photoUrl(u.foto)}" class="table-avatar" alt="Avatar"></td>
                    <td>${this.escapeHtml(u.nombre)}</td>
                    <td style="color:var(--accent-light);">@${this.escapeHtml(u.user_unico)}</td>
                    <td>${this.escapeHtml(u.correo)}</td>
                    <td><span class="badge-rank ${isAdmin ? 'badge-admin' : 'badge-user'}">${u.rango.toUpperCase()}</span></td>
                    <td>${statusHtml}</td>
                    <td>${this.escapeHtml(u.fecha_nac || 'OFICIAL 4.2')}${cumpleText}</td>
                    <td>${actionButtons}</td>
                </tr>
            `;
        }).join('');
    },

    async changeRank(id, nuevoRango) {
        const accion = nuevoRango === 'Admin' ? 'dar acceso de ADMINISTRADOR a' : 'quitar acceso de administrador a';
        if (!confirm(`¿Seguro que deseas ${accion} este usuario?`)) return;

        const res = await this.postJson('/api/admin/toggle_rank', { id, rango: nuevoRango });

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

        const res = await this.postJson('/api/admin/delete_user', { id });

        if (res.status === 'success') {
            await this.loadUsers();
        } else {
            alert("Error: " + (res.message || "No se pudo eliminar el usuario"));
        }
    },

    async save() {
        const file = document.getElementById('fileSel').value;
        if (['users', 'audio', 'drive', 'about', 'youtube', 'feedback'].includes(file)) return;
        const content = document.getElementById('editor').value;
        const res = await this.postJson('/api/admin/save_file', { file, content });
        if (res.status === 'success') {
            alert(res.message || "Kernel Actualizado");
        } else {
            alert("Error al guardar: " + (res.message || "No se pudo guardar"));
        }
    }
});
