const app = {
    currentUser: null,
    lastView: 'authView',
    tempAuth: null,

    init() { console.log("Logic System General 2.0 Online"); },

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
            fecha_nac: 'G2.0'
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
            const path = `/uploads/${res.foto}?t=${Date.now()}`;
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
            this.sync();
        } else { alert("Error de acceso"); }
    },

    sync() {
        document.getElementById('topIcon').classList.remove('hidden');
        const path = `/uploads/${this.currentUser.foto}`;
        document.getElementById('topIcon').src = path;
        document.getElementById('setFoto').src = path;
        document.getElementById('setNombre').innerText = this.currentUser.nombre;
        document.getElementById('setUserRank').innerText = this.currentUser.tipo.toUpperCase();
        document.getElementById('authView').classList.add('hidden');
        if (this.currentUser.tipo === 'admin') { this.view('admin'); this.loadCode(); }
        else { this.view('userPanel'); }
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

    async loadCode() {
        const file = document.getElementById('fileSel').value;
        const editorBox = document.getElementById('codeEditorContainer');
        const usersBox = document.getElementById('usersListContainer');

        if (file === 'users') {
            editorBox.classList.add('hidden');
            usersBox.classList.remove('hidden');
            await this.loadUsers();
            return;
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

    async loadUsers() {
        const tbody = document.getElementById('usersTableBody');
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Cargando usuarios...</td></tr>';

        const res = await fetch('/api/admin/users', { method: 'POST' }).then(r => r.json());
        if (res.status === 'success') {
            tbody.innerHTML = res.users.map(u => `
                <tr>
                    <td>#${u.id}</td>
                    <td><img src="/uploads/${u.foto || 'default.png'}" class="table-avatar"></td>
                    <td>${u.nombre}</td>
                    <td style="color:var(--blue-light);">@${u.user_unico}</td>
                    <td>${u.correo}</td>
                    <td><span class="badge-rank ${u.rango.toLowerCase() === 'admin' ? 'badge-admin' : 'badge-user'}">${u.rango.toUpperCase()}</span></td>
                    <td>${u.fecha_nac || 'G1.0'}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">Error: ${res.message}</td></tr>`;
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
