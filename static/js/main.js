const SESSION_KEY = 'logic_system_session_v2';
const THEME_KEY = 'joshi_archive_theme_mode_v1';
const SIDEBAR_STATE_KEY = 'joshi_archive_sidebar_state_v1';
const INACTIVITY_LIMIT_MS = 10 * 60 * 1000; // 10 minutos
const MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB máximo por archivo completo

// Icono SVG de audio por defecto (estilo Google Material)
const AUDIO_DEFAULT_ICON = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#3b136e"/><stop offset="100%" stop-color="#8e44ad"/>' +
    '</linearGradient></defs>' +
    '<rect width="120" height="120" rx="18" fill="url(#g)"/>' +
    '<path d="M52 34v37.55A13 13 0 1 0 59 83V48h16V34H52z" fill="#ffffff"/>' +
    '</svg>'
);

const SVG_ICONS = {
    folder: '<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>',
    editSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
    play: '<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    playSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg class="g-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>',
    downloadSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
    labelSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16z"/></svg>',
    deleteSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>',
    openInNewSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>',
    musicNoteLg: '<svg class="g-ico-lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>',
    volOnSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
    volOffSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z"/></svg>',
    chevronLeftSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
    chevronRightSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>',
    openFullSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11V3h-8l3.29 3.29-10 10L3 13v8h8l-3.29-3.29 10-10z"/></svg>',
    closeFullSm: '<svg class="g-ico-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 3.41 16.71 8.7 20 12h-8V4l3.29 3.29L20.59 2 22 3.41zM3.41 22l5.29-5.29L12 20v-8H4l3.29 3.29L2 20.59 3.41 22z"/></svg>'
};

const DRIVE_FOLDER_PALETTE = ['#00e676', '#2d5bff', '#ff3b3b', '#b388ff', '#ffab00', '#00e5ff', '#ff4081'];

