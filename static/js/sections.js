Object.assign(app, {
    /* --- NAVEGACIÓN DEL PANEL DE USUARIO --- */
    userTab(tab) {
        const tabs = {
            version: { btn: 'navVersion', sec: 'userSecVersion' },
            about: { btn: 'navAbout', sec: 'userSecAbout' },
            socials: { btn: 'navSocials', sec: 'userSecSocials' },
            youtube: { btn: 'navYoutube', sec: 'userSecYoutube' },
            drive: { btn: 'navDrive', sec: 'userSecDrive' },
            notes: { btn: 'navNotes', sec: 'userSecNotes' },
            images: { btn: 'navImages', sec: 'userSecImages' },
            audio: { btn: 'navAudio', sec: 'userSecAudio' },
            feedback: { btn: 'navFeedback', sec: 'userSecFeedback' }
        };
        if (!tabs[tab]) tab = 'version';
        this.activeUserTab = tab;
        this.saveSessionState(false);

        Object.values(tabs).forEach(t => {
            document.getElementById(t.btn)?.classList.remove('active');
            document.getElementById(t.sec)?.classList.add('hidden');
        });
        document.getElementById(tabs[tab].btn)?.classList.add('active');
        document.getElementById(tabs[tab].sec)?.classList.remove('hidden');

        this.updateSectionAccessUI();

        if (tab === 'about') {
            this.mountWorkspace('sharedAboutWorkspace', 'userSecAbout');
            this.loadAboutMe();
        }
        if (tab === 'youtube') {
            this.mountWorkspace('sharedYoutubeWorkspace', 'userSecYoutube');
            this.loadYoutubeFeed(false);
        }
        if (tab === 'drive') {
            this.mountWorkspace('sharedDriveWorkspace', 'userSecDrive');
            this.loadDriveWorkspace();
        }
        if (tab === 'notes' && this.currentUser) this.renderNotes();
        if (tab === 'images' && this.currentUser) this.loadUserImages();
        if (tab === 'audio') {
            this.mountWorkspace('sharedAudioWorkspace', 'userSecAudio');
            this.loadAudioWorkspace();
        }
        if (tab === 'feedback') {
            this.mountWorkspace('sharedFeedbackWorkspace', 'userSecFeedback');
            this.loadFeedbackList();
        }
    },

    /* --- SOBRE MÍ (PÚBLICO EN LECTURA, EDITABLE POR ADMIN) --- */
    async loadAboutMe() {
        const box = document.getElementById('aboutMeContent');
        const textarea = document.getElementById('aboutAdminTextarea');
        try {
            const res = await this.postJson('/api/about/get', {});
            if (res.status === 'success') {
                this.aboutTextCache = res.content || '';
                if (box) box.textContent = this.aboutTextCache;
                if (textarea) textarea.value = this.aboutTextCache;
            }
        } catch (e) {}
    },

    async saveAboutMe() {
        if (!this.isAdmin()) return;
        const textarea = document.getElementById('aboutAdminTextarea');
        const btn = document.getElementById('btnSaveAbout');
        const content = textarea ? textarea.value : '';

        if (btn) { btn.disabled = true; btn.innerText = "GUARDANDO..."; }
        try {
            const res = await this.postJson('/api/about/save', {
                correo: this.currentUser.correo,
                content
            });
            if (res.status === 'success') {
                this.aboutTextCache = content;
                const box = document.getElementById('aboutMeContent');
                if (box) box.textContent = content;
                alert("Sección Sobre Mí actualizada.");
            } else {
                alert("Error: " + (res.message || "No se pudo guardar"));
            }
        } catch (e) {
            alert("Error de conexión al guardar Sobre Mí.");
        } finally {
            if (btn) { btn.disabled = false; btn.innerText = "GUARDAR SOBRE MÍ"; }
        }
    },

    /* --- MIS CANALES DE YOUTUBE (@korean-studio01 y @KoreanStudioClips) --- */
    async loadYoutubeFeed(force = false) {
        const container = document.getElementById('youtubeVideosContainer');
        if (!container) return;

        const allLoaded = this.youtubeChannels.every(ch => Array.isArray(this.youtubeVideosByChannel[ch.handle]));
        if (!force && allLoaded) {
            this.renderYoutubeChannelsBar();
            this.renderYoutubeVideos();
            return;
        }

        container.innerHTML = '<p class="images-empty-msg">Cargando últimos videos de @korean-studio01 y @KoreanStudioClips...</p>';

        await Promise.all(this.youtubeChannels.map(async (ch) => {
            try {
                const res = await this.postJson('/api/youtube_feed', { handle: ch.handle });
                if (res.status === 'success' && Array.isArray(res.videos)) {
                    this.youtubeVideosByChannel[ch.handle] = res.videos;
                    delete this.youtubeErrorsByChannel[ch.handle];
                } else {
                    if (!Array.isArray(this.youtubeVideosByChannel[ch.handle])) {
                        this.youtubeVideosByChannel[ch.handle] = [];
                    }
                    this.youtubeErrorsByChannel[ch.handle] = res.message || 'No se pudieron obtener los videos automáticamente.';
                }
            } catch (e) {
                if (!Array.isArray(this.youtubeVideosByChannel[ch.handle])) {
                    this.youtubeVideosByChannel[ch.handle] = [];
                }
                this.youtubeErrorsByChannel[ch.handle] = 'Sin conexión con el servidor de YouTube.';
            }
        }));

        this.renderYoutubeChannelsBar();
        this.renderYoutubeVideos();
    },

    selectYoutubeChannel(handle) {
        this.selectedYoutubeChannel = handle || 'all';
        this.renderYoutubeChannelsBar();
        this.renderYoutubeVideos();
    },

    renderYoutubeChannelsBar() {
        const bar = document.getElementById('youtubeChannelsBar');
        const badge = document.getElementById('youtubeCountBadge');
        if (!bar) return;

        const totalVideos = this.youtubeChannels.reduce((acc, ch) => {
            const list = this.youtubeVideosByChannel[ch.handle] || [];
            return acc + list.length;
        }, 0);

        if (badge) {
            badge.innerText = `${totalVideos} ${totalVideos === 1 ? 'video' : 'videos'}`;
        }

        const allActive = this.selectedYoutubeChannel === 'all' ? 'active' : '';
        let html = `
            <div class="folder-chip ${allActive}" style="${this.buildFolderColorVars('#ff3b3b')}" onclick="app.selectYoutubeChannel('all')">
                <span class="folder-dot" style="background:#ff3b3b; box-shadow:0 0 6px #ff3b3b;"></span>
                <span>TODOS LOS CANALES (${totalVideos})</span>
            </div>
        `;

        html += this.youtubeChannels.map(ch => {
            const count = (this.youtubeVideosByChannel[ch.handle] || []).length;
            const isSel = this.selectedYoutubeChannel === ch.handle;
            const color = this.escapeHtml(ch.color);
            return `
                <div class="folder-chip ${isSel ? 'active' : ''}" style="${this.buildFolderColorVars(ch.color)}" onclick="app.selectYoutubeChannel('${this.escapeHtml(ch.handle)}')">
                    <span class="folder-dot" style="background:${color}; box-shadow:0 0 6px ${color};"></span>
                    <span>${this.escapeHtml(ch.label)} (${count})</span>
                </div>
            `;
        }).join('');

        bar.innerHTML = html;
    },

    renderYoutubeVideos() {
        const container = document.getElementById('youtubeVideosContainer');
        if (!container) return;

        const visibleChannels = this.selectedYoutubeChannel === 'all'
            ? this.youtubeChannels
            : this.youtubeChannels.filter(ch => ch.handle === this.selectedYoutubeChannel);

        container.innerHTML = `<div class="yt-channel-groups">${visibleChannels.map(ch => {
            const videos = this.youtubeVideosByChannel[ch.handle] || [];
            const errMsg = this.youtubeErrorsByChannel[ch.handle] || '';
            const safeHandle = this.escapeHtml(ch.label);
            const safeUrl = this.escapeHtml(ch.url);
            const vars = this.buildFolderColorVars(ch.color);

            let bodyHtml = '';
            if (videos.length > 0) {
                bodyHtml = `<div class="yt-videos-grid">${videos.map(v => `
                    <a href="${this.escapeHtml(v.url)}" target="_blank" rel="noopener noreferrer" class="yt-video-card">
                        <div class="yt-thumb-wrap">
                            <img src="${this.escapeHtml(v.thumbnail)}" alt="Miniatura" loading="lazy">
                            <span class="yt-play-badge">${SVG_ICONS.playSm} VER EN YOUTUBE</span>
                        </div>
                        <div class="yt-card-body">
                            <div class="yt-card-title">${this.escapeHtml(v.title || 'Video sin título')}</div>
                            <div class="yt-card-date">${this.escapeHtml(v.published || '')}</div>
                        </div>
                    </a>
                `).join('')}</div>`;
            } else if (errMsg) {
                bodyHtml = `<p class="images-empty-msg">No se pudieron cargar los videos de ${safeHandle} (${this.escapeHtml(errMsg)}). <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#ff3b3b;">Ver canal en YouTube</a></p>`;
            } else {
                bodyHtml = `<p class="images-empty-msg">Aún no hay videos públicos recientes en ${safeHandle}. <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#ff3b3b;">Abrir canal</a></p>`;
            }

            return `
                <div class="yt-channel-group" style="${vars}">
                    <div class="yt-channel-header">
                        <div class="yt-channel-title-wrap">
                            <span class="yt-channel-handle-badge">${safeHandle}</span>
                            <span class="folder-group-count">${videos.length} ${videos.length === 1 ? 'video' : 'videos'}</span>
                        </div>
                        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="yt-channel-link">${SVG_ICONS.openInNewSm} ABRIR ${safeHandle.toUpperCase()}</a>
                    </div>
                    ${bodyHtml}
                </div>
            `;
        }).join('')}</div>`;
    },

    /* --- SECCIÓN GOOGLE DRIVE (SOLO ADMIN SUBE LINKS, ANIMADO POR COLOR DE CARPETA) --- */
    normalizeFolderKey(name) {
        return String(name || 'General').trim().toLowerCase();
    },

    getAutoFolderColor(folderName) {
        const key = this.normalizeFolderKey(folderName);
        if (!key) return DRIVE_FOLDER_PALETTE[0];
        let hash = 0;
        for (let i = 0; i < key.length; i++) {
            hash = ((hash << 5) - hash) + key.charCodeAt(i);
            hash |= 0;
        }
        return DRIVE_FOLDER_PALETTE[Math.abs(hash) % DRIVE_FOLDER_PALETTE.length];
    },

    getUniqueDriveFolders() {
        const map = new Map();
        this.driveLinksCache.forEach(item => {
            const rawName = (item.nombre_carpeta || 'General').trim() || 'General';
            const key = this.normalizeFolderKey(rawName);
            const color = this.normalizeHexColor(item.color_carpeta || this.getAutoFolderColor(rawName), '#00e676');
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    name: rawName,
                    color,
                    items: []
                });
            }
            map.get(key).items.push(item);
        });
        return Array.from(map.values());
    },

    async loadDriveWorkspace() {
        const addBtn = document.getElementById('btnAddDriveLink');
        if (addBtn) addBtn.classList.toggle('hidden', !this.isAdmin());

        await this.loadDriveLinks();
        this.renderDriveFoldersBar();
        this.renderDriveLinks();
    },

    async loadDriveLinks() {
        const container = document.getElementById('driveLinksContainer');
        if (container && this.driveLinksCache.length === 0) {
            container.innerHTML = '<p class="images-empty-msg">Cargando enlaces de Google Drive...</p>';
        }
        try {
            const res = await this.postJson('/api/drive_links/list', { correo: this.currentUser?.correo || '' });
            if (res.status === 'success') {
                this.driveLinksCache = res.links || [];
            }
        } catch (e) {}
    },

    renderDriveFoldersBar() {
        const bar = document.getElementById('driveFoldersBar');
        const badge = document.getElementById('driveCountBadge');
        if (!bar) return;

        const folders = this.getUniqueDriveFolders();
        if (this.selectedDriveFolderFilter !== 'all' && !folders.some(f => f.key === this.selectedDriveFolderFilter)) {
            this.selectedDriveFolderFilter = 'all';
        }

        const totalLinks = this.driveLinksCache.length;
        if (badge) badge.innerText = `${totalLinks} ${totalLinks === 1 ? 'enlace' : 'enlaces'}`;

        const allActive = this.selectedDriveFolderFilter === 'all' ? 'active' : '';
        let html = `
            <div class="folder-chip ${allActive}" style="${this.buildFolderColorVars('#00e676')}" onclick="app.selectDriveFolder('all')">
                <span class="folder-dot" style="background:#00e676;"></span>
                <span>TODAS LAS CARPETAS (${totalLinks})</span>
            </div>
        `;

        html += folders.map(f => {
            const isSel = this.selectedDriveFolderFilter === f.key;
            const color = this.escapeHtml(f.color);
            return `
                <div class="folder-chip ${isSel ? 'active' : ''}" style="${this.buildFolderColorVars(f.color)}" onclick="app.selectDriveFolder('${this.escapeHtml(f.key)}')">
                    <span class="folder-dot" style="background:${color}; box-shadow:0 0 6px ${color};"></span>
                    <span>${this.escapeHtml(f.name)} (${f.items.length})</span>
                </div>
            `;
        }).join('');

        bar.innerHTML = html;
    },

    selectDriveFolder(folderKey) {
        this.selectedDriveFolderFilter = folderKey;
        this.renderDriveFoldersBar();
        this.renderDriveLinks();
    },

    renderDriveLinks() {
        const container = document.getElementById('driveLinksContainer');
        if (!container) return;

        const adminMode = this.isAdmin();
        const folders = this.getUniqueDriveFolders();

        const visibleFolders = this.selectedDriveFolderFilter === 'all'
            ? folders
            : folders.filter(f => f.key === this.selectedDriveFolderFilter);

        if (visibleFolders.length === 0) {
            container.innerHTML = adminMode
                ? '<p class="images-empty-msg">Aún no hay enlaces de Google Drive. Presiona "AGREGAR LINK DE DRIVE" y asigna un nombre de carpeta.</p>'
                : '<p class="images-empty-msg">Aún no hay enlaces de Google Drive disponibles.</p>';
            return;
        }

        container.innerHTML = visibleFolders.map(group => {
            const color = this.escapeHtml(group.color);
            const vars = this.buildFolderColorVars(group.color);
            const cardsHtml = group.items.map(link => {
                const safeUrl = this.escapeHtml(link.url || '#');
                const descHtml = link.descripcion
                    ? `<div class="drive-link-desc">${this.escapeHtml(link.descripcion)}</div>`
                    : '';
                const adminBtns = adminMode ? `
                    <button type="button" class="btn-aud btn-aud-edit" onclick="app.openDriveLinkModal(${link.id})">${SVG_ICONS.editSm} EDITAR</button>
                    <button type="button" class="btn-aud btn-aud-del" onclick="app.deleteDriveLink(${link.id})">${SVG_ICONS.deleteSm} ELIMINAR</button>
                ` : '';

                return `
                    <div class="drive-link-card" style="${vars}">
                        <div class="drive-link-top">
                            <div class="drive-link-title">${this.escapeHtml(link.titulo || 'Enlace de Drive')}</div>
                            <span class="audio-folder-pill" style="color:${color}; border-color:${color}; background:rgba(128,128,160,0.08);">${this.escapeHtml(group.name)}</span>
                        </div>
                        ${descHtml}
                        <div class="drive-link-url" title="${safeUrl}">${safeUrl}</div>
                        <div class="drive-link-actions">
                            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="btn-drive-open" style="${vars}">${SVG_ICONS.openInNewSm} ABRIR EN DRIVE</a>
                            ${adminBtns}
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div class="folder-animated-group drive-folder-group" style="${vars}">
                    <div class="folder-group-header">
                        <div class="folder-group-title">
                            ${SVG_ICONS.folder}
                            <span>${this.escapeHtml(group.name)}</span>
                        </div>
                        <div class="folder-group-meta">
                            <span class="folder-group-count">
                                ${group.items.length} ${group.items.length === 1 ? 'enlace' : 'enlaces'}
                            </span>
                        </div>
                    </div>
                    <div class="drive-links-grid">${cardsHtml}</div>
                </div>
            `;
        }).join('');
    },

    populateDriveFolderSuggestions() {
        const datalist = document.getElementById('driveFolderSuggestions');
        if (!datalist) return;

        const names = new Set();
        this.getUniqueDriveFolders().forEach(f => names.add(f.name));
        this.audioFoldersCache.forEach(f => {
            if (f.nombre) names.add(f.nombre.trim());
        });

        datalist.innerHTML = Array.from(names)
            .map(n => `<option value="${this.escapeHtml(n)}"></option>`)
            .join('');
    },

    syncDriveFolderColorFromName(rawName) {
        const key = this.normalizeFolderKey(rawName);
        if (!key) return;
        const existingDrive = this.getUniqueDriveFolders().find(f => f.key === key);
        if (existingDrive && existingDrive.color) {
            this.pickDriveColor(existingDrive.color);
            return;
        }
        const existingAudio = this.audioFoldersCache.find(f => this.normalizeFolderKey(f.nombre) === key);
        if (existingAudio && existingAudio.color) {
            this.pickDriveColor(existingAudio.color);
            return;
        }
        this.pickDriveColor(this.getAutoFolderColor(rawName));
    },

    pickDriveColor(colorHex) {
        this.selectedDriveColor = this.normalizeHexColor(colorHex, '#00e676');
        const customInput = document.getElementById('driveColorCustom');
        if (customInput) {
            customInput.value = this.selectedDriveColor;
        }
        document.querySelectorAll('#driveColorSwatches .color-swatch').forEach(btn => {
            btn.classList.toggle('selected', btn.getAttribute('data-color')?.toLowerCase() === this.selectedDriveColor.toLowerCase());
        });
    },

    openDriveLinkModal(linkId = null) {
        if (!this.isAdmin()) return;
        this.populateDriveFolderSuggestions();

        const modal = document.getElementById('driveLinkModal');
        const titleEl = document.getElementById('driveLinkModalTitle');
        const btnSave = document.getElementById('btnSaveDriveLink');
        const idInput = document.getElementById('editDriveLinkId');
        const folderInput = document.getElementById('driveFolderNameInput');
        const linkTitleInput = document.getElementById('driveTitleInput');
        const urlInput = document.getElementById('driveUrlInput');
        const descInput = document.getElementById('driveDescInput');

        if (linkId) {
            const item = this.driveLinksCache.find(l => String(l.id) === String(linkId));
            if (!item) return;
            titleEl.innerText = "EDITAR LINK DE GOOGLE DRIVE";
            btnSave.innerText = "GUARDAR CAMBIOS";
            idInput.value = item.id;
            folderInput.value = item.nombre_carpeta || '';
            linkTitleInput.value = item.titulo || '';
            urlInput.value = item.url || '';
            descInput.value = item.descripcion || '';
            this.pickDriveColor(item.color_carpeta || this.getAutoFolderColor(item.nombre_carpeta));
        } else {
            titleEl.innerText = "AGREGAR LINK DE GOOGLE DRIVE";
            btnSave.innerText = "GUARDAR LINK";
            idInput.value = '';
            const activeGroup = this.selectedDriveFolderFilter !== 'all'
                ? this.getUniqueDriveFolders().find(f => f.key === this.selectedDriveFolderFilter)
                : null;
            folderInput.value = activeGroup ? activeGroup.name : '';
            linkTitleInput.value = '';
            urlInput.value = '';
            descInput.value = '';
            this.pickDriveColor(activeGroup ? activeGroup.color : '#00e676');
        }
        modal.classList.remove('hidden');
    },

    closeDriveLinkModal() {
        document.getElementById('driveLinkModal')?.classList.add('hidden');
    },

    async saveDriveLink() {
        if (!this.isAdmin()) return alert("Solo el administrador puede subir o editar enlaces de Google Drive.");
        const linkId = document.getElementById('editDriveLinkId').value;
        const nombreCarpeta = document.getElementById('driveFolderNameInput').value.trim();
        const titulo = document.getElementById('driveTitleInput').value.trim();
        let url = document.getElementById('driveUrlInput').value.trim();
        const descripcion = document.getElementById('driveDescInput').value.trim();

        if (!nombreCarpeta) return alert("Escribe el nombre de la carpeta para adaptar el enlace.");
        if (!titulo) return alert("Escribe un título para este enlace.");
        if (!url) return alert("Pega el enlace de Google Drive.");
        if (!/^https?:\/\//i.test(url)) {
            url = 'https://' + url;
        }

        const btn = document.getElementById('btnSaveDriveLink');
        btn.disabled = true;
        btn.innerText = "GUARDANDO...";

        const endpoint = linkId ? '/api/drive_links/update' : '/api/drive_links/create';
        try {
            const res = await this.postJson(endpoint, {
                id: linkId || undefined,
                correo: this.currentUser.correo,
                nombre_carpeta: nombreCarpeta,
                color_carpeta: this.selectedDriveColor,
                titulo,
                url,
                descripcion
            });

            if (res.status === 'success') {
                this.closeDriveLinkModal();
                await this.loadDriveWorkspace();
            } else {
                alert("Error: " + (res.message || "No se pudo guardar el enlace"));
            }
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        } finally {
            btn.disabled = false;
            btn.innerText = linkId ? "GUARDAR CAMBIOS" : "GUARDAR LINK";
        }
    },

    async deleteDriveLink(linkId) {
        if (!this.isAdmin()) return alert("Solo el administrador puede eliminar enlaces de Google Drive.");
        if (!confirm("¿Eliminar este enlace de Google Drive?")) return;

        try {
            const res = await this.postJson('/api/drive_links/delete', {
                id: linkId,
                correo: this.currentUser.correo
            });
            if (res.status === 'success') {
                await this.loadDriveWorkspace();
            } else {
                alert("Error: " + (res.message || "No se pudo eliminar"));
            }
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        }
    },

    /* --- COMENTARIOS Y SUGERENCIAS (INVITADOS LEEN, USUARIOS PUBLICAN, ADMIN RESPONDE) --- */
    async loadFeedbackList() {
        const container = document.getElementById('feedbackListContainer');
        if (container && this.feedbackCache.length === 0) {
            container.innerHTML = '<p class="images-empty-msg">Cargando comentarios y sugerencias...</p>';
        }
        try {
            const res = await this.postJson('/api/feedback/list', { correo: this.currentUser?.correo || '' });
            if (res.status === 'success') {
                this.feedbackCache = res.items || [];
                this.renderFeedbackList();
            }
        } catch (e) {}
    },

    async submitFeedback() {
        if (!this.currentUser) {
            this.view('settings');
            return;
        }
        const categoria = document.getElementById('feedbackCategory')?.value || 'Sugerencia';
        const mensaje = (document.getElementById('feedbackMessageInput')?.value || '').trim();
        if (!mensaje) return alert("Escribe un comentario o sugerencia antes de publicar.");

        const btn = document.getElementById('btnSendFeedback');
        btn.disabled = true;
        btn.innerText = "PUBLICANDO...";

        try {
            const res = await this.postJson('/api/feedback/create', {
                correo: this.currentUser.correo,
                categoria,
                mensaje
            });
            if (res.status === 'success') {
                document.getElementById('feedbackMessageInput').value = '';
                await this.loadFeedbackList();
            } else {
                alert("Error: " + (res.message || "No se pudo publicar"));
            }
        } catch (e) {
            alert("Error de conexión al publicar.");
        } finally {
            btn.disabled = false;
            btn.innerText = "PUBLICAR COMENTARIO";
        }
    },

    async replyFeedbackItem(id) {
        if (!this.isAdmin()) return;
        const input = document.getElementById(`adminReplyInput_${id}`);
        const respuesta = (input?.value || '').trim();
        if (!respuesta) return alert("Escribe una respuesta para este comentario.");

        try {
            const res = await this.postJson('/api/feedback/reply', {
                id,
                correo: this.currentUser.correo,
                admin_respuesta: respuesta
            });
            if (res.status === 'success') {
                await this.loadFeedbackList();
            } else {
                alert("Error: " + (res.message || "No se pudo responder"));
            }
        } catch (e) {
            alert("Error de conexión al guardar respuesta.");
        }
    },

    async deleteFeedbackItem(id) {
        if (!confirm("¿Eliminar este comentario?")) return;
        try {
            const res = await this.postJson('/api/feedback/delete', {
                id,
                correo: this.currentUser.correo
            });
            if (res.status === 'success') {
                await this.loadFeedbackList();
            } else {
                alert("Error: " + (res.message || "No se pudo eliminar"));
            }
        } catch (e) {
            alert("Error de conexión al eliminar.");
        }
    },

    renderFeedbackList() {
        const container = document.getElementById('feedbackListContainer');
        if (!container) return;

        if (this.feedbackCache.length === 0) {
            container.innerHTML = '<p class="images-empty-msg">Aún no hay comentarios ni sugerencias. ¡Sé el primero en escribir!</p>';
            return;
        }

        const adminMode = this.isAdmin();

        container.innerHTML = this.feedbackCache.map(item => {
            const isSug = String(item.categoria || '').toLowerCase() === 'sugerencia';
            const pillClass = isSug ? 'pill-sugerencia' : 'pill-comentario';
            const canDelete = adminMode || (this.currentUser && String(item.correo).toLowerCase() === String(this.currentUser.correo).toLowerCase());

            const replyDisplay = item.admin_respuesta ? `
                <div class="admin-reply-box">
                    <div class="admin-reply-label">RESPUESTA DEL ADMINISTRADOR ${item.replied_at ? `• ${this.escapeHtml(item.replied_at)}` : ''}</div>
                    <div class="admin-reply-text">${this.escapeHtml(item.admin_respuesta)}</div>
                </div>
            ` : '';

            const adminReplyEditor = adminMode ? `
                <div class="admin-reply-editor">
                    <input type="text" id="adminReplyInput_${item.id}" class="admin-reply-input" placeholder="Responder individualmente a este comentario..." value="${this.escapeHtml(item.admin_respuesta || '')}">
                    <button type="button" class="btn-aud btn-aud-play" onclick="app.replyFeedbackItem(${item.id})">${item.admin_respuesta ? 'ACTUALIZAR RESPUESTA' : 'RESPONDER'}</button>
                </div>
            ` : '';

            const delBtn = canDelete
                ? `<button type="button" class="btn-note-del" onclick="app.deleteFeedbackItem(${item.id})">ELIMINAR</button>`
                : '';

            return `
                <div class="feedback-card">
                    <div class="feedback-header">
                        <div class="feedback-author">
                            <img src="${this.photoUrl(item.foto)}" class="feedback-avatar" alt="Avatar">
                            <div>
                                <div class="feedback-author-name">${this.escapeHtml(item.nombre || 'Usuario')} <span style="color:var(--accent-light); font-family:var(--font-mono); font-size:0.8rem;">${item.user_unico ? '@' + this.escapeHtml(item.user_unico) : ''}</span></div>
                                <div class="feedback-author-sub">${this.escapeHtml(item.created_at || '')}</div>
                            </div>
                        </div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span class="feedback-type-pill ${pillClass}">${this.escapeHtml(item.categoria || 'Comentario').toUpperCase()}</span>
                            ${delBtn}
                        </div>
                    </div>
                    <div class="feedback-msg">${this.escapeHtml(item.mensaje)}</div>
                    ${replyDisplay}
                    ${adminReplyEditor}
                </div>
            `;
        }).join('');
    },


    /* --- IMÁGENES SUBIDAS --- */
    async loadUserImages() {
        const panel = document.getElementById('imagesGalleryPanel');
        if (!panel || !this.currentUser) return;
        panel.innerHTML = '<p class="images-empty-msg">Cargando imágenes...</p>';

        try {
            const res = await this.postJson('/api/user_images/list', { correo: this.currentUser.correo });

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
                        <img src="${src}" class="image-card-thumb" alt="Imagen" onclick="app.openLightbox('${img.id}')">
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
            const res = await this.postJson('/api/user_images/delete', {
                id,
                correo: this.currentUser.correo
            });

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

    /* --- NOTAS (REQUIERE INICIAR SESIÓN) --- */
    getNotesKey() {
        return `logic_notes_${this.currentUser?.correo || 'guest'}`;
    },

    saveNote() {
        if (!this.currentUser) {
            this.showSessionNotice("Inicia sesión o regístrate desde tu Perfil para crear y guardar tus notas.");
            this.view('settings');
            return;
        }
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
        if (!this.currentUser) {
            this.view('settings');
            return;
        }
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
        return (this.serverNow - seen) <= 600;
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
        if (!container || !this.currentUser) return;
        const notes = JSON.parse(localStorage.getItem(this.getNotesKey()) || '[]');
        if (notes.length === 0) {
            container.innerHTML = '<p style="color:var(--text-muted); font-family:var(--font-mono); grid-column:1/-1; text-align:center; padding:15px;">Aún no tienes notas guardadas.</p>';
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
});
