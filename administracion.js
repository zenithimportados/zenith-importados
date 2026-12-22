// Finanzas, registro de compras y ficha de despacho. Requiere administracion.sql.
(function () {
  const prevRender = render;
  let purchases = [], financeOrders = [], missing = false;
  const val = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const n = x => Number(x || 0), fmt = x => "$" + n(x).toLocaleString("es-AR");
  async function loadFinance() {
    const [p, o] = await Promise.all([
      sb.from("purchases").select("*, products(name)").order("purchased_at", {ascending:false}).limit(500),
      sb.from("orders").select("id,code,created_at,total,status,items,shipping_cost").order("created_at", {ascending:false}).limit(500)
    ]);
    missing = !!p.error || !!o.error; purchases = p.data || []; financeOrders = o.data || [];
  }
  const confirmed = financeOrders.filter(o => ["pagado","preparando","entregado"].includes(o.status));
  function financeView() {
    if (missing) return `<div class="box"><b>Falta preparar la base de datos.</b><p>Ejecutá el archivo <b>administracion.sql</b> en Supabase → SQL Editor → Run y recargá el panel.</p></div>`;
    const invested = purchases.reduce((s,p)=>s+n(p.total),0), recovered = confirmed.reduce((s,o)=>s+n(o.total),0);
    const costs = purchases.reduce((s,p)=>s+n(p.total),0), result = recovered-costs;
    const sold = confirmed.length;
    return `<div class="box"><h2 style="margin-top:0">Resumen financiero</h2><p class="sub">Los ingresos se cuentan cuando el pedido está Pagado, Preparando o Entregado. Los pedidos pendientes y cancelados no se cuentan como dinero recibido.</p>
      <div class="two"><div><span class="sub">Capital invertido registrado</span><h2>${fmt(invested)}</h2></div><div><span class="sub">Ventas cobradas registradas</span><h2>${fmt(recovered)}</h2></div><div><span class="sub">Resultado frente a compras registradas</span><h2 class="${result<0?'z':''}">${fmt(result)}</h2></div><div><span class="sub">Pedidos cobrados</span><h2>${sold}</h2></div></div>
      <p class="sub">El resultado es ventas cobradas menos compras/gastos cargados; no equivale a ganancia contable neta si faltan costos, comisiones, impuestos u otros gastos.</p></div>
      <div class="box"><h2 style="margin-top:0">Registrar una compra o gasto</h2><form id="purchase-form">
      <label>Descripción<input name="description" maxlength="120" required placeholder="Ej: Compra de shorts Jordan Diamond"></label>
      <label>Producto asociado (opcional)<select name="product_id"><option value="">Sin asociar</option>${products.map(p=>`<option value="${val(p.id)}">${val(p.name)}</option>`).join("")}</select></label><label>Talle y color al que sumar stock (opcional)<select name="variant_id"><option value="">No modificar stock</option>${products.flatMap(p=>(p.variants||[]).map(v=>`<option value="${val(v.id)}">${val(p.name)} · ${val(v.size)} · ${val(v.color)} (actual: ${n(v.qty)})</option>`)).join("")}</select></label>
      <div class="two"><label>Cantidad de unidades<input name="quantity" type="number" min="0" step="1" value="0" required></label><label>Costo por unidad ($)<input name="unit_cost" type="number" min="0" step="1" value="0" required></label></div>
      <div class="two"><label>Envío del proveedor ($)<input name="shipping_cost" type="number" min="0" step="1" value="0"></label><label>Otros gastos ($)<input name="other_cost" type="number" min="0" step="1" value="0"></label></div>
      <div class="two"><label>Fecha de compra<input name="purchased_at" type="date" value="${new Date().toLocaleDateString('en-CA')}"></label><label>Notas<input name="notes" maxlength="300"></label></div>
      <p><b>Total de esta compra: <span id="purchase-total">$0</span></b></p><button class="b p" type="submit">Guardar inversión</button></form></div>
      <div class="box"><h2 style="margin-top:0">Historial de compras e inversiones</h2>${purchases.length?`<table><tr><th>Fecha / detalle</th><th>Unid.</th><th>Total</th></tr>${purchases.map(p=>`<tr><td>${val(p.purchased_at)}<br><b>${val(p.description)}</b>${p.products?.name?`<br><span class="sub">${val(p.products.name)}</span>`:""}</td><td>${n(p.quantity)}</td><td>${fmt(p.total)}</td></tr>`).join("")}</table>`:"<p>Todavía no cargaste compras. Agregá las inversiones reales para que el resumen sea correcto.</p>"}</div>
      <div class="box"><h2 style="margin-top:0">Ventas contabilizadas</h2>${confirmed.length?`<table><tr><th>Pedido</th><th>Estado</th><th>Total</th></tr>${confirmed.map(o=>`<tr><td>#${val(o.code)}<br><span class="sub">${new Date(o.created_at).toLocaleDateString('es-AR')}</span></td><td>${val(STATUS[o.status]||o.status)}</td><td>${fmt(o.total)}</td></tr>`).join("")}</table>`:"<p>No hay pedidos cobrados registrados.</p>"}</div>`;
  }
  const originalOrders = viewOrders;
  viewOrders = function () {
    const html = originalOrders();
    return html.replace(/<div class="box" data-oid="([^"]+)">/g, (m,id) => {
      const o = orders.find(x=>String(x.id)===id) || {};
      return `<div class="box" data-oid="${id}">`;
    }).replace(/<label>Estado<select class="st">/g, (m) => m);
  };
  function addShippingEditor() {
    document.querySelectorAll('#view [data-oid]').forEach(box => {
      if (box.querySelector('.shipping-editor')) return;
      const o = orders.find(x=>String(x.id)===box.dataset.oid); if (!o || String(o.delivery||'').toLowerCase().indexOf('env')<0) return;
      const field=(label,key,type='text')=>`<label>${label}<input class="ship-${key}" type="${type}" value="${val(o[key]??'')}"></label>`;
      const editor=document.createElement('details'); editor.className='box shipping-editor';
      editor.innerHTML=`<summary>Datos de envío · Correo Argentino</summary><p class="sub">Completá los datos del destinatario y las medidas del paquete. Consultá el precio en Correo Argentino e ingresalo; el seguimiento puede quedar vacío hasta que te lo entreguen.</p>
      ${field('Nombre y apellido del destinatario','recipient_name')}${field('DNI','recipient_dni')}${field('Email','recipient_email','email')}
      <div class="two">${field('Código postal','recipient_postal_code')}${field('Provincia','recipient_province')}${field('Localidad','recipient_city')}${field('Calle','recipient_street')}${field('Número','recipient_number')}${field('Piso','recipient_floor')}${field('Departamento','recipient_apartment')}</div>
      <div class="two">${field('Peso (gramos)','package_weight','number')}${field('Largo (cm)','package_length','number')}${field('Ancho (cm)','package_width','number')}${field('Alto (cm)','package_height','number')}</div>
      <div class="two">${field('Costo cotizado del envío ($)','shipping_cost','number')}${field('Servicio / modalidad','shipping_service')}</div>
      ${field('Número de seguimiento (opcional)','shipping_tracking')}
      <label>Notas del envío<textarea class="ship-shipping_notes" rows="2">${val(o.shipping_notes||'')}</textarea></label>
      <button type="button" class="b p" data-a="save-shipping">Guardar datos del envío</button>`;
      box.appendChild(editor);
    });
  }
  const renderWrap = render;
  render = function () {
    if (tab === 'finanzas') { document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===tab)); $('#view').innerHTML='<p>Cargando finanzas…</p>'; loadFinance().then(()=>{if(tab==='finanzas')$('#view').innerHTML=financeView();}); return; }
    renderWrap(); if(tab==='pedidos') addShippingEditor();
  };
  $('#nav').insertAdjacentHTML('beforeend','<button data-t="finanzas">Finanzas</button>');
  const prevLoad = loadAll;
  loadAll = async function(){ await prevLoad(); if(tab==='pedidos') addShippingEditor(); };
  $('#view').addEventListener('input',e=>{ if(e.target.closest('#purchase-form')) { const f=$('#purchase-form'),g=k=>n(f.elements[k].value); $('#purchase-total').textContent=fmt(g('quantity')*g('unit_cost')+g('shipping_cost')+g('other_cost')); }});
  $('#view').addEventListener('submit',async e=>{
    if(e.target.id!=='purchase-form')return; e.preventDefault(); const f=e.target,g=k=>f.elements[k].value;
    const args={p_description:g('description').trim(),p_product_id:g('product_id')||null,p_variant_id:g('variant_id')||null,p_quantity:n(g('quantity')),p_unit_cost:n(g('unit_cost')),p_shipping_cost:n(g('shipping_cost')),p_other_cost:n(g('other_cost')),p_purchased_at:g('purchased_at')||new Date().toISOString().slice(0,10),p_notes:g('notes').trim()};
    if(!args.p_description)return toast('Escribí el detalle de la compra.',true);
    const {error}=await sb.rpc('register_purchase',args); if(error)return toast(error.message,true); toast(args.p_variant_id?'Compra guardada y stock actualizado.':'Inversión guardada.'); await loadAll(); await loadFinance(); $('#view').innerHTML=financeView();
  });
  $('#view').addEventListener('click',async e=>{
    if(e.target.dataset.a!=='save-shipping')return; const box=e.target.closest('[data-oid]'), id=box.dataset.oid;
    const keys=['recipient_name','recipient_dni','recipient_email','recipient_postal_code','recipient_province','recipient_city','recipient_street','recipient_number','recipient_floor','recipient_apartment','package_weight','package_length','package_width','package_height','shipping_cost','shipping_service','shipping_tracking','shipping_notes'];
    const row={}; keys.forEach(k=>{const el=box.querySelector('.ship-'+k);if(el)row[k]=el.value.trim()===''?null:el.value.trim();});
    ['package_weight','package_length','package_width','package_height','shipping_cost'].forEach(k=>{if(row[k]!==null)row[k]=Number(row[k]);});
    if(['package_weight','package_length','package_width','package_height','shipping_cost'].some(k=>row[k]!==null&&(!Number.isFinite(row[k])||row[k]<0)))return toast('Revisá peso, medidas y costo del envío.',true);
    e.target.disabled=true; const {error}=await sb.from('orders').update(row).eq('id',id);e.target.disabled=false;
    if(error)return toast('No se pudieron guardar los datos. ¿Ejecutaste administracion.sql? '+error.message,true); toast('Datos del envío guardados.');
  });
})();
