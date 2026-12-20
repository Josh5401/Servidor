const AudioTagWriter = (() => {
    const utf8Enc = new TextEncoder();
    const utf8Dec = new TextDecoder('utf-8');

    const u32BE = (n) => new Uint8Array([(n >>> 24) & 0xFF, (n >>> 16) & 0xFF, (n >>> 8) & 0xFF, n & 0xFF]);
    const u32LE = (n) => new Uint8Array([n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF]);
    const u24BE = (n) => new Uint8Array([(n >>> 16) & 0xFF, (n >>> 8) & 0xFF, n & 0xFF]);
    const toSynchsafe = (n) => new Uint8Array([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F]);
    const fromSynchsafe = (b0, b1, b2, b3) => ((b0 & 0x7F) << 21) | ((b1 & 0x7F) << 14) | ((b2 & 0x7F) << 7) | (b3 & 0x7F);

    function concatBytes(chunks) {
        const total = chunks.reduce((acc, c) => acc + c.length, 0);
        const out = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
            out.set(chunk, offset);
            offset += chunk.length;
        }
        return out;
    }

    function encodeUtf16LE(str, withBom = true) {
        const s = String(str);
        const out = new Uint8Array((withBom ? 2 : 0) + s.length * 2);
        let pos = 0;
        if (withBom) {
            out[pos++] = 0xFF;
            out[pos++] = 0xFE;
        }
        for (let i = 0; i < s.length; i++) {
            const code = s.charCodeAt(i);
            out[pos++] = code & 0xFF;
            out[pos++] = (code >> 8) & 0xFF;
        }
        return out;
    }

    async function resolveCover(portada) {
        if (!portada || typeof portada !== 'string') return null;
        try {
            if (portada.startsWith('data:')) {
                const match = portada.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
                if (!match) return null;
                const bin = atob(match[2]);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                return { mimeType: match[1], bytes };
            }
            const res = await fetch(portada);
            if (!res.ok) return null;
            const buf = await res.arrayBuffer();
            const mimeType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
            return { mimeType, bytes: new Uint8Array(buf) };
        } catch (e) {
            return null;
        }
    }

    function parseExistingVorbis(payload) {
        const entries = [];
        if (payload.length < 8) return entries;
        const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
        const vendorLen = view.getUint32(0, true);
        let pos = 4 + vendorLen;
        if (pos + 4 > payload.length) return entries;
        const count = view.getUint32(pos, true);
        pos += 4;
        for (let i = 0; i < count && pos + 4 <= payload.length; i++) {
            const len = view.getUint32(pos, true);
            pos += 4;
            if (pos + len > payload.length) break;
            const text = utf8Dec.decode(payload.subarray(pos, pos + len));
            pos += len;
            const eq = text.indexOf('=');
            if (eq > 0) {
                entries.push([text.slice(0, eq).toUpperCase(), text.slice(eq + 1)]);
            }
        }
        return entries;
    }

    function buildFlacVorbisBlock(existingEntries, meta) {
        const managedMap = {
            TITLE: meta.titulo,
            ARTIST: meta.artista,
            ALBUMARTIST: meta.album_artist,
            ALBUM: meta.album,
            DATE: meta.anio,
            GENRE: meta.genero,
            TRACKNUMBER: meta.num_cancion,
            DISCNUMBER: meta.num_disco,
            PRODUCER: meta.productor,
            COMMENT: meta.comentarios
        };
        const managedKeys = new Set(Object.keys(managedMap));
        managedKeys.add('ALBUM ARTIST');
        const kept = existingEntries.filter(([k]) => !managedKeys.has(k));

        for (const [key, val] of Object.entries(managedMap)) {
            if (val !== undefined && val !== null && String(val).trim() !== '') {
                kept.push([key, String(val).trim()]);
            }
        }

        const vendorBytes = utf8Enc.encode('Joshi Archive');
        const commentChunks = kept.map(([k, v]) => {
            const b = utf8Enc.encode(`${k}=${v}`);
            return concatBytes([u32LE(b.length), b]);
        });

        return concatBytes([
            u32LE(vendorBytes.length),
            vendorBytes,
            u32LE(commentChunks.length),
            ...commentChunks
        ]);
    }

    function buildFlacPictureBlock(cover) {
        const mimeBytes = utf8Enc.encode(cover.mimeType);
        return concatBytes([
            u32BE(3),
            u32BE(mimeBytes.length),
            mimeBytes,
            u32BE(0),
            u32BE(0),
            u32BE(0),
            u32BE(0),
            u32BE(0),
            u32BE(cover.bytes.length),
            cover.bytes
        ]);
    }

    function writeFlac(bytes, meta, cover) {
        let offset = 4;
        const blocks = [];
        let existingVorbis = [];

        while (offset + 4 <= bytes.length) {
            const header0 = bytes[offset];
            const isLast = (header0 & 0x80) !== 0;
            const type = header0 & 0x7F;
            const len = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
            const payload = bytes.subarray(offset + 4, offset + 4 + len);
            offset += 4 + len;

            if (type === 4) {
                existingVorbis = parseExistingVorbis(payload);
            } else if (type === 6 && cover) {
                continue;
            } else {
                blocks.push({ type, payload });
            }
            if (isLast) break;
        }

        blocks.push({ type: 4, payload: buildFlacVorbisBlock(existingVorbis, meta) });
        if (cover) {
            blocks.push({ type: 6, payload: buildFlacPictureBlock(cover) });
        }

        const outChunks = [bytes.subarray(0, 4)];
        blocks.forEach((blk, idx) => {
            const flag = idx === blocks.length - 1 ? 0x80 : 0x00;
            outChunks.push(new Uint8Array([flag | (blk.type & 0x7F)]));
            outChunks.push(u24BE(blk.payload.length));
            outChunks.push(blk.payload);
        });
        outChunks.push(bytes.subarray(offset));
        return concatBytes(outChunks);
    }

    function buildId3TextFrame(id, value) {
        if (value === undefined || value === null) return null;
        const str = String(value).trim();
        if (!str) return null;
        const payload = concatBytes([new Uint8Array([0x01]), encodeUtf16LE(str, true)]);
        return concatBytes([utf8Enc.encode(id), u32BE(payload.length), new Uint8Array([0, 0]), payload]);
    }

    function buildId3CommentFrame(value) {
        if (value === undefined || value === null) return null;
        const str = String(value).trim();
        if (!str) return null;
        const payload = concatBytes([
            new Uint8Array([0x01, 0x65, 0x6E, 0x67, 0xFF, 0xFE, 0x00, 0x00]),
            encodeUtf16LE(str, true)
        ]);
        return concatBytes([utf8Enc.encode('COMM'), u32BE(payload.length), new Uint8Array([0, 0]), payload]);
    }

    function buildId3ApicFrame(cover) {
        const mimeBytes = utf8Enc.encode(cover.mimeType);
        const payload = concatBytes([
            new Uint8Array([0x00]),
            mimeBytes,
            new Uint8Array([0x00, 0x03, 0x00]),
            cover.bytes
        ]);
        return concatBytes([utf8Enc.encode('APIC'), u32BE(payload.length), new Uint8Array([0, 0]), payload]);
    }

    function writeMp3(bytes, meta, cover) {
        let audioOffset = 0;
        const preservedFrames = [];
        const managedIds = new Set(['TIT2', 'TPE1', 'TPE2', 'TALB', 'TYER', 'TDRC', 'TCON', 'TRCK', 'TPOS', 'TPRO', 'COMM']);
        if (cover) managedIds.add('APIC');

        if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
            const version = bytes[3];
            const flags = bytes[5];
            const tagSize = fromSynchsafe(bytes[6], bytes[7], bytes[8], bytes[9]);
            const tagEnd = Math.min(10 + tagSize, bytes.length);
            audioOffset = tagEnd + ((flags & 0x10) ? 10 : 0);

            if ((version === 3 || version === 4) && (flags & 0x80) === 0) {
                let pos = 10;
                if (flags & 0x40) {
                    const extSize = version === 4
                        ? fromSynchsafe(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3])
                        : (4 + (((bytes[pos] << 24) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]) >>> 0));
                    pos += extSize;
                }
                while (pos + 10 <= tagEnd) {
                    if (bytes[pos] === 0) break;
                    const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
                    const size = version === 4
                        ? fromSynchsafe(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7])
                        : (((bytes[pos + 4] << 24) | (bytes[pos + 5] << 16) | (bytes[pos + 6] << 8) | bytes[pos + 7]) >>> 0);
                    if (size <= 0 || pos + 10 + size > tagEnd) break;

                    if (!managedIds.has(id)) {
                        preservedFrames.push(concatBytes([
                            bytes.subarray(pos, pos + 4),
                            u32BE(size),
                            bytes.subarray(pos + 8, pos + 10 + size)
                        ]));
                    }
                    pos += 10 + size;
                }
            }
        }

        const newFrames = [
            buildId3TextFrame('TIT2', meta.titulo),
            buildId3TextFrame('TPE1', meta.artista),
            buildId3TextFrame('TPE2', meta.album_artist),
            buildId3TextFrame('TALB', meta.album),
            buildId3TextFrame('TYER', meta.anio),
            buildId3TextFrame('TCON', meta.genero),
            buildId3TextFrame('TRCK', meta.num_cancion),
            buildId3TextFrame('TPOS', meta.num_disco),
            buildId3TextFrame('TPRO', meta.productor),
            buildId3CommentFrame(meta.comentarios),
            cover ? buildId3ApicFrame(cover) : null
        ].filter(Boolean);

        const allFrames = concatBytes([...preservedFrames, ...newFrames]);
        const header = concatBytes([
            new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]),
            toSynchsafe(allFrames.length)
        ]);

        return concatBytes([header, allFrames, bytes.subarray(audioOffset)]);
    }

    async function embed(arrayBuffer, meta, fallbackExt = '.mp3') {
        const bytes = new Uint8Array(arrayBuffer);
        const cover = await resolveCover(meta.portada);
        const isFlac = bytes.length >= 4 && bytes[0] === 0x66 && bytes[1] === 0x4C && bytes[2] === 0x61 && bytes[3] === 0x43;
        const isId3 = bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
        const isMpegSync = bytes.length >= 2 && bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0;
        const cleanFallback = fallbackExt.startsWith('.') ? fallbackExt.slice(1) : fallbackExt;

        if (isFlac) {
            return {
                blob: new Blob([writeFlac(bytes, meta, cover)], { type: 'audio/flac' }),
                ext: 'flac'
            };
        }
        if (isId3 || isMpegSync) {
            return {
                blob: new Blob([writeMp3(bytes, meta, cover)], { type: 'audio/mpeg' }),
                ext: 'mp3'
            };
        }
        return {
            blob: new Blob([bytes]),
            ext: cleanFallback || 'mp3'
        };
    }

    return { embed };
})();

