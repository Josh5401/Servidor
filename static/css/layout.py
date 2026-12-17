        /* --- ENCABEZADO DESTACADO UNIFICADO CON ICONO GOOGLE EN TODAS LAS SECCIONES --- */
        .section-hero-banner {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 14px;
            width: 100%;
            max-width: 100%;
            min-width: 0;
            border-radius: 18px;
            padding: 18px 20px;
            margin-bottom: 18px;
            background: linear-gradient(135deg, rgba(122, 0, 0, 0.85), rgba(18, 22, 32, 0.95));
            border: 1px solid var(--accent-main);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
        }
        body.light-mode .section-hero-banner {
            background: linear-gradient(135deg, #fff1f1, #f5f7fc);
        }
        .section-hero-left {
            display: flex;
            align-items: center;
            gap: 13px;
            min-width: 0;
            flex: 1;
        }
        .section-hero-icon-badge {
            width: 48px;
            height: 48px;
            border-radius: 14px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            background: rgba(255, 59, 59, 0.18);
            border: 1px solid var(--accent-main);
            color: var(--accent-light);
        }
        body.light-mode .section-hero-icon-badge {
            color: var(--accent-dark);
        }
        .section-hero-text {
            min-width: 0;
            flex: 1;
        }
        .section-hero-banner h3 {
            font-family: var(--font-display);
            font-size: 1.52rem;
            color: #ffffff;
            letter-spacing: 0.8px;
            line-height: 1.15;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        body.light-mode .section-hero-banner h3 {
            color: #121724;
        }
        .section-hero-banner p {
            font-family: var(--font-mono);
            font-size: 0.83rem;
            color: #dbe3f4;
            margin-top: 4px;
            line-height: 1.38;
            overflow-wrap: anywhere;
            word-break: break-word;
        }
        body.light-mode .section-hero-banner p {
            color: #465066;
        }

        /* Variantes de color por sección */
        .section-hero-banner.hero-drive {
            background: linear-gradient(135deg, rgba(0, 77, 38, 0.9), rgba(15, 25, 38, 0.95));
            border-color: #00e676;
        }
        body.light-mode .section-hero-banner.hero-drive {
            background: linear-gradient(135deg, #e7fbf0, #f2fbf6);
        }
        .section-hero-banner.hero-drive .section-hero-icon-badge {
            background: rgba(0, 230, 118, 0.16);
            border-color: #00e676;
            color: #00e676;
        }
        body.light-mode .section-hero-banner.hero-drive .section-hero-icon-badge {
            color: #00793c;
        }
        .section-hero-banner.hero-drive p { color: #b9f6ca; }
        body.light-mode .section-hero-banner.hero-drive p { color: #1b5e20; }

        .section-hero-banner.hero-youtube {
            background: linear-gradient(135deg, rgba(130, 0, 0, 0.92), rgba(22, 22, 28, 0.95));
            border-color: #ff3b3b;
        }
        body.light-mode .section-hero-banner.hero-youtube {
            background: linear-gradient(135deg, #ffebeb, #fff5f5);
        }
        .section-hero-banner.hero-youtube .section-hero-icon-badge {
            background: rgba(255, 0, 0, 0.22);
            border-color: #ff3b3b;
            color: #ff5252;
        }
        .section-hero-banner.hero-youtube p { color: #ffcccc; }
        body.light-mode .section-hero-banner.hero-youtube p { color: #7f1d1d; }

        .section-hero-banner.hero-audio {
            background: linear-gradient(135deg, rgba(74, 20, 140, 0.9), rgba(20, 16, 34, 0.95));
            border-color: var(--lilac-main);
        }
        body.light-mode .section-hero-banner.hero-audio {
            background: linear-gradient(135deg, #f2e9ff, #f8f4ff);
        }
        .section-hero-banner.hero-audio .section-hero-icon-badge {
            background: rgba(179, 136, 255, 0.2);
            border-color: var(--lilac-main);
            color: #d7b8ff;
        }
        body.light-mode .section-hero-banner.hero-audio .section-hero-icon-badge {
            color: #5e35b1;
        }
        .section-hero-banner.hero-audio p { color: #e2ccff; }
        body.light-mode .section-hero-banner.hero-audio p { color: #4527a0; }

        .hero-actions-wrap {
            display: flex;
            flex-wrap: wrap;
            gap: 9px;
            align-items: center;
        }

        /* --- PANEL DE PERFIL, TEMAS (BLANCO / OSCURO / ADAPTATIVO) E INICIO DE SESIÓN / REGISTRO --- */
        .settings-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.86); z-index: 5000; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(10px); padding: 18px; overflow-y: auto; }
        body.light-mode .settings-overlay { background: rgba(16, 22, 36, 0.62); }
        .settings-container { display: flex; gap: 30px; align-items: flex-start; width: 840px; max-width: 100%; background: var(--panel-bg); border-radius: 30px; padding: 32px; border: 2px solid var(--accent-main); box-shadow: 0 22px 55px rgba(0,0,0,0.65); max-height: 92vh; overflow-y: auto; }
        .settings-left { display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 225px; max-width: 250px; }
        .settings-right { flex: 1; display: flex; flex-direction: column; gap: 12px; width: 100%; min-width: 0; }
        .profile-pic-big { width: 155px; height: 155px; border-radius: 50%; border: 3px solid var(--accent-main); object-fit: cover; cursor: pointer; margin-bottom: 12px; background: #050505; box-shadow: 0 8px 26px rgba(255, 59, 59, 0.32); }
        .profile-meta { font-family: var(--font-mono); font-size: 0.88rem; color: var(--text-muted); margin-top: 3px; }

        /* Selector de Tema en Perfil */
        .theme-switcher-box { background: var(--card-bg); border: 1px solid var(--card-border); border-radius: 16px; padding: 13px 15px; }
        .theme-switcher-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-muted); }
        .theme-active-badge { background: rgba(255, 59, 59, 0.18); border: 1px solid var(--accent-main); color: var(--accent-light); padding: 2px 8px; border-radius: 6px; font-weight: bold; }
        body.light-mode .theme-active-badge { color: var(--accent-dark); }
        .theme-btn-group { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
        .theme-opt-btn { padding: 10px 8px; border-radius: 11px; border: 1px solid var(--card-border); background: var(--input-bg); color: var(--text-main); font-family: var(--font-display); font-size: 0.86rem; letter-spacing: 0.6px; cursor: pointer; transition: all 0.2s; }
        .theme-opt-btn:hover { border-color: var(--accent-main); }
        .theme-opt-btn.active { background: linear-gradient(90deg, var(--accent-dark), var(--accent-main)); border-color: var(--accent-main); color: #ffffff; box-shadow: 0 4px 14px rgba(255, 59, 59, 0.35); }

        /* Caja de Autenticación dentro de Perfil */
        .profile-auth-box { background: var(--card-bg); border: 1px solid var(--card-border); border-radius: 18px; padding: 18px; }
        .profile-auth-title { color: var(--accent-light); font-family: var(--font-display); font-size: 1.35rem; letter-spacing: 0.8px; margin-bottom: 12px; text-align: center; }
        body.light-mode .profile-auth-title { color: var(--accent-dark); }

        /* Caja de Cambio de Contraseña en Perfil */
        .change-pass-box { background: var(--card-bg); border: 1px solid var(--accent-main); border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 6px; }
        .pass-feedback-msg { font-family: var(--font-mono); font-size: 0.8rem; margin-top: 2px; text-align: left; }
        .pass-feedback-msg.pass-err { color: #ff5252; font-weight: bold; }
        body.light-mode .pass-feedback-msg.pass-err { color: #c62828; }
        .pass-feedback-msg.pass-ok { color: #00e676; font-weight: bold; }
        body.light-mode .pass-feedback-msg.pass-ok { color: #00793c; }

        .edit-panel-box { width: 540px; max-width: 100%; background: var(--panel-bg); border-radius: 30px; padding: 28px; border: 2px solid var(--accent-main); box-shadow: 0 20px 50px rgba(0,0,0,0.75); max-height: 92vh; overflow-y: auto; }
        .edit-title { text-align: center; color: var(--accent-light); font-family: var(--font-display); font-size: 1.7rem; letter-spacing: 1px; margin-bottom: 16px; }
        body.light-mode .edit-title { color: var(--accent-dark); }
        .edit-avatar-wrap { display: flex; flex-direction: column; align-items: center; margin-bottom: 14px; }
        .edit-avatar-preview { width: 120px; height: 120px; border-radius: 50%; border: 3px solid var(--accent-main); object-fit: cover; cursor: pointer; background: #050505; box-shadow: 0 6px 22px rgba(255, 59, 59, 0.35); }
        .avatar-btn-group { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: 10px; }
        .edit-avatar-btn { background: rgba(255, 59, 59, 0.18); border: 1px solid var(--accent-main); color: var(--text-main); padding: 7px 13px; border-radius: 10px; font-family: var(--font-display); font-size: 0.82rem; letter-spacing: 0.6px; cursor: pointer; }
        .edit-field-label { display: block; font-family: var(--font-mono); font-size: 0.82rem; color: var(--text-muted); margin-bottom: 5px; text-align: left; }
        .edit-input { text-align: left; font-family: var(--font-mono); font-size: 0.96rem; padding: 11px 13px; margin-bottom: 11px; color-scheme: dark; }
        body.light-mode .edit-input { color-scheme: light; }
        .edit-actions-row { display: flex; gap: 12px; margin-top: 6px; }

        /* --- EDITOR DE RECORTE / POSICIÓN DE AVATAR --- */
        .cropper-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.93); z-index: 7000; display: flex; align-items: center; justify-content: center; padding: 16px; backdrop-filter: blur(12px); }
        .cropper-box { width: 420px; max-width: 100%; background: #141722; border: 1px solid var(--accent-main); border-radius: 26px; padding: 22px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.85); color: #fff; }
        .cropper-stage { position: relative; width: 270px; height: 270px; margin: 14px auto; background: #050505; border-radius: 18px; overflow: hidden; touch-action: none; cursor: grab; user-select: none; border: 1px solid #333; }
        .cropper-stage:active { cursor: grabbing; }
        .cropper-stage img { position: absolute; top: 50%; left: 50%; transform-origin: center center; pointer-events: none; max-width: none; }
        .cropper-circle-mask { position: absolute; inset: 0; pointer-events: none; border-radius: 50%; border: 2px solid var(--accent-main); box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.62); }
        .cropper-hint { font-family: var(--font-mono); font-size: 0.8rem; color: #999; margin-bottom: 12px; }
        .cropper-controls { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
        .cropper-zoom-btn { width: 38px; height: 38px; border-radius: 10px; border: 1px solid #444; background: #222; color: white; font-family: var(--font-display); font-size: 1.2rem; cursor: pointer; flex-shrink: 0; }
        .cropper-slider { flex: 1; margin: 0; padding: 0; accent-color: var(--accent-main); cursor: pointer; }

        /* --- PANEL DE USUARIO CON MENÚ LATERAL DESLIZABLE / EXPANDIBLE (COMPUTADORA Y TELÉFONO) --- */
        .user-dashboard { display: flex; flex-direction: row; min-height: 100vh; padding-top: 43px; width: 100%; max-width: 100%; align-items: stretch; }
        .user-sidebar { position: sticky; top: 43px; height: calc(100vh - 43px); width: var(--sidebar-width); min-width: 72px; max-width: 440px; flex-shrink: 0; background: var(--glass); border-right: 1px solid rgba(255, 59, 59, 0.35); padding: 18px 12px 24px; display: flex; flex-direction: column; gap: 9px; overflow-y: auto; overflow-x: hidden; transition: width 0.24s ease, padding 0.24s ease; z-index: 1200; }
        .user-dashboard.resizing .user-sidebar { transition: none; user-select: none; }

        /* Barra deslizable (resizer) al borde derecho del menú */
        .sidebar-resizer { position: absolute; top: 0; right: 0; width: 10px; height: 100%; cursor: ew-resize; display: flex; align-items: center; justify-content: center; z-index: 1300; touch-action: none; }
        .sidebar-resizer::after { content: ''; width: 3px; height: 48px; border-radius: 99px; background: rgba(255, 59, 59, 0.45); transition: background 0.2s, height 0.2s; }
        .sidebar-resizer:hover::after, .user-dashboard.resizing .sidebar-resizer::after { background: var(--accent-main); height: 84px; box-shadow: 0 0 10px var(--accent-main); }

        .sidebar-header { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-family: var(--font-display); font-size: 0.92rem; color: var(--text-muted); letter-spacing: 0.8px; padding: 0 4px 10px; border-bottom: 1px solid var(--card-border); margin-bottom: 2px; min-height: 38px; }
        .sidebar-header-left { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }
        .sidebar-title-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .sidebar-role-pill { font-family: var(--font-mono); font-size: 0.68rem; padding: 2px 7px; border-radius: 6px; background: rgba(255, 59, 59, 0.18); border: 1px solid var(--accent-main); color: var(--accent-light); font-weight: bold; flex-shrink: 0; }
        body.light-mode .sidebar-role-pill { color: var(--accent-dark); }
        .sidebar-ctrl-btns { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
        .btn-sidebar-ctrl { width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--card-border); background: var(--card-bg); color: var(--text-main); font-family: var(--font-mono); font-size: 0.85rem; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: border-color 0.2s, background 0.2s; }
        .btn-sidebar-ctrl:hover { border-color: var(--accent-main); background: rgba(255, 59, 59, 0.18); }

        .nav-item { width: 100%; padding: 12px 13px; border-radius: 13px; border: 1px solid var(--card-border); background: var(--card-bg); color: var(--text-main); font-family: var(--font-display); font-size: 0.94rem; letter-spacing: 0.6px; text-align: left; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px; transition: all 0.22s; }
        .nav-item:hover { border-color: var(--accent-main); }
        .nav-item.active { background: linear-gradient(90deg, var(--accent-dark), var(--accent-main)); border-color: var(--accent-main); color: white; box-shadow: 0 6px 20px rgba(255, 59, 59, 0.35); }
        .nav-left-wrap { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
        .nav-ico { width: 22px; text-align: center; font-size: 1rem; flex-shrink: 0; }
        .nav-label { white-space: normal; line-height: 1.18; word-break: break-word; }
        .user-dashboard.sidebar-wide .nav-label { white-space: nowrap; }
        .nav-tag { font-family: var(--font-mono); font-size: 0.68rem; background: rgba(0, 0, 0, 0.38); padding: 3px 7px; border-radius: 6px; flex-shrink: 0; }
        body.light-mode .nav-tag { background: rgba(18, 22, 34, 0.08); color: var(--text-main); }
        body.light-mode .nav-item.active .nav-tag { background: rgba(0, 0, 0, 0.3); color: #ffffff; }

        /* Estado cerrado / contraído del menú lateral (el lado derecho se adapta automáticamente) */
        .user-dashboard.sidebar-collapsed .user-sidebar { width: 72px !important; padding: 16px 8px 24px; }
        .user-dashboard.sidebar-collapsed .sidebar-title-text,
        .user-dashboard.sidebar-collapsed .sidebar-role-pill,
        .user-dashboard.sidebar-collapsed .nav-label,
        .user-dashboard.sidebar-collapsed .nav-tag,
        .user-dashboard.sidebar-collapsed #btnExpandSidebar { display: none; }
        .user-dashboard.sidebar-collapsed .sidebar-header { justify-content: center; padding-bottom: 10px; }
        .user-dashboard.sidebar-collapsed .nav-item { justify-content: center; padding: 12px 6px; }
        .user-dashboard.sidebar-collapsed .nav-left-wrap { justify-content: center; }

        .user-main-area { flex: 1; min-width: 0; max-width: 100%; padding: 66px 32px 40px; display: flex; justify-content: center; align-items: flex-start; overflow-y: auto; overflow-x: hidden; transition: all 0.25s ease; }
        .section-card { width: 100%; max-width: 900px; min-width: 0; overflow: hidden; transition: max-width 0.25s ease; }
        .user-dashboard.sidebar-collapsed .section-card { max-width: 1180px; }
        .section-title { color: var(--accent-light); font-family: var(--font-display); font-size: 1.9rem; margin-bottom: 18px; letter-spacing: 1px; }
        body.light-mode .section-title { color: var(--accent-dark); }
