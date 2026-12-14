async finishReg() {
        const data = {
            nombre: document.getElementById('regNombre').value,
            correo: document.getElementById('regCorreo').value.trim().toLowerCase(),
            password: document.getElementById('regPass').value,
            user_unico: document.getElementById('regUser').value,
            fecha_nac: 'G1.0'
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
