// Ventana de código de acceso avanzado (port de administracion/partials/acceso_avanzado.blade.php).
// Uso: if (await window.AccesoAvanzado.asegurar()) { ... }
(function(){
if (window.AccesoAvanzado) return;
async function post(url, body){
    try {
        const r = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json','Accept':'application/json'}, body: JSON.stringify(body || {})});
        let j = {}; try { j = await r.json(); } catch(e){}
        return Object.assign({status:r.status}, j);
    } catch (e) { return {status:0, success:false, message:'No se pudo comunicar con el servidor.'}; }
}
let abierto = null;
window.AccesoAvanzado = {
    asegurar(){
        if (abierto) return abierto;
        abierto = new Promise(resolve => {
            const ov = document.createElement('div');
            ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
            ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:100000;display:flex;align-items:center;justify-content:center';
            ov.innerHTML = '<div style="background:#fff;color:#1a2836;border-radius:12px;padding:20px;max-width:420px;width:92%;font-size:13px">'
                + '<h4 style="margin:0 0 6px">Acceso avanzado</h4>'
                + '<div style="color:#64748b;margin-bottom:10px">Esta función es avanzada. Pida el código que llega al correo de control y escríbalo aquí. El acceso dura 2 horas.</div>'
                + '<button type="button" id="aaoEnviar" style="background:var(--primary,#3d8e8e);color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer">Enviar código al correo</button>'
                + '<input id="aaoCodigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Código de 6 dígitos" disabled style="width:100%;margin:10px 0;padding:8px;font-size:20px;letter-spacing:6px;text-align:center;border:1px solid #cfd6df;border-radius:8px">'
                + '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" id="aaoCancelar" style="background:#fff;color:#475569;border:1px solid #e2e8f0;border-radius:8px;padding:7px 14px;font-weight:600;cursor:pointer">Cancelar</button>'
                + '<button type="button" id="aaoValidar" style="background:var(--primary-dark,#3d8e8e);color:#fff;border:none;border-radius:8px;padding:7px 16px;font-weight:700;cursor:pointer" disabled>Validar</button></div><div id="aaoMsg" style="margin-top:10px"></div></div>';
            document.body.appendChild(ov);
            const q = s => ov.querySelector(s);
            const msg = (t, ok) => { q('#aaoMsg').textContent = t; q('#aaoMsg').style.cssText = 'margin-top:10px;padding:6px 10px;border-radius:6px;background:' + (ok ? '#e6f7ec' : '#fdecea') + ';color:' + (ok ? '#1a7a3f' : '#922b21'); };
            const cerrar = ok => { ov.remove(); abierto = null; resolve(ok); };
            q('#aaoCancelar').onclick = () => cerrar(false);
            q('#aaoEnviar').onclick = async () => {
                q('#aaoEnviar').disabled = true; const r = await post('/api/acceso-avanzado/solicitar'); msg(r.message || 'Error', r.success);
                if (r.success) { q('#aaoCodigo').disabled = false; q('#aaoValidar').disabled = false; q('#aaoCodigo').focus(); }
                setTimeout(() => { q('#aaoEnviar').disabled = false; }, r.success ? 60000 : 4000);
            };
            const validar = async () => {
                const c = q('#aaoCodigo').value.replace(/\D/g, ''); if (c.length !== 6) { msg('Escriba los 6 dígitos.', false); return; }
                q('#aaoValidar').disabled = true; const r = await post('/api/acceso-avanzado/verificar', {codigo: c});
                if (r.success) { msg(r.message, true); setTimeout(() => cerrar(true), 500); } else { msg(r.message || 'Error', false); q('#aaoValidar').disabled = false; }
            };
            q('#aaoValidar').onclick = validar;
            q('#aaoCodigo').addEventListener('keydown', e => { if (e.key === 'Enter') validar(); });
        });
        return abierto;
    }
};
})();
