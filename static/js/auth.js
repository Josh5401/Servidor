Object.assign(app, {
    /* --- MODO INVITADO POR DEFECTO EN INICIO --- */
    async enterGuestMode() {
        this.currentUser = null;
        this.updateProfileUI();
        this.updateSectionAccessUI();
        document.getElementById('adminView')?.classList.add('hidden');
        document.getElementById('userPanelView')?.classList.remove('hidden');
        this.lastView = 'userPanelView';
        this.userTab(this.activeUserTab || 'version');
    },

    updateSectionAccessUI() {
        const isLogged = Boolean(this.currentUser);
        const adminMode = this.isAdmin();

        document.getElementById('notesGuestLock')?.classList.toggle('hidden', isLogged);
        document.getElementById('notesUserWorkspace')?.classList.toggle('hidden', !isLogged);

        document.getElementById('imagesGuestLock')?.classList.toggle('hidden', isLogged);
        document.getElementById('imagesUserWorkspace')?.classList.toggle('hidden', !isLogged);

        document.getElementById('feedbackGuestPrompt')?.classList.toggle('hidden', isLogged);
        document.getElementById('feedbackAuthForm')?.classList.toggle('hidden', !isLogged);

        document.getElementById('aboutAdminEditorBox')?.classList.toggle('hidden', !adminMode);
        document.getElementById('audioAdminTopActions')?.classList.toggle('hidden', !adminMode);
        document.getElementById('btnAddDriveLink')?.classList.toggle('hidden', !adminMode);

        if (this.userAudiosCache.length > 0) {
            this.renderAudioFolders();
            this.renderUserAudios();
        }
        if (this.driveLinksCache.length > 0) {
            this.renderDriveFoldersBar();
            this.renderDriveLinks();
        }
    },

    /* --- PERSISTENCIA DE SESIÓN Y CIERRE POR 10 MIN DE INACTIVIDAD --- */
    saveSessionState(touchNow = true) {
        if (!this.currentUser) return;
        const prev = this.readSessionState();
        const payload = {
            user: this.currentUser,
            lastView: this.lastView,
            activeUserTab: this.activeUserTab,
            lastActivity: touchNow ? Date.now() : (prev?.lastActivity || Date.now())
        };
        try {
            localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
        } catch (e) {}
    },

    readSessionState() {
        try {
            const raw = localStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    },

    clearSessionState() {
        try {
            localStorage.removeItem(SESSION_KEY);
        } catch (e) {}
    },

    recordUserActivity() {
        if (!this.currentUser) return;
        const now = Date.now();
        if (now - this.lastActivityWrite < 2500) return;
        this.lastActivityWrite = now;
        this.saveSessionState(true);
    },

    bindActivityListeners() {
        ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'].forEach(evt => {
            window.addEventListener(evt, () => this.recordUserActivity(), { passive: true });
        });
    },

    startInactivityWatcher() {
        if (this.inactivityTimer) clearInterval(this.inactivityTimer);
        this.inactivityTimer = setInterval(() => {
            if (!this.currentUser) return;
            const state = this.readSessionState();
            const lastAct = state?.lastActivity || this.lastActivityWrite || Date.now();
            if ((Date.now() - lastAct) >= INACTIVITY_LIMIT_MS) {
                this.logout('inactivity');
            }
        }, 5000);
    },

    async restoreSessionIfValid() {
        const state = this.readSessionState();
        if (!state || !state.user) return false;

        const elapsed = Date.now() - (state.lastActivity || 0);
        if (elapsed >= INACTIVITY_LIMIT_MS) {
            this.clearSessionState();
            this.showSessionNotice("La sesión anterior se cerró automáticamente por 10 minutos de inactividad.");
            return false;
        }

        this.currentUser = state.user;
        this.activeUserTab = state.activeUserTab || 'version';
        this.lastActivityWrite = Date.now();
        this.saveSessionState(true);
        await this.sync(true);
        return true;
    },

    showSessionNotice(msg) {
        const box = document.getElementById('sessionNotice');
        if (!box) return;
        if (!msg) {
            box.classList.add('hidden');
            box.innerText = '';
            return;
        }
        box.innerText = msg;
        box.classList.remove('hidden');
    },

    async logout(reason = 'manual') {
        this.clearSessionState();
        this.currentUser = null;
        this.currentPlayingAudio = null;
        if (this.pingTimer) clearInterval(this.pingTimer);
        if (this.usersRefreshTimer) clearInterval(this.usersRefreshTimer);
        if (this.inactivityTimer) clearInterval(this.inactivityTimer);

        ['avatarCropperModal', 'imageLightbox', 'folderModal', 'audioModal', 'driveLinkModal'].forEach(id => {
            document.getElementById(id)?.classList.add('hidden');
        });

        this.resetChangePasswordUI();
        this.closeReg();
        await this.enterGuestMode();

        if (reason === 'inactivity') {
            this.showSessionNotice("Tu sesión se cerró por 10 minutos de inactividad. Ahora estás en modo invitado.");
            this.view('settings');
        } else {
            this.showSessionNotice("");
            document.getElementById('settingsView')?.classList.add('hidden');
        }
    },

    /* --- UTILIDADES DE IMAGEN Y EDITOR INTERACTIVO DE AVATAR --- */
    photoUrl(foto, cacheBust = false) {
        if (!foto) return '/uploads/default.png';
        if (foto.startsWith('data:') || foto.startsWith('blob:') || foto.startsWith('http://') || foto.startsWith('https://')) {
            return foto;
        }
        return `/uploads/${foto}${cacheBust ? '?t=' + Date.now() : ''}`;
    },

    compressImage(fileOrBlob, maxSize = 420, quality = 0.88) {
        return new Promise((resolve) => {
            if (!fileOrBlob) return resolve(null);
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
                        if (!blob) return resolve(fileOrBlob);
                        resolve(new File([blob], 'image.jpg', { type: 'image/jpeg' }));
                    }, 'image/jpeg', quality);
                };
                img.onerror = () => resolve(fileOrBlob);
                img.src = e.target.result;
            };
            reader.onerror = () => resolve(fileOrBlob);
            reader.readAsDataURL(fileOrBlob);
        });
    },

    blobToDataUrl(blob) {
        return new Promise((resolve) => {
            if (!blob) return resolve('');
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result || '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
        });
    },

    handleAvatarSelect(file, mode) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            if (mode === 'reg') this.regRawDataUrl = dataUrl;
            else this.editRawDataUrl = dataUrl;
            this.openAvatarCropper(dataUrl, mode);
        };
        reader.readAsDataURL(file);
    },

    reopenCropper(mode) {
        if (mode === 'reg') {
            const src = this.regRawDataUrl || document.getElementById('regFotoPreview')?.src;
            if (src) this.openAvatarCropper(src, 'reg');
        } else {
            const src = this.editRawDataUrl || document.getElementById('editFotoPreview')?.src;
            if (src) this.openAvatarCropper(src, 'edit');
        }
    },

    openAvatarCropper(srcUrl, mode) {
        const modal = document.getElementById('avatarCropperModal');
        const imgEl = document.getElementById('cropperImg');
        if (!modal || !imgEl) return;

        this.cropState.mode = mode;
        this.cropState.srcUrl = srcUrl;
        this.cropState.x = 0;
        this.cropState.y = 0;

        const loader = new Image();
        loader.crossOrigin = 'anonymous';
        loader.onload = () => {
            this.cropState.imgObj = loader;
            const stageSize = document.getElementById('cropperStage')?.clientWidth || 270;
            const minSide = Math.min(loader.naturalWidth || 270, loader.naturalHeight || 270);
            const initialZoom = stageSize / minSide;
            this.cropState.zoom = Math.max(0.4, Math.min(3.5, initialZoom));

            const slider = document.getElementById('cropZoomSlider');
            if (slider) slider.value = this.cropState.zoom.toFixed(2);

            imgEl.src = srcUrl;
            this.updateCropperTransform();
            modal.classList.remove('hidden');
        };
        loader.src = srcUrl;
    },

    closeAvatarCropper() {
        document.getElementById('avatarCropperModal')?.classList.add('hidden');
    },

    resetCropTransform() {
        const loader = this.cropState.imgObj;
        const stageSize = document.getElementById('cropperStage')?.clientWidth || 270;
        if (loader) {
            const minSide = Math.min(loader.naturalWidth || stageSize, loader.naturalHeight || stageSize);
            this.cropState.zoom = Math.max(0.4, Math.min(3.5, stageSize / minSide));
        } else {
            this.cropState.zoom = 1;
        }
        this.cropState.x = 0;
        this.cropState.y = 0;
        const slider = document.getElementById('cropZoomSlider');
        if (slider) slider.value = this.cropState.zoom.toFixed(2);
        this.updateCropperTransform();
    },

    setCropZoom(val) {
        this.cropState.zoom = Math.max(0.4, Math.min(3.5, parseFloat(val) || 1));
        this.updateCropperTransform();
    },

    stepCropZoom(delta) {
        const next = Math.max(0.4, Math.min(3.5, this.cropState.zoom + delta));
        this.cropState.zoom = next;
        const slider = document.getElementById('cropZoomSlider');
        if (slider) slider.value = next.toFixed(2);
        this.updateCropperTransform();
    },

    updateCropperTransform() {
        const imgEl = document.getElementById('cropperImg');
        if (!imgEl) return;
        const { x, y, zoom } = this.cropState;
        imgEl.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${zoom})`;
    },

    bindCropperEvents() {
        const stage = document.getElementById('cropperStage');
        if (!stage) return;

        stage.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.cropState.dragging = true;
            this.cropState.startX = e.clientX - this.cropState.x;
            this.cropState.startY = e.clientY - this.cropState.y;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.cropState.dragging) return;
            this.cropState.x = e.clientX - this.cropState.startX;
            this.cropState.y = e.clientY - this.cropState.startY;
            this.updateCropperTransform();
        });

        window.addEventListener('mouseup', () => {
            this.cropState.dragging = false;
        });

        stage.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            this.stepCropZoom(delta);
        }, { passive: false });

        stage.addEventListener('touchstart', (e) => {
            if (e.touches.length === 1) {
                this.cropState.dragging = true;
                this.cropState.startX = e.touches[0].clientX - this.cropState.x;
                this.cropState.startY = e.touches[0].clientY - this.cropState.y;
            } else if (e.touches.length === 2) {
                this.cropState.dragging = false;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                this.cropState.pinchStartDist = Math.hypot(dx, dy);
                this.cropState.pinchStartZoom = this.cropState.zoom;
            }
        }, { passive: true });

        stage.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (e.touches.length === 1 && this.cropState.dragging) {
                this.cropState.x = e.touches[0].clientX - this.cropState.startX;
                this.cropState.y = e.touches[0].clientY - this.cropState.startY;
                this.updateCropperTransform();
            } else if (e.touches.length === 2 && this.cropState.pinchStartDist > 0) {
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const scaleFactor = dist / this.cropState.pinchStartDist;
                this.setCropZoom(this.cropState.pinchStartZoom * scaleFactor);
                const slider = document.getElementById('cropZoomSlider');
                if (slider) slider.value = this.cropState.zoom.toFixed(2);
            }
        }, { passive: false });

        stage.addEventListener('touchend', () => {
            this.cropState.dragging = false;
            this.cropState.pinchStartDist = 0;
        });
    },

    applyAvatarCrop() {
        const img = this.cropState.imgObj;
        const stage = document.getElementById('cropperStage');
        if (!img || !stage) return;

        const stageSize = stage.clientWidth || 270;
        const outputSize = 360;
        const ratio = outputSize / stageSize;

        const canvas = document.createElement('canvas');
        canvas.width = outputSize;
        canvas.height = outputSize;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, outputSize, outputSize);

        ctx.save();
        ctx.translate(outputSize / 2 + this.cropState.x * ratio, outputSize / 2 + this.cropState.y * ratio);
        ctx.scale(this.cropState.zoom * ratio, this.cropState.zoom * ratio);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        ctx.restore();

        const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        canvas.toBlob((blob) => {
            if (!blob) return;
            const croppedFile = new File([blob], 'avatar_cropped.jpg', { type: 'image/jpeg' });
            if (this.cropState.mode === 'reg') {
                this.pendingRegAvatarFile = croppedFile;
                const prev = document.getElementById('regFotoPreview');
                if (prev) prev.src = croppedDataUrl;
                document.getElementById('btnRecropReg')?.classList.remove('hidden');
            } else {
                this.pendingAvatarFile = croppedFile;
                const prev = document.getElementById('editFotoPreview');
                if (prev) prev.src = croppedDataUrl;
            }
            this.closeAvatarCropper();
        }, 'image/jpeg', 0.88);
    },

    /* --- REGISTRO DENTRO DE PERFIL --- */
    openReg() {
        const regBox = document.getElementById('regBox');
        if (!regBox) return;
        this.showSessionNotice("");
        this.pendingRegAvatarFile = null;
        this.regRawDataUrl = null;
        document.getElementById('loginBox')?.classList.add('hidden');
        document.getElementById('welcomeBox')?.classList.add('hidden');
        document.getElementById('btnRecropReg')?.classList.add('hidden');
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
            fecha_nac: 'OFICIAL 4.2'
        };

        try {
            const res = await this.postJson('/api/register', data);
            if (res.status === 'success') {
                const fotoParaSubir = this.pendingRegAvatarFile || document.getElementById('regFoto').files[0];
                if (fotoParaSubir) {
                    try { await this.uploadPhoto(fotoParaSubir, data.correo, Boolean(this.pendingRegAvatarFile)); }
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
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        } finally {
            btn.disabled = false;
            btn.innerText = "CREAR CUENTA";
        }
    },

    async uploadPhoto(file, correo = null, alreadyCropped = false) {
        const optimizada = alreadyCropped ? file : await this.compressImage(file, 360, 0.88);
        const formData = new FormData();
        formData.append('foto', optimizada);
        formData.append('correo', correo || this.currentUser.correo);
        const res = await fetch('/api/upload_photo', { method: 'POST', body: formData }).then(r => r.json());
        if (res.status === 'success' && this.currentUser) {
            this.currentUser.foto = res.foto;
            this.saveSessionState(true);
            const path = this.photoUrl(res.foto, true);
            document.getElementById('topIcon').src = path;
            document.getElementById('setFoto').src = path;
            const editPrev = document.getElementById('editFotoPreview');
            if (editPrev) editPrev.src = path;
        }
        return res;
    },

    /* --- INICIO DE SESIÓN DESDE PERFIL Y SINCRONIZACIÓN --- */
    async login(isFromReg = false) {
        const email = isFromReg ? this.tempAuth.email : document.getElementById('email').value.trim().toLowerCase();
        const password = isFromReg ? this.tempAuth.pass : document.getElementById('pass').value;
        if (!email || !password) return alert("Escribe tu correo y contraseña.");

        const res = await fetch('/api/login', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ email, password })
        }).then(r => r.json());

        if (res.status === 'success') {
            this.showSessionNotice("");
            this.currentUser = {
                nombre: res.nombre,
                tipo: res.rango.toLowerCase(),
                foto: res.foto,
                correo: res.correo,
                user_unico: res.user_unico || '',
                cumpleanos: res.cumpleanos || ''
            };
            this.lastActivityWrite = Date.now();
            this.saveSessionState(true);
            document.getElementById('settingsView')?.classList.add('hidden');
            await this.sync(false);
        } else {
            alert("Error de acceso: verifica tu correo o contraseña.");
        }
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
        const isLogged = Boolean(this.currentUser);
        const guestBox = document.getElementById('guestAuthSection');
        const loggedBox = document.getElementById('loggedProfileActions');
        const cumpleEl = document.getElementById('setCumple');
        const rolePill = document.getElementById('sidebarRolePill');
        const switchAdminBtn = document.getElementById('btnSwitchAdminView');

        if (!isLogged) {
            document.getElementById('topIcon').src = '/uploads/default.png';
            document.getElementById('cornerUserName').innerText = 'INVITADO';
            document.getElementById('cornerUserSub').innerText = 'PERFIL / ENTRAR';

            document.getElementById('setFoto').src = '/uploads/default.png';
            document.getElementById('setNombre').innerText = 'Invitado';
            document.getElementById('setApodo').innerText = '@invitado • Modo lectura';
            document.getElementById('setUserRank').innerText = 'MODO INVITADO';
            if (cumpleEl) cumpleEl.classList.add('hidden');
            if (rolePill) rolePill.innerText = 'INVITADO';

            guestBox?.classList.remove('hidden');
            loggedBox?.classList.add('hidden');
            switchAdminBtn?.classList.add('hidden');
            return;
        }

        const path = this.photoUrl(this.currentUser.foto);
        document.getElementById('topIcon').src = path;
        document.getElementById('cornerUserName').innerText = this.currentUser.nombre;
        document.getElementById('cornerUserSub').innerText = this.currentUser.user_unico ? `@${this.currentUser.user_unico}` : this.currentUser.tipo.toUpperCase();

        document.getElementById('setFoto').src = path;
        document.getElementById('setNombre').innerText = this.currentUser.nombre;
        document.getElementById('setApodo').innerText = this.currentUser.user_unico ? `@${this.currentUser.user_unico}` : '@usuario';
        if (cumpleEl) {
            cumpleEl.innerText = `Cumpleaños: ${this.formatBirthday(this.currentUser.cumpleanos)}`;
            cumpleEl.classList.remove('hidden');
        }
        document.getElementById('setUserRank').innerText = this.currentUser.tipo.toUpperCase();
        if (rolePill) rolePill.innerText = this.isAdmin() ? 'ADMIN' : 'USUARIO';

        guestBox?.classList.add('hidden');
        loggedBox?.classList.remove('hidden');

        if (switchAdminBtn) {
            if (this.isAdmin()) {
                switchAdminBtn.classList.remove('hidden');
                switchAdminBtn.innerText = this.lastView === 'adminView'
                    ? 'IR A MENÚ DE USUARIO'
                    : 'IR A PANEL DE ADMINISTRADOR';
            } else {
                switchAdminBtn.classList.add('hidden');
            }
        }
    },

    handleProfileAvatarClick() {
        if (this.currentUser) {
            this.openEditProfile();
        }
    },

    async sync(isRefreshRestore = false) {
        this.updateProfileUI();
        this.updateSectionAccessUI();
        this.startInactivityWatcher();
        await this.startHeartbeat();

        if (this.currentUser.tipo === 'admin') {
            this.view('admin');
            this.loadCode();
        } else {
            this.view('userPanel');
            this.userTab(isRefreshRestore ? (this.activeUserTab || 'version') : (this.activeUserTab || 'version'));
        }
    },

    openUserDashboardAsAdmin() {
        this.view('userPanel');
        this.userTab(this.activeUserTab || 'version');
    },

    toggleAdminUserView() {
        if (!this.isAdmin()) return;
        document.getElementById('settingsView')?.classList.add('hidden');
        if (this.lastView === 'adminView') {
            this.openUserDashboardAsAdmin();
        } else {
            this.view('admin');
            this.loadCode();
        }
    },

    view(v) {
        if (v !== 'settings' && v !== 'back') {
            ['adminView', 'userPanelView'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
        }
        if (v === 'settings') {
            this.closeEditProfile();
            this.resetChangePasswordUI();
            this.updateProfileUI();
            document.getElementById('settingsView').classList.remove('hidden');
        } else if (v === 'admin') {
            document.getElementById('adminView').classList.remove('hidden');
            this.lastView = 'adminView';
            this.saveSessionState(false);
        } else if (v === 'userPanel') {
            document.getElementById('userPanelView').classList.remove('hidden');
            this.lastView = 'userPanelView';
            this.saveSessionState(false);
        } else if (v === 'back') {
            this.closeEditProfile();
            document.getElementById('settingsView').classList.add('hidden');
            const target = document.getElementById(this.lastView) || document.getElementById('userPanelView');
            target?.classList.remove('hidden');
        }
    },

    openEditProfile() {
        if (!this.currentUser) return;
        this.pendingAvatarFile = null;
        this.editRawDataUrl = this.photoUrl(this.currentUser.foto);
        document.getElementById('editFotoInput').value = '';
        document.getElementById('editFotoPreview').src = this.editRawDataUrl;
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

    /* --- CAMBIAR CONTRASEÑA EN PERFIL (VERIFICACIÓN PREVIA + ENTER) --- */
    resetChangePasswordUI() {
        this.verifiedOldPassword = '';
        const box = document.getElementById('changePasswordBox');
        const oldStep = document.getElementById('verifyOldPassStep');
        const newStep = document.getElementById('newPasswordStep');
        const oldInput = document.getElementById('oldPasswordInput');
        const newInput = document.getElementById('newPasswordInput');
        const oldErr = document.getElementById('oldPassErrorMsg');
        const newStatus = document.getElementById('newPassStatusMsg');

        if (box) box.classList.add('hidden');
        if (oldStep) oldStep.classList.remove('hidden');
        if (newStep) newStep.classList.add('hidden');
        if (oldInput) oldInput.value = '';
        if (newInput) newInput.value = '';
        if (oldErr) {
            oldErr.innerText = 'La contraseña es incorrecta';
            oldErr.classList.add('hidden');
        }
        if (newStatus) {
            newStatus.innerText = 'Contraseña actualizada y guardada';
            newStatus.classList.add('hidden');
        }
    },

    toggleChangePasswordBox() {
        if (!this.currentUser) return;
        const box = document.getElementById('changePasswordBox');
        if (!box) return;
        const willOpen = box.classList.contains('hidden');
        this.resetChangePasswordUI();
        if (willOpen) {
            box.classList.remove('hidden');
            setTimeout(() => document.getElementById('oldPasswordInput')?.focus(), 40);
        }
    },

    async verifyCurrentPassword() {
        if (!this.currentUser) return;
        const oldInput = document.getElementById('oldPasswordInput');
        const errEl = document.getElementById('oldPassErrorMsg');
        const oldPass = oldInput ? oldInput.value : '';

        if (!oldPass) {
            if (errEl) {
                errEl.innerText = 'La contraseña es incorrecta';
                errEl.classList.remove('hidden');
            }
            return;
        }

        if (oldInput) oldInput.disabled = true;
        if (errEl) errEl.classList.add('hidden');

        try {
            let valid = false;
            try {
                const res = await this.postJson('/api/verify_password', {
                    correo: this.currentUser.correo,
                    password: oldPass
                });
                valid = res.status === 'success';
            } catch (routeErr) {
                const fallback = await this.postJson('/api/login', {
                    email: this.currentUser.correo,
                    password: oldPass
                });
                valid = fallback.status === 'success';
            }

            if (!valid) {
                if (errEl) {
                    errEl.innerText = 'La contraseña es incorrecta';
                    errEl.classList.remove('hidden');
                }
                if (oldInput) {
                    oldInput.disabled = false;
                    oldInput.focus();
                    oldInput.select();
                }
                return;
            }

            this.verifiedOldPassword = oldPass;
            document.getElementById('verifyOldPassStep')?.classList.add('hidden');
            document.getElementById('newPasswordStep')?.classList.remove('hidden');
            setTimeout(() => document.getElementById('newPasswordInput')?.focus(), 40);
        } catch (e) {
            if (errEl) {
                errEl.innerText = 'La contraseña es incorrecta';
                errEl.classList.remove('hidden');
            }
        } finally {
            if (oldInput) oldInput.disabled = false;
        }
    },

    async submitNewPassword() {
        if (!this.currentUser || !this.verifiedOldPassword) return;
        const newInput = document.getElementById('newPasswordInput');
        const statusEl = document.getElementById('newPassStatusMsg');
        const newPass = newInput ? newInput.value : '';

        if (!newPass || newPass.trim().length < 4) {
            if (statusEl) {
                statusEl.className = 'pass-feedback-msg pass-err';
                statusEl.innerText = 'La nueva contraseña debe tener al menos 4 caracteres';
                statusEl.classList.remove('hidden');
            }
            return;
        }

        if (newInput) newInput.disabled = true;

        try {
            const res = await this.postJson('/api/change_password', {
                correo: this.currentUser.correo,
                old_password: this.verifiedOldPassword,
                new_password: newPass
            });

            if (res.status === 'success') {
                if (statusEl) {
                    statusEl.className = 'pass-feedback-msg pass-ok';
                    statusEl.innerText = 'Contraseña actualizada y guardada';
                    statusEl.classList.remove('hidden');
                }
                if (newInput) newInput.value = '';
                setTimeout(() => {
                    this.resetChangePasswordUI();
                }, 1800);
            } else {
                if (statusEl) {
                    statusEl.className = 'pass-feedback-msg pass-err';
                    statusEl.innerText = res.message || 'No se pudo actualizar la contraseña';
                    statusEl.classList.remove('hidden');
                }
            }
        } catch (e) {
            if (statusEl) {
                statusEl.className = 'pass-feedback-msg pass-err';
                statusEl.innerText = e.message || 'Error de conexión al guardar la contraseña';
                statusEl.classList.remove('hidden');
            }
        } finally {
            if (newInput) newInput.disabled = false;
        }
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
            const res = await this.postJson('/api/update_profile', {
                correo: this.currentUser.correo,
                nombre,
                user_unico: apodo,
                cumpleanos
            });

            if (res.status !== 'success') {
                alert("Error: " + (res.message || "No se pudo actualizar el perfil"));
                return;
            }

            this.currentUser.nombre = res.user.nombre;
            this.currentUser.user_unico = res.user.user_unico;
            this.currentUser.cumpleanos = res.user.cumpleanos || '';

            if (this.pendingAvatarFile) {
                const up = await this.uploadPhoto(this.pendingAvatarFile, this.currentUser.correo, true);
                if (up.status !== 'success') {
                    alert("Datos guardados, pero hubo un error con la foto: " + (up.message || ""));
                }
            }

            this.saveSessionState(true);
            this.updateProfileUI();
            this.closeEditProfile();

            if (this.currentUser.tipo === 'admin' && document.getElementById('fileSel')?.value === 'users') {
                await this.loadUsers(true);
            }

            alert("Perfil actualizado correctamente");
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        } finally {
            btn.disabled = false;
            btn.innerText = "GUARDAR CAMBIOS";
        }
    },

});
