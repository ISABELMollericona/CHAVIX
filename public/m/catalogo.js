'use strict';
/* CHAVIX Móvil — gestión de productos (alta, edición, estado) y movimientos de inventario. */

const num0 = v => (v === null || v === undefined || v === '' ? '' : v);

/* Botones en el detalle del producto: editar y activar/desactivar */
window.accionesProducto = async p => {
  const main = $('main');
  main.insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:14px"><div style="display:flex;gap:8px;flex-wrap:wrap">
    <a class="btn" href="#/producto-editar/${p.id}">${ico('edit')} Editar producto</a><button class="btn ghost" id="p-est">${String(p.estado).toUpperCase() === 'INACTIVO' ? 'Activar' : 'Desactivar'}</button></div><div class="err" id="p-e"></div></div>`);
  $('#p-est').onclick = async () => {
    const act = String(p.estado).toUpperCase() !== 'INACTIVO';
    if (!confirm(act ? '¿Desactivar este producto? No se podrá vender ni comprar.' : '¿Activar este producto?')) return;
    try { const r = await apiPost(`/productos/${p.id}/estado`, {}); toast(r.message || 'Listo'); render(); } catch (e) { $('#p-e').textContent = msgError(e); }
  };
};

/* ---------- formulario de producto (nuevo / editar) ---------- */
async function viewProductoForm(id) {
  const app = $('#app'); const nuevo = !id; const titulo = nuevo ? 'Nuevo producto' : 'Editar producto';
  app.innerHTML = shell('productos', titulo, loading); bindShell();
  let cat, ed = null;
  try { cat = await api('/catalogos'); if (!nuevo) ed = await api(`/productos/${encodeURIComponent(id)}/editar`); } catch (e) { app.innerHTML = shell('productos', titulo, errBox(e.message)); return bindShell(); }
  const c = ed ? ed.campos : {}; const fl = ed ? ed.flags : { Control_inventario: 1, mostrar_en_tienda: 1 };
  // si el valor guardado ya está inactivo no viene en la lista: se conserva para no borrarlo al guardar
  const actual = (lista, sel) => sel && !lista.some(x => String(x.id) === String(sel)) ? `<option value="${esc(String(sel))}" selected>(inactivo)</option>` : '';
  const opt = (lista, sel, vacio) => `<option value="">${vacio}</option>` + actual(lista, sel) + lista.map(x => `<option value="${x.id}" ${String(x.id) === String(sel) ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('');
  const inp = (n, l, tipo = 'text', extra = '') => `<label>${l}</label><input class="input" data-f="${n}" type="${tipo}" ${tipo === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} value="${esc(num0(c[n]))}" ${extra}>`;
  const flag = (k, l) => `<label class="chk"><input type="checkbox" data-fl="${k}" ${fl[k] ? 'checked' : ''}> ${l}</label>`;
  app.innerHTML = shell('productos', titulo, `<button class="back" onclick="history.back()">${ico('left')} Volver</button><div class="two">
    <div class="card"><h2 style="margin-bottom:6px">Datos del producto</h2>
      ${inp('codigo', 'Código *', 'text', 'maxlength="25"')}${inp('Nombre_comercial', 'Nombre comercial *')}${inp('Nombre_generico', 'Nombre genérico')}${inp('Concentracion', 'Concentración')}${inp('Presentacion', 'Presentación')}${inp('Cod_barrras', 'Código de barras', 'text', 'maxlength="45"')}
      <label>Marca (línea) * <small>(o laboratorio)</small></label><select class="input" data-f="id_marca">${opt(cat.marcas, c.id_marca, '— Sin marca —')}</select>
      <label>Laboratorio * <small>(o marca)</small></label><select class="input" data-f="id_laboratorio">${opt(cat.laboratorios, c.id_laboratorio, '— Sin laboratorio —')}</select>
      <label>Forma farmacéutica</label><select class="input" data-f="id_forma_farmaceutica">${opt(cat.formas, c.id_forma_farmaceutica, '— Seleccionar —')}</select>
      <label>Unidad de medida</label><select class="input" data-f="id_unidad_medida">${opt(cat.unidades, c.id_unidad_medida, '— Seleccionar —')}</select>
      <label>Subcategoría</label><select class="input" data-f="id_subcategoria"><option value="">— Seleccionar —</option>${actual(cat.subcategorias, c.id_subcategoria)}${cat.subcategorias.map(x => `<option value="${x.id}" ${String(x.id) === String(c.id_subcategoria) ? 'selected' : ''}>${esc(x.categoria)} › ${esc(x.nombre)}</option>`).join('')}</select></div>
    <div class="card"><h2 style="margin-bottom:6px">Precios y stock</h2>
      ${inp('Precio_compra', 'Precio de compra (Bs)', 'number')}${inp('Precio_venta', 'Precio de venta (Bs)', 'number')}
      ${inp('Cantidad_minima_inventario', 'Stock mínimo (alerta)', 'number', 'step="1"')}${inp('Cantidad_maxima_inventario', 'Stock máximo', 'number', 'step="1"')}${inp('Alerta_caducidad_dias', 'Alerta de vencimiento (días)', 'number', 'step="1"')}
      <div style="margin-top:6px">${flag('Control_inventario', 'Controlar inventario')}${flag('Receta_medica', 'Requiere receta médica')}${flag('Medicamento_controlado', 'Medicamento controlado')}${flag('Favorito', 'Favorito')}${flag('Granel', 'Se vende a granel')}${flag('Solo_compra', 'Solo compra (no se vende)')}${flag('mostrar_en_tienda', 'Mostrar en tienda')}</div>
      <div class="err" id="pf-e"></div><button class="btn block" id="pf-go">${nuevo ? 'Guardar producto' : 'Guardar cambios'}</button></div></div>`);
  bindShell();
  // "＋ Nueva" junto a cada selector: crea el elemento y lo deja seleccionado sin perder lo ya escrito
  const ALTAS = { id_marca: ['marca', 'marcas', 'Nueva marca'], id_laboratorio: ['laboratorio', 'laboratorios', 'Nuevo laboratorio'], id_forma_farmaceutica: ['forma', 'formas', 'Nueva forma farmacéutica'], id_unidad_medida: ['unidad', 'unidades', 'Nueva unidad de medida'] };
  // Subcategoría: pide también la categoría (que se puede crear aquí mismo)
  const selSub = app.querySelector('[data-f="id_subcategoria"]');
  if (selSub) {
    const bc = document.createElement('button'); bc.type = 'button'; bc.className = 'link'; bc.textContent = '＋ Nueva categoría'; bc.style.cssText = 'display:inline-block;margin:4px 14px 0 0';
    const bs2 = document.createElement('button'); bs2.type = 'button'; bs2.className = 'link'; bs2.textContent = '＋ Nueva subcategoría'; bs2.style.cssText = 'display:inline-block;margin:4px 0 0';
    selSub.insertAdjacentElement('afterend', bs2); selSub.insertAdjacentElement('afterend', bc);
    const recargarSub = async nombre => { const c2 = await api('/catalogos'); cat.subcategorias = c2.subcategorias; selSub.innerHTML = '<option value="">— Seleccionar —</option>' + c2.subcategorias.map(x => `<option value="${x.id}">${esc(x.categoria)} › ${esc(x.nombre)}</option>`).join(''); const n = nombre && c2.subcategorias.find(x => x.nombre.toLowerCase() === nombre.toLowerCase()); if (n) selSub.value = n.id; return c2; };
    bc.onclick = () => hojaForm('Nueva categoría', [{ n: 'nombre', l: 'Nombre', req: true }], 'Crear', async d => { await apiPost('/catalogos/categoria', { nombre: d.nombre.trim() }); toast('Categoría creada: ' + d.nombre.trim()); });
    bs2.onclick = async () => { let c2; try { c2 = await api('/catalogos'); } catch (e) { return toast(msgError(e)); } hojaForm('Nueva subcategoría', [{ n: 'id_categoria', l: 'Categoría', t: 'select', req: true, opts: [['', '— Seleccionar —'], ...c2.categorias.map(x => [x.id, x.nombre])] }, { n: 'nombre', l: 'Nombre', req: true }], 'Crear', async d => { await apiPost('/catalogos/subcategoria', { id_categoria: +d.id_categoria, nombre: d.nombre.trim() }); await recargarSub(d.nombre.trim()); toast('Subcategoría creada'); }); };
  }
  Object.entries(ALTAS).forEach(([campo, [ruta, lista, titulo]]) => {
    const sel = app.querySelector(`[data-f="${campo}"]`); if (!sel) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'link'; b.textContent = '＋ ' + titulo; b.style.cssText = 'display:block;margin:4px 0 0';
    sel.insertAdjacentElement('afterend', b);
    b.onclick = () => hojaForm(titulo, [{ n: 'nombre', l: 'Nombre', req: true }], 'Crear', async d => {
      await apiPost('/catalogos/' + ruta, { nombre: d.nombre.trim() });
      const cat2 = await api('/catalogos'); const nuevoItem = (cat2[lista] || []).find(x => x.nombre.toLowerCase() === d.nombre.trim().toLowerCase());
      if (nuevoItem) { sel.innerHTML = '<option value="">—</option>' + cat2[lista].map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join(''); sel.value = nuevoItem.id; }
      toast('Creado: ' + d.nombre.trim());
    });
  });
  $('#pf-go').onclick = async () => {
    const e = $('#pf-e'); e.textContent = '';
    const body = { ...c }; // se conserva todo lo que el móvil no muestra (datos fiscales, etc.)
    const enForm = new Set();
    app.querySelectorAll('[data-f]').forEach(i => { body[i.dataset.f] = i.value; enForm.add(i.dataset.f); }); // vacío = '' para poder borrar un dato opcional
    if (!String(body.codigo || '').trim() || !String(body.Nombre_comercial || '').trim()) return (e.textContent = 'Código y nombre comercial son obligatorios.');
    if (!body.id_marca && !body.id_laboratorio) return (e.textContent = 'Elija una marca o un laboratorio.');
    if (+body.Precio_venta > 0 && +body.Precio_compra > 0) body.Margen_utilidad = Math.round(((+body.Precio_venta - +body.Precio_compra) / +body.Precio_compra) * 10000) / 100;
    // Se envían todas las casillas (1/0): al editar, lo que no llega el servidor no lo toca y no se podría desmarcar.
    ['Control_inventario', 'Receta_medica', 'Medicamento_controlado', 'Favorito', 'Granel', 'Solo_compra', 'mostrar_en_tienda'].forEach(k => delete body[k]);
    app.querySelectorAll('[data-fl]').forEach(i => { body[i.dataset.fl] = i.checked ? 1 : 0; });
    // La categoría acompaña a la subcategoría elegida.
    const sub = (cat.subcategorias || []).find(x => String(x.id) === String(body.id_subcategoria));
    if (sub?.id_categoria) body.id_categoria = sub.id_categoria;
    // Los textos opcionales van como cadena vacía (en la base no admiten NULL); el resto de vacíos no se envía.
    ['Nombre_generico', 'Concentracion', 'Presentacion', 'Accion_terapeutica', 'Cod_barrras', 'registro_sanitario', 'Cod_nandina'].forEach(k => { if (body[k] === null || body[k] === undefined) body[k] = ''; });
    Object.keys(body).forEach(k => { if (body[k] === null && !enForm.has(k)) delete body[k]; });
    $('#pf-go').disabled = true;
    try {
      const r = await apiPost(nuevo ? '/productos' : `/productos/${id}/actualizar`, body);
      toast(r.message || 'Guardado'); location.hash = nuevo ? '#/productos' : `#/producto/${id}`;
    } catch (er) { e.textContent = msgError(er); $('#pf-go').disabled = false; }
  };
}

/* ---------- movimientos de inventario ---------- */
function viewMovimientos() {
  const tipo = store.get('mov_tipo', '');
  viewLista({ tab: 'movimientos', title: 'Movimientos', path: `/movimientos?tipo=${tipo}`, ph: 'Producto, documento o lote', empty: 'No hay movimientos',
    extra: `<div style="display:flex;gap:8px;margin:0 0 12px;flex-wrap:wrap"><a class="btn" href="#/inv-ingreso" style="flex:1">＋ Ingreso</a><a class="btn ghost" href="#/inv-salida" style="flex:1">− Salida</a><a class="btn ghost" href="#/inv-descarte" style="flex:1">Descartar lote</a></div><div class="tabs">${[['', 'Todos'], ['INGRESO', 'Ingresos'], ['SALIDA', 'Salidas']].map(([k, l]) => `<button data-t="${k}" class="${tipo === k ? 'on' : ''}">${l}</button>`).join('')}</div>`,
    row: m => `<div class="row"><div class="main"><div class="t">${esc(nomP(m.producto || 'Producto', m.Concentracion))}</div><div class="s">${esc(m.subtipo || m.motivo || '')} · ${fechaHora(m.created_at)}${m.numero_lote ? ' · lote ' + esc(m.numero_lote) : ''}${m.usuario ? ' · ' + esc(m.usuario) : ''}</div></div>
      <div class="r"><b style="color:${m.tipo === 'INGRESO' ? 'var(--c-good)' : 'var(--c-bad)'}">${m.tipo === 'INGRESO' ? '+' : '−'}${num(m.cantidad)}</b><span class="s">${num(m.stock_anterior)} → ${num(m.stock_posterior)}</span></div></div>` });
  document.querySelectorAll('.tabs [data-t]').forEach(b => (b.onclick = () => { store.set('mov_tipo', b.dataset.t); viewMovimientos(); }));
}

Object.assign(window.RUTAS, { 'producto-nuevo': () => viewProductoForm(null), 'producto-editar': id => viewProductoForm(id), movimientos: viewMovimientos });
