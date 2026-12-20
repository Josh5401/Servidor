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

    // Estado de Sobre Mí, YouTube (@korean-studio01 y @KoreanStudioClips) y Comentarios
    aboutTextCache: '',
    youtubeChannels: [
        { handle: '@korean-studio01', label: '@korean-studio01', url: 'https://www.youtube.com/@korean-studio01', color: '#ff3b3b' },
        { handle: '@KoreanStudioClips', label: '@KoreanStudioClips', url: 'https://www.youtube.com/@KoreanStudioClips', color: '#ff00aa' }
    ],
    selectedYoutubeChannel: 'all',
    youtubeVideosByChannel: {},
    youtubeErrorsByChannel: {},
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
        console.log("Joshi Archive OFICIAL 4.3 Online (Modo Invitado activo)");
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

};
