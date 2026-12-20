// Pestaña "Envíos" del panel: peso y medidas de cada producto (para cotizar con Correo Argentino).
// Se agrega envolviendo la función global render, igual que combos.js.
(function () {
  const num = s => String(s).trim() === "" ? NaN : Number(s);
  const F = [["ship_weight", "Peso (g)", 50000], ["ship_length", "Largo (cm)", 200], ["ship_width", "Ancho (cm)", 200], ["ship_height", "Alto (cm)", 200]];
  const ok = r => {
    for (const [k, n, max] of F) if (!Number.isInteger(r[k]) || r[k] < 1 || r[k] > max) return n + ": poné un número entero entre 1 y " + max + ".";
    if (r.ship_length + r.ship_width + r.ship_height > 300) return "Largo + ancho + alto no puede pasar de 300 cm.";
    return "";
  };
  const read = box => { const r = {}; F.forEach(([k]) => r[k] = num(box.querySelector("." + k).value)); return r; };
  const inputs = p => F.map(([k, n]) => `<label>${n}<input class="${k}" type="number" min="1" step="1" inputmode="numeric" value="${p[k] ?? ""}"></label>`).join("");
  document.head.insertAdjacentHTML("beforeend", `<style>.env .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.env .g label,.env .g input{min-width:0;max-width:100%}.env .acts{display:flex;gap:8px;margin-top:6px}.env .acts .b{flex:1 1 120px}.env h4{margin:0 0 6px;overflow-wrap:anywhere}</style>`);

  async function showEnvios() {
    const view = $("#view"); view.innerHTML = "<p>Cargando…</p>";
    const r = await sb.from("products").select("id,name,category,active,ship_weight,ship_length,ship_width,ship_height").order("name");
    if (tab !== "envios") return;
    if (r.error) { view.innerHTML = '<div class="box">Falta preparar la base: corré <b>envios.sql</b> en Supabase y recargá la página.</div>'; return; }
    const list = r.data || [], sin = list.filter(p => !p.ship_weight).length;
    view.innerHTML = `<p class="sub">Peso y medidas del paquete ya embalado, para cotizar el envío con Correo Argentino. Si un producto no tiene datos, el envío de ese pedido se cotiza por WhatsApp.${sin ? " Sin datos: " + sin + "." : ""}</p>
    <div class="box env" id="env-bulk"><h4>Cargar a varios productos a la vez</h4>
      <label>Palabra clave (ej: short)<input class="kw" maxlength="40" value="short" autocapitalize="none"></label>
      <div class="g">${inputs({ ship_weight: 395, ship_length: 33, ship_width: 24, ship_height: 8 })}</div>
      <p class="sub bulk-reach"></p>
      <div class="acts"><button class="b p" data-a="bulk-env">Aplicar a todos los que coinciden</button></div></div>
    ${list.map(p => `<div class="box env" data-env="${esc(p.id)}"><h4>${esc(p.name)}${p.ship_weight ? "" : ' <span class="tag">Sin datos</span>'}</h4><div class="g">${inputs(p)}</div>
      <div class="acts"><button class="b p" data-a="save-env">Guardar</button><button class="b" data-a="clear-env">Borrar datos</button></div></div>`).join("")}`;
    view._envList = list; reachBulk();
  }
  const match = (list, kw) => { const k = String(kw || "").trim().toLowerCase(); return k ? list.filter(p => ((p.category || "") + " " + (p.name || "")).toLowerCase().includes(k)) : []; };
  function reachBulk() {
    const v = $("#view"), b = $("#env-bulk"); if (!b) return;
    const m = match(v._envList || [], b.querySelector(".kw").value);
    b.querySelector(".bulk-reach").textContent = m.length ? "Aplica a " + m.length + ": " + m.map(p => p.name).join(", ") : "No coincide con ningún producto.";
  }

  const previous = render;
  render = function () {
    if (tab === "envios") { document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.t === tab)); return showEnvios(); }
    previous();
  };
  const btn = '<button data-t="envios">Envíos</button>', anchor = $('#nav [data-t="combos"]') || $('#nav [data-t="promos"]');
  if (anchor) anchor.insertAdjacentHTML("afterend", btn); else $("#nav").insertAdjacentHTML("beforeend", btn);

  $("#view").addEventListener("input", e => { if (e.target.matches("#env-bulk .kw")) reachBulk(); });
  $("#view").addEventListener("click", async e => {
    const a = e.target.dataset.a; if (!["save-env", "clear-env", "bulk-env"].includes(a)) return;
    const view = $("#view");
    if (a === "bulk-env") {
      const box = $("#env-bulk"), m = match(view._envList || [], box.querySelector(".kw").value), row = read(box), err = ok(row);
      if (!m.length) return toast("Ningún producto coincide con esa palabra.", true);
      if (err) return toast(err, true);
      if (!confirm("¿Cargar estos datos a " + m.length + " producto(s)? Se pisan los que ya tenían.")) return;
      e.target.disabled = true;
      const r = await sb.from("products").update(row).in("id", m.map(p => p.id));
      e.target.disabled = false; if (r.error) return toast(r.error.message, true);
      toast("Listo: " + m.length + " producto(s) actualizados."); return showEnvios();
    }
    const box = e.target.closest("[data-env]"), id = box.dataset.env;
    let row;
    if (a === "clear-env") { if (!confirm("¿Borrar peso y medidas de este producto? Su envío se cotizará por WhatsApp.")) return; row = { ship_weight: null, ship_length: null, ship_width: null, ship_height: null }; }
    else { row = read(box); const err = ok(row); if (err) return toast(err, true); }
    e.target.disabled = true;
    const r = await sb.from("products").update(row).eq("id", id);
    e.target.disabled = false; if (r.error) return toast(r.error.message, true);
    toast(a === "clear-env" ? "Datos borrados." : "Guardado."); showEnvios();
  });
})();
