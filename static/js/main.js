const SESSION_KEY = 'logic_system_session_v2';
const INACTIVITY_LIMIT_MS = 10 * 60 * 1000; // 10 minutos

const app = {
    currentUser: null,
    lastView: 'authView',
    activeUserTab: 'version',
    tempAuth: null,
    usersCache: [],
    serverNow: Math.floor(Date.now() / 1000),
    pingTimer: null,
    usersRefreshTimer: null,
    inactivityTimer: null,
    lastActivityWrite: 0,

    // Archivos de avatar recortados listos para subir
    pendingRegAvatarFile: null,
    pendingAvatarFile: null,
    regRawDataUrl: null,
    editRawDataUrl: null,

    // Estado del editor interactivo de avatar
    cropState: {
        mode: 'edit', // 'reg' | 'edit'
        imgObj: null,
        srcUrl: '',
        zoom: 1,
        x: 0,
        y: 0,
        dragging: false,
        startX: 0,
        startY: 0,
        pinchStartDist: 0,
        pinchStartZoom: 1
    },

    async init() {
        console.log("Logic System Oficial 2 Online");
        this.applyVersionColors();
        this.bindCropperEvents();
        this.bindActivityListeners();
        await this.restoreSessionIfValid();
    },

    /* --- CÓDIGO DE COLORES POR TIPO DE VERSIÓN --- */
    getVersionTier(text) {
        const str = String(text || '').toLowerCase();
        if (str.includes('oficial') || str.includes('official')) return 'ver-official';
        if (str.includes('beta') && /\d+\.\d+/.test(str)) return 'ver-subbeta';
        if (str.includes('beta')) return 'ver-beta';
        return 'ver-beta';
    },

    applyVersionColors() {
        document.querySelectorAll('.changelog-item').forEach(item => {
            const label = item.getAttribute('data-version') || item.querySelector('.ver-pill')?.innerText || '';
            const tier = this.getVersionTier(label);
            item.classList.remove('ver-official', 'ver-beta', 'ver-subbeta');
            item.classList.add(tier);
        });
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
        if (!state || !state.user) return;

        const elapsed = Date.now() - (state.lastActivity || 0);
        if (elapsed >= INACTIVITY_LIMIT_MS) {
            this.clearSessionState();
            this.showSessionNotice("La sesión anterior se cerró automáticamente por 10 minutos de inactividad.");
            return;
        }

        this.currentUser = state.user;
        this.activeUserTab = state.activeUserTab || 'version';
        this.lastActivityWrite = Date.now();
        this.saveSessionState(true);
        await this.sync(true);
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

    logout(reason = 'manual') {
        this.clearSessionState();
        this.currentUser = null;
        if (this.pingTimer) clearInterval(this.pingTimer);
        if (this.usersRefreshTimer) clearInterval(this.usersRefreshTimer);
        if (this.inactivityTimer) clearInterval(this.inactivityTimer);

        ['settingsView', 'adminView', 'userPanelView', 'topIcon', 'avatarCropperModal', 'imageLightbox'].forEach(id => {
            document.getElementById(id)?.classList.add('hidden');
        });
        document.getElementById('authView')?.classList.remove('hidden');
        this.closeReg();

        if (reason === 'inactivity') {
            this.showSessionNotice("Tu sesión se cerró por 10 minutos de inactividad.");
        } else {
            this.showSessionNotice("");
        }
    },

    /* --- UTILIDADES DE IMAGEN Y EDITOR INTERACTIVO DE AVATAR --- */
    photoUrl(foto, cacheBust = false) {
        if (!foto) return '/uploads/default.png';
        if (foto.startsWith('data:')) return foto;
        return `/uploads/${foto}${cacheBust ? '?t=' + Date.now() : ''}`;
    },

    compressImage(file, maxSize = 420, quality = 0.88) {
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

        // Ratón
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

        // Pantalla táctil (1 dedo arrastrar, 2 dedos zoom)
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

    /* --- REGISTRO --- */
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
            fecha_nac: 'OFICIAL 2'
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
            alert("Sin conexión con el servidor: " + (e.message || ""));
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

    /* --- INICIO DE SESIÓN Y SINCRONIZACIÓN --- */
    async login(isFromReg = false) {
        const email = isFromReg ? this.tempAuth.email : document.getElementById('email').value.trim().toLowerCase();
        const password = isFromReg ? this.tempAuth.pass : document.getElementById('pass').value;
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
            this.activeUserTab = 'version';
            this.lastActivityWrite = Date.now();
            this.saveSessionState(true);
            await this.sync(false);
        } else {
            alert("Error de acceso");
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
        if (!this.currentUser) return;
        const path = this.photoUrl(this.currentUser.foto);
        document.getElementById('topIcon').src = path;
        document.getElementById('setFoto').src = path;
        document.getElementById('setNombre').innerText = this.currentUser.nombre;
        document.getElementById('setApodo').innerText = this.currentUser.user_unico ? `@${this.currentUser.user_unico}` : '@usuario';
        document.getElementById('setCumple').innerText = `Cumpleaños: ${this.formatBirthday(this.currentUser.cumpleanos)}`;
        document.getElementById('setUserRank').innerText = this.currentUser.tipo.toUpperCase();
    },

    async sync(isRefreshRestore = false) {
        document.getElementById('topIcon').classList.remove('hidden');
        this.updateProfileUI();
        document.getElementById('authView').classList.add('hidden');
        this.startInactivityWatcher();
        await this.startHeartbeat();
        if (this.currentUser.tipo === 'admin') {
            this.view('admin');
            this.loadCode();
        } else {
            this.view('userPanel');
            this.userTab(isRefreshRestore ? (this.activeUserTab || 'version') : 'version');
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
            this.saveSessionState(false);
        } else if (v === 'userPanel') {
            document.getElementById('userPanelView').classList.remove('hidden');
            this.lastView = 'userPanelView';
            this.saveSessionState(false);
        } else if (v === 'back') {
            this.closeEditProfile();
            document.getElementById('settingsView').classList.add('hidden');
            document.getElementById(this.lastView).classList.remove('hidden');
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
                alert(`Error del servidor (${response.status}).`);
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
            alert("Sin conexión con el servidor: " + (e.message || ""));
        } finally {
            btn.disabled = false;
            btn.innerText = "GUARDAR CAMBIOS";
        }
    },

    /* --- NAVEGACIÓN DEL PANEL DE USUARIO --- */
    userTab(tab) {
        const tabs = {
            version: { btn: 'navVersion', sec: 'userSecVersion' },
            notes: { btn: 'navNotes', sec: 'userSecNotes' },
            images: { btn: 'navImages', sec: 'userSecImages' },
            math: { btn: 'navMath', sec: 'userSecMath' }
        };
        if (!tabs[tab]) tab = 'version';
        this.activeUserTab = tab;
        this.saveSessionState(false);

        Object.values(tabs).forEach(t => {
            document.getElementById(t.btn).classList.remove('active');
            document.getElementById(t.sec).classList.add('hidden');
        });
        document.getElementById(tabs[tab].btn).classList.add('active');
        document.getElementById(tabs[tab].sec).classList.remove('hidden');
        if (tab === 'notes') this.renderNotes();
        if (tab === 'images') this.loadUserImages();
    },

    /* --- IMÁGENES SUBIDAS --- */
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

    /* --- NOTAS --- */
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

    /* --- PANEL DE ADMINISTRACIÓN --- */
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
                    <td>${this.escapeHtml(u.fecha_nac || 'OFICIAL 2')}${cumpleText}</td>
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

    /* --- CALCULADORA LÓGICA --- */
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