Object.assign(app, {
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
            ? `<button type="button" class="btn-aud btn-aud-dl" onclick="app.downloadUserAudio(${a.id}, this)">${SVG_ICONS.downloadSm} DESCARGAR</button>`
            : `<button type="button" class="btn-aud btn-aud-dl locked" onclick="app.downloadUserAudio(${a.id}, this)" title="Inicia sesión para descargar">${SVG_ICONS.downloadSm} DESCARGAR (SESIÓN)</button>`;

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

    async downloadUserAudio(audioId, btn = null) {
        if (!this.currentUser) {
            this.showSessionNotice("Inicia sesión o regístrate desde tu Perfil para descargar audios.");
            this.view('settings');
            return;
        }
        const item = this.userAudiosCache.find(a => String(a.id) === String(audioId));
        if (!item) return;

        const src = this.photoUrl(item.audio_src);
        const extMatch = (item.filename || '').match(/\.[a-zA-Z0-9]+$/);
        const fallbackExt = extMatch ? extMatch[0] : '.mp3';
        const baseName = [item.artista, item.titulo].filter(Boolean).join(' - ') || 'audio';
        const safeBaseName = baseName.replace(/[\\/:*?"<>|]/g, '_').trim() || 'audio';

        const prevHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `${SVG_ICONS.downloadSm} PREPARANDO...`;
        }

        try {
            const resp = await fetch(src);
            if (!resp.ok) throw new Error('No se pudo descargar el audio');
            const buffer = await resp.arrayBuffer();
            const metaWithCover = {
                ...item,
                portada: item.portada ? this.photoUrl(item.portada) : ''
            };
            const { blob, ext } = await AudioTagWriter.embed(buffer, metaWithCover, fallbackExt);
            const cleanFileName = `${safeBaseName}.${ext}`;

            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = cleanFileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        } catch (e) {
            console.warn("Aviso al incrustar metadatos en descarga, usando descarga directa:", e);
            const a = document.createElement('a');
            a.href = src;
            a.download = `${safeBaseName}${fallbackExt}`;
            a.target = '_blank';
            document.body.appendChild(a);
            a.click();
            a.remove();
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = prevHtml;
            }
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

});
