/* Finanzas - Zenith Importados. Cargar después de admin.js */
(() => {
  const originalRender = window.render;
  // admin.js declara estas variables en el ámbito global de scripts clásicos.
  const moneyF = n => '$' + Number(n || 0).toLocaleString('es-AR');
  const escF = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let financeRows = [], financeBatches = [], financeSales = [], financeLoading = false;
  const style = document.createElement('style');
  style.textContent = `
    .fin-wrap{display:grid;gap:14px}.fin-card{background:#fff;border:1px solid #d9d3c5;padding:14px;margin:12px 0}
    .fin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.fin-grid label{display:block;font-size:13px;font-weight:600}
    .fin-grid input,.fin-grid select,.fin-card input,.fin-card select,.fin-card textarea{width:100%;padding:9px;border:1px solid #d9d3c5;margin-top:4px;background:white}
    .fin-line{border:1px solid #d9d3c5;padding:12px;margin:12px 0;background:#faf9f6}.fin-total{font-size:18px;font-weight:700}
    .fin-muted{font-size:13px;color:#625f58}.fin-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .fin-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.fin-kpi{background:#f2ede2;padding:12px}.fin-kpi b{display:block;font-size:18px}
    @media(max-width:560px){.fin-grid,.fin-kpis{grid-template-columns:1fr 1fr}}
  `;
  document.head.appendChild(style);

  function addNav() {
    const nav = document.querySelector('#nav');
    if (nav && !nav.querySelector('[data-t="finanzas"]')) {
      const b = document.createElement('button'); b.dataset.t = 'finanzas'; b.textContent = 'Finanzas'; nav.appendChild(b);
    }
  }
  function linesMarkup() {
    const productsList = (products || []).map(p => `<option value="${escF(p.id)}">${escF(p.name)}</option>`).join('');
    return `<div class="fin-lines">${financeRows.map((r,i) => {
      const p = (products || []).find(x => String(x.id) === String(r.product_id));
      const vars = p?.variants || [];
      return `<section class="fin-line" data-fin-line="${i}"><div class="fin-actions" style="justify-content:space-between"><strong>Producto ${i+1}</strong><button type="button" class="b d" data-fin-remove="${i}">Quitar</button></div>
        <label>Producto<select data-fin-field="product_id"><option value="">Elegir producto</option>${productsList}</select></label>
        <label>Talle y color<select data-fin-field="variant_id"><option value="">Elegir variante</option>${vars.map(v=>`<option value="${escF(v.id)}">${escF(v.size)} · ${escF(v.color)} (stock actual: ${Number(v.qty||0)})</option>`).join('')}</select></label>
        <div class="fin-grid">
          <label>Unidades compradas<input data-fin-field="purchased_quantity" type="number" min="0" step="1" value="${r.purchased_quantity}"></label>
          <label>Stock físico actual<input data-fin-field="stock_after_purchase" type="number" min="0" step="1" value="${r.stock_after_purchase}"></label>
          <label>Costo por unidad ($)<input data-fin-field="unit_cost" type="number" min="0" step="1" value="${r.unit_cost}"></label>
          <label>Precio de venta por unidad ($)<input data-fin-field="sale_unit_price" type="number" min="0" step="1" value="${r.sale_unit_price}"></label>
          <label>Envío del proveedor ($)<input data-fin-field="shipping_cost" type="number" min="0" step="1" value="${r.shipping_cost}"></label>
          <label>Otros gastos ($)<input data-fin-field="other_cost" type="number" min="0" step="1" value="${r.other_cost}"></label>
        </div>
        <p class="fin-muted">Ventas calculadas: <b>${Math.max(0,Number(r.purchased_quantity||0)-Number(r.stock_after_purchase||0))}</b> unidades · Inversión: <b>${moneyF(Number(r.purchased_quantity||0)*Number(r.unit_cost||0)+Number(r.shipping_cost||0)+Number(r.other_cost||0))}</b></p>
      </section>`;
    }).join('')}</div>`;
  }
  function financeView() {
    const totalBought = financeRows.reduce((a,r)=>a+Number(r.purchased_quantity||0),0);
    const totalStock = financeRows.reduce((a,r)=>a+Number(r.stock_after_purchase||0),0);
    const totalInvestment = financeRows.reduce((a,r)=>a+Number(r.purchased_quantity||0)*Number(r.unit_cost||0)+Number(r.shipping_cost||0)+Number(r.other_cost||0),0);
    return `<div class="fin-wrap"><h2>Finanzas e inversiones</h2>
      <p class="fin-muted">Registrá una compra, incluso con varios productos o variantes. Las ventas se calculan comparando unidades compradas con el stock físico actual.</p>
      <div class="fin-kpis"><div class="fin-kpi">Unidades compradas<b>${totalBought}</b></div><div class="fin-kpi">Stock actual<b>${totalStock}</b></div><div class="fin-kpi">Inversión<b>${moneyF(totalInvestment)}</b></div></div>
      <form id="fin-form" class="fin-card"><h3>Nueva compra / inversión</h3>
        <label>Nombre o descripción<input name="description" required maxlength="120" placeholder="Ej: Compra Jordan Diamond 2026 y 2027"></label>
        <div class="fin-grid"><label>Fecha de compra<input name="purchased_at" type="date" value="${new Date().toISOString().slice(0,10)}"></label><label>Fecha estimada/real de ventas<input name="sold_at" type="date" value="${new Date().toISOString().slice(0,10)}"></label></div>
        <label>Notas (opcional)<textarea name="notes" rows="2" maxlength="500"></textarea></label>
        ${linesMarkup()}
        <div class="fin-actions"><button type="button" class="b" id="fin-add">+ Agregar otro producto</button><button class="b p" type="submit">Guardar compra y actualizar stock</button></div>
        <p class="fin-muted">Importante: el stock físico indicado se establece como stock final. La diferencia se registra como venta histórica; no se vuelve a descontar del stock.</p>
      </form>
      <div class="fin-card"><h3>Compras registradas</h3>${financeBatches.length ? `<table><thead><tr><th>Compra</th><th>Fecha</th><th>Inversión</th></tr></thead><tbody>${financeBatches.map(b=>`<tr><td>${escF(b.description)}</td><td>${escF(b.purchased_at)}</td><td>${moneyF(b.total_investment)}</td></tr>`).join('')}</tbody></table>` : '<p class="fin-muted">Todavía no hay compras registradas.</p>'}</div>
      <div class="fin-card"><h3>Ventas históricas calculadas</h3>${financeSales.length ? `<table><thead><tr><th>Fecha</th><th>Producto</th><th>Unidades</th><th>Total</th></tr></thead><tbody>${financeSales.map(s=>`<tr><td>${escF(s.sold_at)}</td><td>${escF(s.product_name||'Producto')}</td><td>${s.quantity}</td><td>${moneyF(s.total)}</td></tr>`).join('')}</tbody></table>` : '<p class="fin-muted">Todavía no hay ventas calculadas.</p>'}</div>
    </div>`;
  }
  async function loadFinance() {
    if (financeLoading) return; financeLoading = true;
    try {
      const [b,i,s] = await Promise.all([
        sb.from('finance_purchase_batches').select('*').order('created_at',{ascending:false}).limit(100),
        sb.from('finance_purchase_items').select('investment_total'),
        sb.from('finance_historical_sales').select('*, products(name)').order('sold_at',{ascending:false}).limit(200)
      ]);
      if (b.error) throw b.error; if (i.error) throw i.error; if (s.error) throw s.error;
      const sums = {}; (i.data||[]).forEach(x=>{});
      financeBatches = (b.data||[]).map(x=>({...x,total_investment:0}));
      const items = await sb.from('finance_purchase_items').select('batch_id,investment_total');
      if (items.error) throw items.error;
      (items.data||[]).forEach(x=>{const z=financeBatches.find(y=>y.id===x.batch_id);if(z)z.total_investment+=Number(x.investment_total||0)});
      financeSales = (s.data||[]).map(x=>({...x,product_name:x.products?.name||''}));
    } catch(e) { toast('No se pudieron cargar Finanzas: '+(e.message||e),true); }
    finally { financeLoading = false; if (tab === 'finanzas') document.querySelector('#view').innerHTML = financeView(); }
  }
  function freshLine(){return {product_id:'',variant_id:'',purchased_quantity:0,stock_after_purchase:0,unit_cost:0,sale_unit_price:0,shipping_cost:0,other_cost:0}}
  function bindView() {
    const view = document.querySelector('#view'); if (!view || view.dataset.financeBound) return; view.dataset.financeBound='1';
    view.addEventListener('change', e=>{
      const line=e.target.closest('[data-fin-line]'); if(!line)return;
      const idx=Number(line.dataset.finLine), field=e.target.dataset.finField; if(!field)return;
      financeRows[idx][field]=e.target.value;
      if(field==='product_id'){financeRows[idx].variant_id='';document.querySelector('#view').innerHTML=financeView();}
      else if(field==='variant_id'){financeRows[idx].variant_id=e.target.value;document.querySelector('#view').innerHTML=financeView();}
    });
    view.addEventListener('input', e=>{
      const line=e.target.closest('[data-fin-line]'); if(!line)return;
      const idx=Number(line.dataset.finLine), field=e.target.dataset.finField; if(!field)return;
      financeRows[idx][field]=e.target.value;
      const p=e.target.closest('.fin-line'); const sold=Math.max(0,Number(financeRows[idx].purchased_quantity||0)-Number(financeRows[idx].stock_after_purchase||0));
      const inv=Number(financeRows[idx].purchased_quantity||0)*Number(financeRows[idx].unit_cost||0)+Number(financeRows[idx].shipping_cost||0)+Number(financeRows[idx].other_cost||0);
      const info=p.querySelector('.fin-muted'); if(info)info.innerHTML=`Ventas calculadas: <b>${sold}</b> unidades · Inversión: <b>${moneyF(inv)}</b>`;
    });
    view.addEventListener('click', e=>{
      if(e.target.id==='fin-add'){financeRows.push(freshLine());document.querySelector('#view').innerHTML=financeView();}
      const rm=e.target.closest('[data-fin-remove]'); if(rm){financeRows.splice(Number(rm.dataset.finRemove),1);if(!financeRows.length)financeRows.push(freshLine());document.querySelector('#view').innerHTML=financeView();}
    });
    view.addEventListener('submit', async e=>{
      if(e.target.id!=='fin-form')return; e.preventDefault();
      const form=e.target, lines=financeRows.map(r=>({product_id:r.product_id||null,variant_id:r.variant_id||null,purchased_quantity:Number(r.purchased_quantity),stock_after_purchase:Number(r.stock_after_purchase),unit_cost:Number(r.unit_cost),sale_unit_price:Number(r.sale_unit_price),shipping_cost:Number(r.shipping_cost),other_cost:Number(r.other_cost)}));
      if(lines.some(x=>!x.variant_id))return toast('Elegí producto, talle y color en todas las líneas.',true);
      if(lines.some(x=>!Number.isInteger(x.purchased_quantity)||!Number.isInteger(x.stock_after_purchase)||x.purchased_quantity<0||x.stock_after_purchase<0||x.stock_after_purchase>x.purchased_quantity))return toast('Revisá las cantidades: el stock actual no puede superar lo comprado.',true);
      const fd=new FormData(form); const btn=form.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';
      try{const {error}=await sb.rpc('finance_register_purchase',{p_description:fd.get('description'),p_lines:lines,p_purchased_at:fd.get('purchased_at')||null,p_sold_at:fd.get('sold_at')||null,p_notes:fd.get('notes')||null});if(error)throw error;toast('Compra registrada y stock actualizado.');financeRows=[freshLine()];await loadAll();await loadFinance();}
      catch(err){toast('No se pudo guardar: '+(err.message||err),true);btn.disabled=false;btn.textContent='Guardar compra y actualizar stock';}
    });
  }
  window.render = function(){ addNav(); if(tab==='finanzas'){document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.t==='finanzas'));bindView();document.querySelector('#view').innerHTML=financeView();loadFinance();return;} return originalRender(); };
  document.querySelector('#nav')?.addEventListener('click', e=>{if(e.target?.dataset?.t==='finanzas'){tab='finanzas';financeRows=[freshLine()];window.render();}});
  addNav();
})();