const app = {
    currentUser: null, // null = Modo Invitado
    lastView: 'userPanelView',
    activeUserTab: 'version',
    themeMode: 'adaptive', // 'light' | 'dark' | 'adaptive'
    sidebarState: {
        collapsed: false,
        wide: false,
        width: 285,
        mobileWidth: 152
    },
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
        mode: 'edit',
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

    // Estado del módulo de Audio y Carpetas
    audioFoldersCache: [],
    userAudiosCache: [],
    selectedFolderFilter: 'all', // 'all' | 'none' | folder_id
    selectedFolderColor: '#b388ff',
    currentAudioCoverData: '',
    currentPlayingAudio: null,

    // Estado del módulo de Google Drive (Enlaces adaptados por nombre de carpeta)
    driveLinksCache: [],
    selectedDriveFolderFilter: 'all', // 'all' | normalized_folder_name
    selectedDriveColor: '#00e676',

    // Estado de Sobre Mí, YouTube y Comentarios
    aboutTextCache: '',
    youtubeVideosCache: [],
    feedbackCache: [],

    // Estado de cambio de contraseña
    verifiedOldPassword: '',

    isAdmin() {
        return String(this.currentUser?.tipo || '').toLowerCase() === 'admin';
    },

    isMobileViewport() {
        return window.innerWidth <= 768;
    },

    mountWorkspace(workspaceId, targetId) {
        const ws = document.getElementById(workspaceId);
        const target = document.getElementById(targetId);
        if (ws && target && ws.parentElement !== target) {
            target.appendChild(ws);
        }
    },

    /* --- UTILIDADES DE COLOR PARA ANIMACIÓN DE CARPETAS (MÚSICA Y DRIVE) --- */
    normalizeHexColor(hex, fallback = '#b388ff') {
        const str = String(hex || '').trim();
        if (/^#[0-9a-fA-F]{6}$/.test(str)) return str;
        if (/^#[0-9a-fA-F]{3}$/.test(str)) {
            return '#' + str[1] + str[1] + str[2] + str[2] + str[3] + str[3];
        }
        return fallback;
    },

    darkenHexColor(hex, factor = 0.42) {
        const clean = this.normalizeHexColor(hex, '#4a148c').slice(1);
        const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
        const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
        const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    },

    getContrastTextColor(hex) {
        const clean = this.normalizeHexColor(hex, '#4a148c').slice(1);
        const r = parseInt(clean.slice(0, 2), 16);
        const g = parseInt(clean.slice(2, 4), 16);
        const b = parseInt(clean.slice(4, 6), 16);
        const luminance = (0.299 * r) + (0.587 * g) + (0.114 * b);
        return luminance > 165 ? '#090b10' : '#ffffff';
    },

    buildFolderColorVars(hex) {
        const mainColor = this.normalizeHexColor(hex, '#b388ff');
        const darkColor = this.darkenHexColor(mainColor, 0.42);
        const btnText = this.getContrastTextColor(mainColor);
        return `--folder-color:${mainColor}; --folder-dark:${darkColor}; --folder-btn-text:${btnText};`;
    },

    async init() {
        console.log("Joshi Archive OFICIAL 4.2 Online (Modo Invitado activo)");
        this.initTheme();
        this.initSidebarControls();
        this.applyVersionColors();
        this.bindCropperEvents();
        this.bindActivityListeners();
        this.bindCustomAudioPlayer();

        const coverPrev = document.getElementById('audioCoverPreview');
        if (coverPrev) coverPrev.src = AUDIO_DEFAULT_ICON;
        const npCov = document.getElementById('npCover');
        if (npCov) npCov.src = AUDIO_DEFAULT_ICON;

        const restored = await this.restoreSessionIfValid();
        if (!restored) {
            await this.enterGuestMode();
        }
    },

    /* --- TEMAS: BLANCO, OSCURO Y ADAPTATIVO --- */
    initTheme() {
        let saved = 'adaptive';
        try {
            const raw = localStorage.getItem(THEME_KEY);
            if (raw === 'light' || raw === 'dark' || raw === 'adaptive') saved = raw;
        } catch (e) {}

        this.setThemeMode(saved, false);

        if (window.matchMedia) {
            const mq = window.matchMedia('(prefers-color-scheme: light)');
            const onSysChange = () => {
                if (this.themeMode === 'adaptive') {
                    this.applyThemeVisuals();
                }
            };
            if (typeof mq.addEventListener === 'function') {
                mq.addEventListener('change', onSysChange);
            } else if (typeof mq.addListener === 'function') {
                mq.addListener(onSysChange);
            }
        }
    },

    setThemeMode(mode, persist = true) {
        if (!['light', 'dark', 'adaptive'].includes(mode)) mode = 'adaptive';
        this.themeMode = mode;
        if (persist) {
            try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
        }
        this.applyThemeVisuals();
    },

    applyThemeVisuals() {
        const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
        const useLight = this.themeMode === 'light' || (this.themeMode === 'adaptive' && prefersLight);

        document.body.classList.toggle('light-mode', useLight);

        document.getElementById('btnThemeLight')?.classList.toggle('active', this.themeMode === 'light');
        document.getElementById('btnThemeDark')?.classList.toggle('active', this.themeMode === 'dark');
        document.getElementById('btnThemeAuto')?.classList.toggle('active', this.themeMode === 'adaptive');

        const label = document.getElementById('themeActiveLabel');
        if (label) {
            if (this.themeMode === 'light') label.innerText = 'BLANCO';
            else if (this.themeMode === 'dark') label.innerText = 'OSCURO';
            else label.innerText = useLight ? 'ADAPTATIVO (BLANCO)' : 'ADAPTATIVO (OSCURO)';
        }
    },

    /* --- MENÚ LATERAL DESLIZABLE Y EXPANDIBLE (COMPUTADORA Y TELÉFONO ADAPTATIVO) --- */
    initSidebarControls() {
        try {
            const raw = localStorage.getItem(SIDEBAR_STATE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                this.sidebarState.collapsed = Boolean(parsed.collapsed);
                this.sidebarState.wide = Boolean(parsed.wide);
                if (typeof parsed.width === 'number' && parsed.width >= 200 && parsed.width <= 440) {
                    this.sidebarState.width = parsed.width;
                }
                if (typeof parsed.mobileWidth === 'number' && parsed.mobileWidth >= 120 && parsed.mobileWidth <= 240) {
                    this.sidebarState.mobileWidth = parsed.mobileWidth;
                }
            }
        } catch (e) {}

        this.applySidebarLayout();
        this.bindSidebarResizer();
        window.addEventListener('resize', () => this.applySidebarLayout());
    },

    saveSidebarState() {
        try {
            localStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify(this.sidebarState));
        } catch (e) {}
    },

    applySidebarLayout() {
        const dash = document.getElementById('userPanelView');
        const collapseBtn = document.getElementById('btnCollapseSidebar');
        const expandBtn = document.getElementById('btnExpandSidebar');
        if (!dash) return;

        if (this.isMobileViewport()) {
            const defaultMob = window.innerWidth <= 420 ? 132 : 152;
            const baseMob = this.sidebarState.mobileWidth || defaultMob;
            const maxMob = Math.min(230, Math.round(window.innerWidth * 0.64));
            const targetMob = this.sidebarState.wide
                ? Math.min(215, Math.round(window.innerWidth * 0.6))
                : Math.min(baseMob, maxMob);
            document.documentElement.style.setProperty('--mobile-sidebar-width', `${targetMob}px`);
        } else {
            const targetWidth = this.sidebarState.wide ? Math.max(355, this.sidebarState.width) : this.sidebarState.width;
            document.documentElement.style.setProperty('--sidebar-width', `${targetWidth}px`);
        }

        dash.classList.toggle('sidebar-collapsed', this.sidebarState.collapsed);
        dash.classList.toggle('sidebar-wide', this.sidebarState.wide && !this.sidebarState.collapsed);

        if (collapseBtn) {
            collapseBtn.innerHTML = this.sidebarState.collapsed
                ? SVG_ICONS.chevronRightSm
                : SVG_ICONS.chevronLeftSm;
            collapseBtn.title = this.sidebarState.collapsed
                ? 'Abrir menú lateral'
                : 'Contraer menú lateral (solo iconos)';
        }
        if (expandBtn) {
            expandBtn.innerHTML = this.sidebarState.wide
                ? SVG_ICONS.closeFullSm
                : SVG_ICONS.openFullSm;
            expandBtn.title = this.sidebarState.wide
                ? 'Restaurar ancho estándar'
                : 'Expandir menú para ver texto completo';
        }
    },

    toggleCollapseSidebar() {
        this.sidebarState.collapsed = !this.sidebarState.collapsed;
        this.applySidebarLayout();
        this.saveSidebarState();
    },

    toggleWideSidebar() {
        if (this.sidebarState.collapsed) {
            this.sidebarState.collapsed = false;
            this.sidebarState.wide = true;
        } else {
            this.sidebarState.wide = !this.sidebarState.wide;
        }
        if (!this.isMobileViewport()) {
            if (this.sidebarState.wide && this.sidebarState.width < 355) {
                this.sidebarState.width = 360;
            } else if (!this.sidebarState.wide && this.sidebarState.width >= 355) {
                this.sidebarState.width = 285;
            }
        }
        this.applySidebarLayout();
        this.saveSidebarState();
    },

    bindSidebarResizer() {
        const resizer = document.getElementById('sidebarResizer');
        const dash = document.getElementById('userPanelView');
        if (!resizer || !dash) return;

        let active = false;

        const onMove = (clientX) => {
            if (!active) return;
            if (this.isMobileViewport()) {
                if (clientX < 88) {
                    this.sidebarState.collapsed = true;
                    this.sidebarState.wide = false;
                } else {
                    const maxMob = Math.min(230, Math.round(window.innerWidth * 0.66));
                    const clamped = Math.max(122, Math.min(maxMob, Math.round(clientX)));
                    this.sidebarState.collapsed = false;
                    this.sidebarState.mobileWidth = clamped;
                    this.sidebarState.wide = clamped >= 182;
                }
            } else {
                if (clientX < 135) {
                    this.sidebarState.collapsed = true;
                    this.sidebarState.wide = false;
                } else {
                    const clamped = Math.max(210, Math.min(440, Math.round(clientX)));
                    this.sidebarState.collapsed = false;
                    this.sidebarState.width = clamped;
                    this.sidebarState.wide = clamped >= 340;
                }
            }
            this.applySidebarLayout();
        };

        const onEnd = () => {
            if (!active) return;
            active = false;
            dash.classList.remove('resizing');
            this.saveSidebarState();
        };

        resizer.addEventListener('mousedown', (e) => {
            e.preventDefault();
            active = true;
            dash.classList.add('resizing');
        });
        window.addEventListener('mousemove', (e) => onMove(e.clientX));
        window.addEventListener('mouseup', onEnd);

        resizer.addEventListener('touchstart', () => {
            active = true;
            dash.classList.add('resizing');
        }, { passive: true });
        window.addEventListener('touchmove', (e) => {
            if (active && e.touches.length === 1) onMove(e.touches[0].clientX);
        }, { passive: true });
        window.addEventListener('touchend', onEnd);
    },

    async postJson(url, payload) {
        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const raw = await resp.text();
        let data = null;
        try {
            data = JSON.parse(raw);
        } catch (e) {
            throw new Error(`HTTP ${resp.status}: Respuesta inesperada del servidor`);
        }
        if (!resp.ok && data?.status !== 'error') {
            throw new Error(data?.message || `Error HTTP ${resp.status}`);
        }
        return data;
    },

    uploadWithProgress(url, method, body, headers = {}, onProgress = null) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open(method, url, true);
            Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

            if (xhr.upload && typeof onProgress === 'function') {
                xhr.upload.onprogress = (e) => {
                    if (e.lengthComputable) {
                        const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
                        onProgress(pct);
                    }
                };
            }

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    resolve({ status: xhr.status, responseText: xhr.responseText });
                } else {
                    let msg = `Error HTTP ${xhr.status}`;
                    try {
                        const parsed = JSON.parse(xhr.responseText);
                        msg = parsed?.error?.message || parsed?.message || msg;
                    } catch (e) {}
                    reject(new Error(msg));
                }
            };

            xhr.onerror = () => reject(new Error("Error de red al subir el archivo de audio."));
            xhr.send(body);
        });
    },

    /* --- CÓDIGO DE COLORES POR TIPO DE VERSIÓN --- */
    getVersionTier(text) {
        const str = String(text || '').toLowerCase();
        if (str.includes('dev')) return 'ver-dev';
        if (str.includes('oficial') || str.includes('official')) {
            if (/\d+\.\d+/.test(str)) return 'ver-official-minor';
            return 'ver-official';
        }
        if (str.includes('beta') && /\d{4,}/.test(str)) return 'ver-lilac';
        if (str.includes('beta') && /\d+\.\d+/.test(str)) return 'ver-subbeta';
        if (str.includes('beta')) return 'ver-beta';
        return 'ver-official';
    },

    applyVersionColors() {
        document.querySelectorAll('.changelog-item').forEach(item => {
            const label = item.getAttribute('data-version') || item.querySelector('.ver-pill')?.innerText || '';
            const tier = this.getVersionTier(label);
            item.classList.remove('ver-official', 'ver-official-minor', 'ver-dev', 'ver-beta', 'ver-subbeta', 'ver-lilac');
            item.classList.add(tier);
        });
    },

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

    /* --- MI CANAL DE YOUTUBE (@korean-studio01) --- */
    async loadYoutubeFeed(force = false) {
        const container = document.getElementById('youtubeVideosContainer');
        if (!container) return;
        if (!force && this.youtubeVideosCache.length > 0) {
            this.renderYoutubeVideos();
            return;
        }
        container.innerHTML = '<p class="images-empty-msg">Cargando últimos videos de @korean-studio01...</p>';

        try {
            const res = await this.postJson('/api/youtube_feed', { handle: '@korean-studio01' });
            if (res.status === 'success' && Array.isArray(res.videos)) {
                this.youtubeVideosCache = res.videos;
                this.renderYoutubeVideos();
            } else {
                container.innerHTML = `<p class="images-empty-msg">No se pudieron obtener los videos automáticamente. <a href="https://www.youtube.com/@korean-studio01" target="_blank" style="color:#ff3b3b;">Ver canal en YouTube</a></p>`;
            }
        } catch (e) {
            container.innerHTML = `<p class="images-empty-msg">Sin conexión al feed de YouTube. <a href="https://www.youtube.com/@korean-studio01" target="_blank" style="color:#ff3b3b;">Abrir @korean-studio01</a></p>`;
        }
    },

    renderYoutubeVideos() {
        const container = document.getElementById('youtubeVideosContainer');
        if (!container) return;
        if (this.youtubeVideosCache.length === 0) {
            container.innerHTML = '<p class="images-empty-msg">Aún no hay videos públicos recientes en @korean-studio01.</p>';
            return;
        }
        container.innerHTML = `<div class="yt-videos-grid">${this.youtubeVideosCache.map(v => `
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

    /* --- GESTOR DE AUDIO COMPARTIDO (IGUAL QUE DRIVE, CON CARPETAS ANIMADAS POR COLOR) --- */
    async loadAudioWorkspace() {
        const topActions = document.getElementById('audioAdminTopActions');
        if (topActions) topActions.classList.toggle('hidden', !this.isAdmin());

        await Promise.all([this.loadAudioFolders(), this.loadUserAudios()]);
        this.renderAudioFolders();
        this.renderUserAudios();
    },

    async loadAudioFolders() {
        try {
            const res = await this.postJson('/api/audio_folders/list', { correo: this.currentUser?.correo || '' });
            if (res.status === 'success') {
                this.audioFoldersCache = res.folders || [];
            }
        } catch (e) {}
    },

    async loadUserAudios() {
        const container = document.getElementById('audiosListContainer');
        if (container && this.userAudiosCache.length === 0) {
            container.innerHTML = '<p class="images-empty-msg">Cargando biblioteca de audio...</p>';
        }
        try {
            const res = await this.postJson('/api/user_audios/list', { correo: this.currentUser?.correo || '' });
            if (res.status === 'success') {
                this.userAudiosCache = res.audios || [];
            }
        } catch (e) {}
    },

    renderAudioFolders() {
        const bar = document.getElementById('audioFoldersBar');
        if (!bar) return;

        const adminMode = this.isAdmin();
        const allActive = this.selectedFolderFilter === 'all' ? 'active' : '';
        const noneActive = this.selectedFolderFilter === 'none' ? 'active' : '';
        const uncategorizedCount = this.userAudiosCache.filter(a => !a.folder_id).length;

        let html = `
            <div class="folder-chip ${allActive}" style="${this.buildFolderColorVars('#b388ff')}" onclick="app.selectAudioFolder('all')">
                <span class="folder-dot" style="background:#b388ff;"></span>
                <span>TODAS LAS CARPETAS (${this.userAudiosCache.length})</span>
            </div>
        `;

        html += this.audioFoldersCache.map(f => {
            const isSel = String(this.selectedFolderFilter) === String(f.id);
            const rawColor = this.normalizeHexColor(f.color || '#b388ff', '#b388ff');
            const color = this.escapeHtml(rawColor);
            const count = this.userAudiosCache.filter(a => String(a.folder_id) === String(f.id)).length;
            const editBtnHtml = adminMode
                ? `<button type="button" class="folder-mini-edit" title="Editar carpeta" onclick="event.stopPropagation(); app.openFolderModal(${f.id})">${SVG_ICONS.editSm}</button>`
                : '';
            return `
                <div class="folder-chip ${isSel ? 'active' : ''}" style="${this.buildFolderColorVars(rawColor)}" onclick="app.selectAudioFolder(${f.id})">
                    <span class="folder-dot" style="background:${color}; box-shadow:0 0 6px ${color};"></span>
                    <span>${this.escapeHtml(f.nombre)} (${count})</span>
                    ${editBtnHtml}
                </div>
            `;
        }).join('');

        if (uncategorizedCount > 0 || this.selectedFolderFilter === 'none') {
            html += `
                <div class="folder-chip ${noneActive}" style="${this.buildFolderColorVars('#78909c')}" onclick="app.selectAudioFolder('none')">
                    <span class="folder-dot" style="background:#78909c;"></span>
                    <span>SIN CARPETA (${uncategorizedCount})</span>
                </div>
            `;
        }

        bar.innerHTML = html;
    },

    selectAudioFolder(filterVal) {
        this.selectedFolderFilter = filterVal;
        this.renderAudioFolders();
        this.renderUserAudios();
    },

    openFolderModal(folderId = null) {
        if (!this.isAdmin()) return;
        const modal = document.getElementById('folderModal');
        const titleEl = document.getElementById('folderModalTitle');
        const idInput = document.getElementById('editFolderId');
        const nameInput = document.getElementById('folderNameInput');
        const delBtn = document.getElementById('btnDeleteFolder');

        if (folderId) {
            const folder = this.audioFoldersCache.find(f => String(f.id) === String(folderId));
            if (!folder) return;
            titleEl.innerText = "EDITAR CARPETA";
            idInput.value = folder.id;
            nameInput.value = folder.nombre;
            this.pickFolderColor(folder.color || '#b388ff');
            delBtn.classList.remove('hidden');
        } else {
            titleEl.innerText = "NUEVA CARPETA DE AUDIO";
            idInput.value = '';
            nameInput.value = '';
            this.pickFolderColor('#b388ff');
            delBtn.classList.add('hidden');
        }
        modal.classList.remove('hidden');
    },

    closeFolderModal() {
        document.getElementById('folderModal')?.classList.add('hidden');
    },

    pickFolderColor(colorHex) {
        this.selectedFolderColor = this.normalizeHexColor(colorHex, '#b388ff');
        const customInput = document.getElementById('folderColorCustom');
        if (customInput) {
            customInput.value = this.selectedFolderColor;
        }
        document.querySelectorAll('#folderColorSwatches .color-swatch').forEach(btn => {
            btn.classList.toggle('selected', btn.getAttribute('data-color')?.toLowerCase() === this.selectedFolderColor.toLowerCase());
        });
    },

    async saveFolder() {
        if (!this.isAdmin()) return alert("Solo el administrador puede gestionar carpetas.");
        const folderId = document.getElementById('editFolderId').value;
        const nombre = document.getElementById('folderNameInput').value.trim();
        if (!nombre) return alert("Escribe un nombre para la carpeta.");

        const endpoint = folderId ? '/api/audio_folders/update' : '/api/audio_folders/create';
        try {
            const res = await this.postJson(endpoint, {
                id: folderId || undefined,
                correo: this.currentUser.correo,
                nombre,
                color: this.selectedFolderColor
            });

            if (res.status === 'success') {
                this.closeFolderModal();
                await this.loadAudioWorkspace();
            } else {
                alert("Error: " + (res.message || "No se pudo guardar la carpeta"));
            }
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        }
    },

    async deleteFolder() {
        if (!this.isAdmin()) return alert("Solo el administrador puede eliminar carpetas.");
        const folderId = document.getElementById('editFolderId').value;
        if (!folderId) return;
        if (!confirm("¿Eliminar esta carpeta? Los audios que tenía pasarán a 'Sin carpeta'.")) return;

        try {
            const res = await this.postJson('/api/audio_folders/delete', {
                id: folderId,
                correo: this.currentUser.correo
            });

            if (res.status === 'success') {
                if (String(this.selectedFolderFilter) === String(folderId)) {
                    this.selectedFolderFilter = 'all';
                }
                this.closeFolderModal();
                await this.loadAudioWorkspace();
            } else {
                alert("Error: " + (res.message || "No se pudo eliminar"));
            }
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        }
    },

    populateFolderSelect(selectedId = '') {
        const sel = document.getElementById('audioFolderSelect');
        if (!sel) return;
        let opts = `<option value="">Sin carpeta</option>`;
        opts += this.audioFoldersCache.map(f => {
            const selAttr = String(f.id) === String(selectedId) ? 'selected' : '';
            return `<option value="${f.id}" ${selAttr}>${this.escapeHtml(f.nombre)}</option>`;
        }).join('');
        sel.innerHTML = opts;
    },

    openAudioUploadModal() {
        if (!this.isAdmin()) return;
        document.getElementById('audioModalTitle').innerText = "SUBIR AUDIO (MÁX. 100 MB)";
        document.getElementById('btnSaveAudioModal').innerText = "SUBIR Y GUARDAR";
        document.getElementById('editAudioId').value = '';
        document.getElementById('audioFileSelectGroup').classList.remove('hidden');
        document.getElementById('audioFileInput').value = '';
        document.getElementById('audioCoverInput').value = '';
        this.currentAudioCoverData = '';
        document.getElementById('audioCoverPreview').src = AUDIO_DEFAULT_ICON;

        [
            'audioTagDisco',
            'audioTagPista',
            'audioTagTitulo',
            'audioTagArtista',
            'audioTagAlbumArtist',
            'audioTagProductor',
            'audioTagAlbum',
            'audioTagGenero',
            'audioTagAnio',
            'audioTagComentarios'
        ].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });

        const defaultFolder = (this.selectedFolderFilter !== 'all' && this.selectedFolderFilter !== 'none')
            ? this.selectedFolderFilter : '';
        this.populateFolderSelect(defaultFolder);
        document.getElementById('audioModal').classList.remove('hidden');
    },

    openEditAudioModal(audioId) {
        if (!this.isAdmin()) return;
        const item = this.userAudiosCache.find(a => String(a.id) === String(audioId));
        if (!item) return;

        document.getElementById('audioModalTitle').innerText = "EDITAR ETIQUETAS Y PORTADA";
        document.getElementById('btnSaveAudioModal').innerText = "GUARDAR CAMBIOS";
        document.getElementById('editAudioId').value = item.id;
        document.getElementById('audioFileSelectGroup').classList.add('hidden');
        document.getElementById('audioCoverInput').value = '';

        this.currentAudioCoverData = item.portada || '';
        document.getElementById('audioCoverPreview').src = item.portada ? this.photoUrl(item.portada) : AUDIO_DEFAULT_ICON;

        this.populateFolderSelect(item.folder_id || '');
        document.getElementById('audioTagDisco').value = item.num_disco || '';
        document.getElementById('audioTagPista').value = item.num_cancion || '';
        document.getElementById('audioTagTitulo').value = item.titulo || '';
        document.getElementById('audioTagArtista').value = item.artista || '';
        document.getElementById('audioTagAlbumArtist').value = item.album_artist || '';
        document.getElementById('audioTagProductor').value = item.productor || '';
        document.getElementById('audioTagAlbum').value = item.album || '';
        document.getElementById('audioTagGenero').value = item.genero || '';
        document.getElementById('audioTagAnio').value = item.anio || '';
        document.getElementById('audioTagComentarios').value = item.comentarios || '';

        document.getElementById('audioModal').classList.remove('hidden');
    },

    closeAudioModal() {
        document.getElementById('audioModal')?.classList.add('hidden');
    },

    async handleAudioCoverSelect(file) {
        if (!file) return;
        const compressed = await this.compressImage(file, 360, 0.85);
        const dataUrl = await this.blobToDataUrl(compressed);
        if (dataUrl) {
            this.currentAudioCoverData = dataUrl;
            document.getElementById('audioCoverPreview').src = dataUrl;
        }
    },

    clearAudioCover() {
        this.currentAudioCoverData = '';
        document.getElementById('audioCoverPreview').src = AUDIO_DEFAULT_ICON;
        const inp = document.getElementById('audioCoverInput');
        if (inp) inp.value = '';
    },

    async handleAudioFilePicked(file) {
        if (!file) return;
        if (file.size > MAX_AUDIO_BYTES) {
            const mb = (file.size / (1024 * 1024)).toFixed(1);
            alert(`El archivo pesa ${mb} MB y supera el límite máximo permitido de 100 MB.`);
            document.getElementById('audioFileInput').value = '';
            return;
        }

        const baseTitle = file.name.replace(/\.[^/.]+$/, '');
        if (!document.getElementById('audioTagTitulo').value.trim()) {
            document.getElementById('audioTagTitulo').value = baseTitle;
        }

        try {
            const meta = await this.extractEmbeddedAudioMetadata(file);
            if (meta.disco) document.getElementById('audioTagDisco').value = meta.disco;
            if (meta.pista) document.getElementById('audioTagPista').value = meta.pista;
            if (meta.titulo) document.getElementById('audioTagTitulo').value = meta.titulo;
            if (meta.artista) document.getElementById('audioTagArtista').value = meta.artista;
            if (meta.albumArtist) document.getElementById('audioTagAlbumArtist').value = meta.albumArtist;
            if (meta.productor) document.getElementById('audioTagProductor').value = meta.productor;
            if (meta.album) document.getElementById('audioTagAlbum').value = meta.album;
            if (meta.genero) document.getElementById('audioTagGenero').value = meta.genero;
            if (meta.anio) document.getElementById('audioTagAnio').value = meta.anio;
            if (meta.comentarios) document.getElementById('audioTagComentarios').value = meta.comentarios;
            if (meta.coverBlob) {
                const compressed = await this.compressImage(meta.coverBlob, 360, 0.85);
                const dataUrl = await this.blobToDataUrl(compressed);
                if (dataUrl) {
                    this.currentAudioCoverData = dataUrl;
                    document.getElementById('audioCoverPreview').src = dataUrl;
                }
            }
        } catch (e) {
            console.warn("Aviso leyendo etiquetas embebidas:", e);
        }
    },

    parseTrackNumberStr(raw) {
        const m = String(raw || '').match(/\d+/);
        return m ? String(parseInt(m[0], 10)) : '';
    },

    async extractEmbeddedAudioMetadata(file) {
        const meta = {
            disco: '',
            pista: '',
            titulo: '',
            artista: '',
            albumArtist: '',
            productor: '',
            album: '',
            genero: '',
            anio: '',
            comentarios: '',
            coverBlob: null
        };
        const sliceSize = Math.min(file.size, 2.5 * 1024 * 1024);
        const buf = await file.slice(0, sliceSize).arrayBuffer();
        const bytes = new Uint8Array(buf);
        const view = new DataView(buf);

        // ID3v2 (MP3 / WAV con ID3)
        if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
            const verMajor = bytes[3];
            const tagSize = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
            const limit = Math.min(bytes.length, tagSize + 10);
            let pos = 10;

            const decodeText = (enc, arr) => {
                if (!arr || arr.length === 0) return '';
                try {
                    if (enc === 1 || enc === 2) {
                        const decoder = new TextDecoder(enc === 1 ? 'utf-16' : 'utf-16be');
                        return decoder.decode(arr).replace(/\0/g, '').trim();
                    }
                    const decoder = new TextDecoder(enc === 3 ? 'utf-8' : 'iso-8859-1');
                    return decoder.decode(arr).replace(/\0/g, '').trim();
                } catch (e) {
                    return '';
                }
            };

            while (pos + 10 <= limit) {
                const frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
                if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

                let frameSize = 0;
                if (verMajor === 4) {
                    frameSize = ((bytes[pos + 4] & 0x7f) << 21) | ((bytes[pos + 5] & 0x7f) << 14) | ((bytes[pos + 6] & 0x7f) << 7) | (bytes[pos + 7] & 0x7f);
                } else {
                    frameSize = view.getUint32(pos + 4, false);
                }
                if (frameSize <= 0 || pos + 10 + frameSize > limit) break;

                const dataStart = pos + 10;
                const frameBytes = bytes.slice(dataStart, dataStart + frameSize);

                if (frameId === 'TIT2') meta.titulo = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TPE1') meta.artista = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TPE2') meta.albumArtist = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TCOM' || frameId === 'TIPL' || frameId === 'IPLS') meta.productor = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TALB') meta.album = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TCON') meta.genero = decodeText(frameBytes[0], frameBytes.slice(1));
                else if (frameId === 'TRCK') meta.pista = this.parseTrackNumberStr(decodeText(frameBytes[0], frameBytes.slice(1)));
                else if (frameId === 'TPOS') meta.disco = this.parseTrackNumberStr(decodeText(frameBytes[0], frameBytes.slice(1)));
                else if (frameId === 'TYER' || frameId === 'TDRC') meta.anio = decodeText(frameBytes[0], frameBytes.slice(1)).slice(0, 4);
                else if (frameId === 'TXXX') {
                    const rawTxxx = decodeText(frameBytes[0], frameBytes.slice(1));
                    const parts = rawTxxx.split(/\0+/);
                    if (parts.length >= 2 && parts[0].toUpperCase() === 'ALBUMARTIST' && !meta.albumArtist) {
                        meta.albumArtist = parts[1].trim();
                    }
                } else if (frameId === 'APIC' && !meta.coverBlob && frameBytes.length > 10) {
                    const enc = frameBytes[0];
                    let i = 1;
                    let mime = '';
                    while (i < frameBytes.length && frameBytes[i] !== 0) {
                        mime += String.fromCharCode(frameBytes[i++]);
                    }
                    i += 2;
                    if (enc === 1 || enc === 2) {
                        while (i + 1 < frameBytes.length && !(frameBytes[i] === 0 && frameBytes[i + 1] === 0)) i += 2;
                        i += 2;
                    } else {
                        while (i < frameBytes.length && frameBytes[i] !== 0) i++;
                        i += 1;
                    }
                    if (i < frameBytes.length) {
                        meta.coverBlob = new Blob([frameBytes.slice(i)], { type: mime || 'image/jpeg' });
                    }
                }
                pos += 10 + frameSize;
            }
        }

        // FLAC Vorbis Comments (incluye ALBUMARTIST)
        if (bytes.length > 8 && bytes[0] === 0x66 && bytes[1] === 0x4C && bytes[2] === 0x61 && bytes[3] === 0x43) {
            let pos = 4;
            const utf8 = new TextDecoder('utf-8');
            while (pos + 4 <= bytes.length) {
                const header = bytes[pos];
                const isLast = (header & 0x80) !== 0;
                const blockType = header & 0x7f;
                const len = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
                pos += 4;
                if (pos + len > bytes.length) break;

                if (blockType === 4) {
                    let p = pos;
                    const vendorLen = view.getUint32(p, true);
                    p += 4 + vendorLen;
                    if (p + 4 <= pos + len) {
                        const count = view.getUint32(p, true);
                        p += 4;
                        for (let c = 0; c < count && p + 4 <= pos + len; c++) {
                            const cLen = view.getUint32(p, true);
                            p += 4;
                            if (p + cLen > pos + len) break;
                            const entry = utf8.decode(bytes.slice(p, p + cLen));
                            p += cLen;
                            const eq = entry.indexOf('=');
                            if (eq > 0) {
                                const k = entry.slice(0, eq).toUpperCase();
                                const v = entry.slice(eq + 1).trim();
                                if (k === 'TITLE') meta.titulo = v;
                                else if (k === 'ARTIST') meta.artista = v;
                                else if (k === 'ALBUMARTIST' || k === 'ALBUM ARTIST') meta.albumArtist = v;
                                else if (k === 'PRODUCER' || k === 'COMPOSER') meta.productor = v;
                                else if (k === 'ALBUM') meta.album = v;
                                else if (k === 'GENRE') meta.genero = v;
                                else if (k === 'TRACKNUMBER') meta.pista = this.parseTrackNumberStr(v);
                                else if (k === 'DISCNUMBER') meta.disco = this.parseTrackNumberStr(v);
                                else if (k === 'DATE' || k === 'YEAR') meta.anio = v.slice(0, 4);
                                else if (k === 'COMMENT') meta.comentarios = v;
                            }
                        }
                    }
                } else if (blockType === 6 && !meta.coverBlob) {
                    let p = pos + 4;
                    const mimeLen = view.getUint32(p, false);
                    p += 4;
                    const mime = utf8.decode(bytes.slice(p, p + mimeLen));
                    p += mimeLen;
                    const descLen = view.getUint32(p, false);
                    p += 4 + descLen + 16;
                    if (p + 4 <= pos + len) {
                        const picLen = view.getUint32(p, false);
                        p += 4;
                        if (p + picLen <= pos + len) {
                            meta.coverBlob = new Blob([bytes.slice(p, p + picLen)], { type: mime || 'image/jpeg' });
                        }
                    }
                }
                pos += len;
                if (isLast) break;
            }
        }

        return meta;
    },

    async saveAudioModal() {
        if (!this.isAdmin()) return alert("Solo el administrador puede subir o editar audios.");
        const audioId = document.getElementById('editAudioId').value;
        const folderId = document.getElementById('audioFolderSelect').value;
        const numDisco = document.getElementById('audioTagDisco').value.trim();
        const numCancion = document.getElementById('audioTagPista').value.trim();
        const titulo = document.getElementById('audioTagTitulo').value.trim();
        const artista = document.getElementById('audioTagArtista').value.trim();
        const albumArtist = document.getElementById('audioTagAlbumArtist').value.trim();
        const productor = document.getElementById('audioTagProductor').value.trim();
        const album = document.getElementById('audioTagAlbum').value.trim();
        const genero = document.getElementById('audioTagGenero').value.trim();
        const anio = document.getElementById('audioTagAnio').value.trim();
        const comentarios = document.getElementById('audioTagComentarios').value.trim();

        const btn = document.getElementById('btnSaveAudioModal');
        btn.disabled = true;

        try {
            if (audioId) {
                btn.innerText = "GUARDANDO...";
                const res = await this.postJson('/api/user_audios/update', {
                    id: audioId,
                    correo: this.currentUser.correo,
                    folder_id: folderId,
                    num_disco: numDisco,
                    num_cancion: numCancion,
                    titulo,
                    artista,
                    album_artist: albumArtist,
                    productor,
                    album,
                    genero,
                    anio,
                    comentarios,
                    portada: this.currentAudioCoverData
                });

                if (res.status === 'success') {
                    this.closeAudioModal();
                    await this.loadAudioWorkspace();
                    if (this.currentPlayingAudio && String(this.currentPlayingAudio.id) === String(audioId)) {
                        const updated = this.userAudiosCache.find(a => String(a.id) === String(audioId));
                        if (updated) this.updateNowPlayingVisuals(updated);
                    }
                } else {
                    alert("Error: " + (res.message || "No se pudo actualizar"));
                }
            } else {
                const file = document.getElementById('audioFileInput').files[0];
                if (!file) {
                    alert("Selecciona un archivo de audio primero.");
                    return;
                }
                if (file.size > MAX_AUDIO_BYTES) {
                    const mb = (file.size / (1024 * 1024)).toFixed(1);
                    alert(`El archivo pesa ${mb} MB y supera el límite máximo de 100 MB.`);
                    return;
                }

                btn.innerText = "PREPARANDO SUBIDA...";
                const prep = await this.postJson('/api/user_audios/prepare_upload', {
                    correo: this.currentUser.correo,
                    file_size: file.size,
                    filename: file.name,
                    mime_type: file.type || 'audio/mpeg'
                });

                if (prep.status !== 'success') {
                    alert(prep.message || "No se pudo iniciar la subida");
                    return;
                }

                if (prep.mode === 'cloudinary') {
                    const fd = new FormData();
                    Object.entries(prep.fields || {}).forEach(([k, v]) => fd.append(k, v));
                    fd.append('file', file);

                    const up = await this.uploadWithProgress(
                        prep.upload_url,
                        'POST',
                        fd,
                        {},
                        (pct) => { btn.innerText = `SUBIENDO AUDIO (${pct}%)...`; }
                    );
                    const cldResp = JSON.parse(up.responseText);
                    const audioUrl = cldResp.secure_url || cldResp.url;
                    if (!audioUrl) throw new Error("Cloudinary no devolvió la URL del audio.");

                    btn.innerText = "GUARDANDO ETIQUETAS...";
                    const saveRes = await this.postJson('/api/user_audios/save_cloud', {
                        correo: this.currentUser.correo,
                        audio_url: audioUrl,
                        folder_id: folderId,
                        num_disco: numDisco,
                        num_cancion: numCancion,
                        titulo,
                        artista,
                        album_artist: albumArtist,
                        productor,
                        album,
                        genero,
                        anio,
                        comentarios,
                        portada: this.currentAudioCoverData,
                        filename: file.name,
                        mime_type: file.type || 'audio/mpeg'
                    });
                    if (saveRes.status !== 'success') throw new Error(saveRes.message || "Error al guardar audio");
                } else if (prep.mode === 's3_put') {
                    await this.uploadWithProgress(
                        prep.upload_url,
                        'PUT',
                        file,
                        { 'Content-Type': prep.content_type || file.type || 'audio/mpeg' },
                        (pct) => { btn.innerText = `SUBIENDO AUDIO (${pct}%)...`; }
                    );

                    btn.innerText = "GUARDANDO ETIQUETAS...";
                    const saveRes = await this.postJson('/api/user_audios/save_cloud', {
                        correo: this.currentUser.correo,
                        audio_url: prep.public_url,
                        folder_id: folderId,
                        num_disco: numDisco,
                        num_cancion: numCancion,
                        titulo,
                        artista,
                        album_artist: albumArtist,
                        productor,
                        album,
                        genero,
                        anio,
                        comentarios,
                        portada: this.currentAudioCoverData,
                        filename: file.name,
                        mime_type: file.type || 'audio/mpeg'
                    });
                    if (saveRes.status !== 'success') throw new Error(saveRes.message || "Error al guardar audio");
                } else {
                    const fd = new FormData();
                    fd.append('audio', file);
                    fd.append('correo', this.currentUser.correo);
                    fd.append('folder_id', folderId);
                    fd.append('num_disco', numDisco);
                    fd.append('num_cancion', numCancion);
                    fd.append('titulo', titulo);
                    fd.append('artista', artista);
                    fd.append('album_artist', albumArtist);
                    fd.append('productor', productor);
                    fd.append('album', album);
                    fd.append('genero', genero);
                    fd.append('anio', anio);
                    fd.append('comentarios', comentarios);
                    fd.append('portada', this.currentAudioCoverData);

                    const up = await this.uploadWithProgress(
                        '/api/user_audios/upload_direct',
                        'POST',
                        fd,
                        {},
                        (pct) => { btn.innerText = `SUBIENDO AUDIO (${pct}%)...`; }
                    );
                    const directRes = JSON.parse(up.responseText);
                    if (directRes.status !== 'success') throw new Error(directRes.message || "Error al subir audio");
                }

                this.closeAudioModal();
                await this.loadAudioWorkspace();
            }
        } catch (e) {
            alert("Error al subir audio: " + (e.message || "Sin conexión con el servidor"));
        } finally {
            btn.disabled = false;
            btn.innerText = audioId ? "GUARDAR CAMBIOS" : "SUBIR Y GUARDAR";
        }
    },

    sortAudiosByDiscAndTrack(list) {
        return [...list].sort((a, b) => {
            const discA = parseInt(a.num_disco, 10);
            const discB = parseInt(b.num_disco, 10);
            const trackA = parseInt(a.num_cancion, 10);
            const trackB = parseInt(b.num_cancion, 10);

            const hasNumA = !isNaN(discA) || !isNaN(trackA);
            const hasNumB = !isNaN(discB) || !isNaN(trackB);

            if (hasNumA && !hasNumB) return -1;
            if (!hasNumA && hasNumB) return 1;

            if (hasNumA && hasNumB) {
                const dA = isNaN(discA) ? 1 : discA;
                const dB = isNaN(discB) ? 1 : discB;
                if (dA !== dB) return dA - dB;

                const tA = isNaN(trackA) ? 999999 : trackA;
                const tB = isNaN(trackB) ? 999999 : trackB;
                if (tA !== tB) return tA - tB;
            }

            return (parseInt(a.id, 10) || 0) - (parseInt(b.id, 10) || 0);
        });
    },

    renderSingleAudioCardHtml(a, folderObj, adminMode, isLogged) {
        const rawColor = folderObj ? this.normalizeHexColor(folderObj.color || '#b388ff', '#b388ff') : '#b388ff';
        const borderColor = this.escapeHtml(rawColor);
        const vars = this.buildFolderColorVars(rawColor);

        const folderBadge = folderObj
            ? `<span class="audio-folder-pill" style="color:${borderColor}; border-color:${borderColor}; background:rgba(128,128,160,0.08);">${this.escapeHtml(folderObj.nombre)}</span>`
            : '';

        const discNum = parseInt(a.num_disco, 10);
        const trackNum = parseInt(a.num_cancion, 10);
        let leftIndexBadge = '';
        if (!isNaN(discNum) || !isNaN(trackNum)) {
            const discLabel = !isNaN(discNum) ? `DISCO ${discNum}` : 'PISTA';
            const trackLabel = !isNaN(trackNum) ? `#${String(trackNum).padStart(2, '0')}` : '—';
            leftIndexBadge = `
                <div class="audio-track-badge" style="border-color:${borderColor};">
                    <span class="audio-disc-num">${discLabel}</span>
                    <span class="audio-track-num" style="color:${borderColor};">${trackLabel}</span>
                </div>
            `;
        }

        const coverHtml = a.portada
            ? `<img src="${this.photoUrl(a.portada)}" class="audio-cover-img" alt="Portada">`
            : `<div class="audio-cover-fallback" style="color:${borderColor};">${SVG_ICONS.musicNoteLg}</div>`;

        const tagsParts = [
            a.artista ? `Artista: ${this.escapeHtml(a.artista)}` : '',
            a.album_artist ? `Artista del álbum: ${this.escapeHtml(a.album_artist)}` : '',
            a.productor ? `Productor: ${this.escapeHtml(a.productor)}` : '',
            a.album ? `Álbum: ${this.escapeHtml(a.album)}` : '',
            a.genero ? `Género: ${this.escapeHtml(a.genero)}` : '',
            a.anio ? `Año: ${this.escapeHtml(a.anio)}` : ''
        ].filter(Boolean);

        const tagsLine = tagsParts.length > 0 ? tagsParts.join(' • ') : 'Sin etiquetas adicionales';
        const commentLine = a.comentarios ? `<div class="audio-comment-line">${this.escapeHtml(a.comentarios)}</div>` : '';

        const dlBtnHtml = isLogged
            ? `<button type="button" class="btn-aud btn-aud-dl" onclick="app.downloadUserAudio(${a.id})">${SVG_ICONS.downloadSm} DESCARGAR</button>`
            : `<button type="button" class="btn-aud btn-aud-dl locked" onclick="app.downloadUserAudio(${a.id})" title="Inicia sesión para descargar">${SVG_ICONS.downloadSm} DESCARGAR (SESIÓN)</button>`;

        const adminButtonsHtml = adminMode ? `
            <button type="button" class="btn-aud btn-aud-edit" onclick="app.openEditAudioModal(${a.id})">${SVG_ICONS.labelSm} ETIQUETAS</button>
            <button type="button" class="btn-aud btn-aud-del" onclick="app.deleteUserAudio(${a.id})">${SVG_ICONS.deleteSm} ELIMINAR</button>
        ` : '';

        return `
            <div class="audio-card" style="${vars}">
                ${leftIndexBadge}
                <div class="audio-cover-wrap" style="border-color:${borderColor};" onclick="app.playUserAudio(${a.id})" title="Reproducir">
                    ${coverHtml}
                </div>
                <div class="audio-meta-col">
                    <div class="audio-title-row">
                        <span class="audio-title-text">${this.escapeHtml(a.titulo || 'Sin título')}</span>
                        ${folderBadge}
                    </div>
                    <div class="audio-tags-line">${tagsLine}</div>
                    ${commentLine}
                </div>
                <div class="audio-actions-col">
                    <button type="button" class="btn-aud btn-aud-play" style="${vars}" onclick="app.playUserAudio(${a.id})">${SVG_ICONS.playSm} REPRODUCIR</button>
                    ${dlBtnHtml}
                    ${adminButtonsHtml}
                </div>
            </div>
        `;
    },

    renderUserAudios() {
        const container = document.getElementById('audiosListContainer');
        const badge = document.getElementById('audioCountBadge');
        if (!container) return;

        const adminMode = this.isAdmin();
        const isLogged = Boolean(this.currentUser);

        let filteredList = this.userAudiosCache;
        if (this.selectedFolderFilter === 'none') {
            filteredList = filteredList.filter(a => !a.folder_id);
        } else if (this.selectedFolderFilter !== 'all') {
            filteredList = filteredList.filter(a => String(a.folder_id) === String(this.selectedFolderFilter));
        }

        if (badge) badge.innerText = `${filteredList.length} ${filteredList.length === 1 ? 'pista' : 'pistas'}`;

        // Agrupar por carpetas igual que Google Drive con animación según el color de cada carpeta
        const groups = [];
        if (this.selectedFolderFilter === 'all') {
            this.audioFoldersCache.forEach(folder => {
                const tracks = this.sortAudiosByDiscAndTrack(
                    this.userAudiosCache.filter(a => String(a.folder_id) === String(folder.id))
                );
                if (tracks.length > 0 || adminMode) {
                    groups.push({
                        folder,
                        name: folder.nombre,
                        color: this.normalizeHexColor(folder.color || '#b388ff', '#b388ff'),
                        tracks
                    });
                }
            });
            const noFolderTracks = this.sortAudiosByDiscAndTrack(
                this.userAudiosCache.filter(a => !a.folder_id)
            );
            if (noFolderTracks.length > 0) {
                groups.push({
                    folder: null,
                    name: 'SIN CARPETA',
                    color: '#78909c',
                    tracks: noFolderTracks
                });
            }
        } else if (this.selectedFolderFilter === 'none') {
            const noFolderTracks = this.sortAudiosByDiscAndTrack(filteredList);
            if (noFolderTracks.length > 0) {
                groups.push({
                    folder: null,
                    name: 'SIN CARPETA',
                    color: '#78909c',
                    tracks: noFolderTracks
                });
            }
        } else {
            const folder = this.audioFoldersCache.find(f => String(f.id) === String(this.selectedFolderFilter));
            const tracks = this.sortAudiosByDiscAndTrack(filteredList);
            if (folder) {
                groups.push({
                    folder,
                    name: folder.nombre,
                    color: this.normalizeHexColor(folder.color || '#b388ff', '#b388ff'),
                    tracks
                });
            }
        }

        if (groups.length === 0 || (this.selectedFolderFilter === 'all' && this.userAudiosCache.length === 0 && !adminMode)) {
            container.innerHTML = adminMode
                ? '<p class="images-empty-msg">No hay audios en esta carpeta. Presiona "SUBIR AUDIO" para añadir uno (máx. 100 MB).</p>'
                : '<p class="images-empty-msg">Aún no hay audios disponibles en esta carpeta.</p>';
            return;
        }

        container.innerHTML = groups.map(group => {
            const vars = this.buildFolderColorVars(group.color);
            const editFolderBtn = (adminMode && group.folder)
                ? `<button type="button" class="btn-folder-header-edit" onclick="app.openFolderModal(${group.folder.id})">${SVG_ICONS.editSm} EDITAR</button>`
                : '';

            const tracksHtml = group.tracks.length > 0
                ? `<div class="audios-list">${group.tracks.map(a => this.renderSingleAudioCardHtml(a, group.folder, adminMode, isLogged)).join('')}</div>`
                : `<p class="images-empty-msg" style="padding:14px 8px;">Carpeta vacía. Sube una pista y asígnala a "${this.escapeHtml(group.name)}".</p>`;

            return `
                <div class="folder-animated-group" style="${vars}">
                    <div class="folder-group-header">
                        <div class="folder-group-title">
                            ${SVG_ICONS.folder}
                            <span>${this.escapeHtml(group.name)}</span>
                        </div>
                        <div class="folder-group-meta">
                            <span class="folder-group-count">
                                ${group.tracks.length} ${group.tracks.length === 1 ? 'pista' : 'pistas'}
                            </span>
                            ${editFolderBtn}
                        </div>
                    </div>
                    ${tracksHtml}
                </div>
            `;
        }).join('');
    },

    formatAudioTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${String(s).padStart(2, '0')}`;
    },

    bindCustomAudioPlayer() {
        const player = document.getElementById('mainAudioPlayer');
        const track = document.getElementById('npProgressTrack');
        if (!player || player.dataset.customBound === '1') return;
        player.dataset.customBound = '1';

        const syncPlayBtn = () => {
            const btn = document.getElementById('btnCustomPlayPause');
            if (btn) btn.innerHTML = player.paused ? SVG_ICONS.play : SVG_ICONS.pause;
        };

        const syncProgress = () => {
            const curEl = document.getElementById('npCurrentTime');
            const totEl = document.getElementById('npTotalTime');
            const fillEl = document.getElementById('npProgressFill');
            const dur = isFinite(player.duration) && player.duration > 0 ? player.duration : 0;
            const cur = isFinite(player.currentTime) ? player.currentTime : 0;
            const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
            if (curEl) curEl.innerText = this.formatAudioTime(cur);
            if (totEl) totEl.innerText = this.formatAudioTime(dur);
            if (fillEl) fillEl.style.width = `${pct}%`;
        };

        const syncMuteBtn = () => {
            const muteBtn = document.getElementById('btnCustomMute');
            if (muteBtn) {
                muteBtn.innerHTML = player.muted
                    ? `${SVG_ICONS.volOffSm}<span>MUTE</span>`
                    : `${SVG_ICONS.volOnSm}<span>VOL</span>`;
            }
        };

        if (track) {
            let scrubbing = false;
            const scrubAtClientX = (clientX) => {
                if (!isFinite(player.duration) || player.duration <= 0) return;
                const rect = track.getBoundingClientRect();
                if (!rect.width) return;
                const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
                player.currentTime = ratio * player.duration;
            };

            track.addEventListener('mousedown', (e) => {
                scrubbing = true;
                scrubAtClientX(e.clientX);
            });
            window.addEventListener('mousemove', (e) => {
                if (scrubbing) scrubAtClientX(e.clientX);
            });
            window.addEventListener('mouseup', () => { scrubbing = false; });

            track.addEventListener('touchstart', (e) => {
                if (e.touches.length === 1) {
                    scrubbing = true;
                    scrubAtClientX(e.touches[0].clientX);
                }
            }, { passive: true });
            track.addEventListener('touchmove', (e) => {
                if (scrubbing && e.touches.length === 1) {
                    scrubAtClientX(e.touches[0].clientX);
                }
            }, { passive: true });
            track.addEventListener('touchend', () => { scrubbing = false; });
        }

        player.addEventListener('play', syncPlayBtn);
        player.addEventListener('pause', syncPlayBtn);
        player.addEventListener('ended', () => {
            syncPlayBtn();
            syncProgress();
        });
        player.addEventListener('timeupdate', syncProgress);
        player.addEventListener('loadedmetadata', syncProgress);
        player.addEventListener('durationchange', syncProgress);
        player.addEventListener('volumechange', syncMuteBtn);
    },

    toggleCustomAudioPlay() {
        const player = document.getElementById('mainAudioPlayer');
        if (!player || !player.src) return;
        if (player.paused) {
            player.play().catch(() => {});
        } else {
            player.pause();
        }
    },

    seekCustomAudioOffset(deltaSec) {
        const player = document.getElementById('mainAudioPlayer');
        if (!player || !isFinite(player.duration)) return;
        const next = Math.min(player.duration, Math.max(0, (player.currentTime || 0) + deltaSec));
        player.currentTime = next;
    },

    seekCustomAudio(event) {
        const player = document.getElementById('mainAudioPlayer');
        const track = document.getElementById('npProgressTrack');
        if (!player || !track || !isFinite(player.duration) || player.duration <= 0) return;
        const rect = track.getBoundingClientRect();
        if (!rect.width) return;
        const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        player.currentTime = ratio * player.duration;
    },

    toggleCustomAudioMute() {
        const player = document.getElementById('mainAudioPlayer');
        if (!player) return;
        player.muted = !player.muted;
    },

    updateNowPlayingVisuals(item) {
        document.getElementById('npCover').src = item.portada ? this.photoUrl(item.portada) : AUDIO_DEFAULT_ICON;
        document.getElementById('npTitle').innerText = item.titulo || 'Sin título';
        const sub = [item.artista || 'Artista desconocido', item.album || ''].filter(Boolean).join(' • ');
        document.getElementById('npSub').innerText = sub;

        const folder = this.audioFoldersCache.find(f => String(f.id) === String(item.folder_id));
        const bar = document.getElementById('nowPlayingBar');
        if (bar) {
            bar.style.borderColor = folder ? this.normalizeHexColor(folder.color, '#b388ff') : 'var(--lilac-main)';
        }
    },

    playUserAudio(audioId) {
        const item = this.userAudiosCache.find(a => String(a.id) === String(audioId));
        if (!item) return;

        this.currentPlayingAudio = item;
        const bar = document.getElementById('nowPlayingBar');
        const player = document.getElementById('mainAudioPlayer');

        this.updateNowPlayingVisuals(item);
        bar.classList.remove('hidden');

        const fillEl = document.getElementById('npProgressFill');
        const curEl = document.getElementById('npCurrentTime');
        const totEl = document.getElementById('npTotalTime');
        if (fillEl) fillEl.style.width = '0%';
        if (curEl) curEl.innerText = '0:00';
        if (totEl) totEl.innerText = '0:00';

        player.src = this.photoUrl(item.audio_src);
        player.play().catch(() => {});
    },

    async downloadUserAudio(audioId) {
        if (!this.currentUser) {
            this.showSessionNotice("Inicia sesión o regístrate desde tu Perfil para descargar audios.");
            this.view('settings');
            return;
        }
        const item = this.userAudiosCache.find(a => String(a.id) === String(audioId));
        if (!item) return;

        const src = this.photoUrl(item.audio_src);
        const extMatch = (item.filename || '').match(/\.[a-zA-Z0-9]+$/);
        const ext = extMatch ? extMatch[0] : '.mp3';
        const baseName = [item.artista, item.titulo].filter(Boolean).join(' - ') || 'audio';
        const cleanFileName = `${baseName.replace(/[\\/:*?"<>|]/g, '_')}${ext}`;

        try {
            const resp = await fetch(src);
            const blob = await resp.blob();
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = cleanFileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } catch (e) {
            const a = document.createElement('a');
            a.href = src;
            a.download = cleanFileName;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
    },

    async deleteUserAudio(audioId) {
        if (!this.isAdmin()) return alert("Solo el administrador puede eliminar audios.");
        if (!confirm("¿Eliminar este audio permanentemente para todos los usuarios?")) return;
        try {
            const res = await this.postJson('/api/user_audios/delete', {
                id: audioId,
                correo: this.currentUser.correo
            });

            if (res.status === 'success') {
                if (this.currentPlayingAudio && String(this.currentPlayingAudio.id) === String(audioId)) {
                    const player = document.getElementById('mainAudioPlayer');
                    if (player) { player.pause(); player.src = ''; }
                    document.getElementById('nowPlayingBar')?.classList.add('hidden');
                    this.currentPlayingAudio = null;
                }
                await this.loadAudioWorkspace();
            } else {
                alert("Error: " + (res.message || "No se pudo eliminar"));
            }
        } catch (e) {
            alert("Error: " + (e.message || "Sin conexión con el servidor"));
        }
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
};

window.onload = () => app.init();
