// ZENITH IMPORTADOS · Función de Supabase "cotizar-envio".
// Recibe { cp, items: [{ variant_id, qty }] } y devuelve las opciones de envío de Correo Argentino (API MiCorreo).
// Peso y medidas salen de la base (products), no del navegador. Las claves de Correo van SOLO en
// Supabase > Edge Functions > Secrets. Nunca en GitHub ni en la página.
//
// Secrets que usa:
//   CORREO_USER, CORREO_PASSWORD      usuario y clave de la API (los que te da Correo)
//   MICORREO_EMAIL, MICORREO_PASSWORD tu cuenta de MiCorreo (para averiguar tu customerId automáticamente)
//   CORREO_CUSTOMER_ID                (opcional) si ya sabés tu customerId, no hace falta lo anterior
//   CORREO_ENV                        "test" (pruebas, por defecto) o "prod" (producción)
//   ORIGIN_CP                         (opcional) código postal de origen. Por defecto 1834.
// SUPABASE_URL y SUPABASE_ANON_KEY los pone Supabase solos.

const BASES: any = {
  test: "https://apitest.correoargentino.com.ar/micorreo/v1",
  prod: "https://api.correoargentino.com.ar/micorreo/v1",
};
const CORS: any = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: any) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_UNITS = 20;
const cache: any = { token: null, tokenAt: 0, customerId: null };
export const __resetCache = () => { cache.token = null; cache.tokenAt = 0; cache.customerId = null; };

const baseOf = (env: any) => BASES[env.CORREO_ENV === "prod" ? "prod" : "test"];

async function getToken(env: any, f: any, force: boolean) {
  if (!force && cache.token && Date.now() - cache.tokenAt < 10 * 60 * 1000) return cache.token;
  const r = await f(baseOf(env) + "/token", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(env.CORREO_USER + ":" + env.CORREO_PASSWORD) },
  });
  if (!r.ok) throw new Error("token " + r.status);
  const j = await r.json();
  if (!j || !j.token) throw new Error("token vacío");
  cache.token = j.token; cache.tokenAt = Date.now();
  return j.token;
}

// POST autenticado. Si el token venció (401), pide uno nuevo y reintenta una vez.
async function api(env: any, f: any, path: string, body: any) {
  for (let intento = 0; intento < 2; intento++) {
    const token = await getToken(env, f, intento === 1);
    const r = await f(baseOf(env) + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (r.status === 401 && intento === 0) continue;
    let data: any = null;
    try { data = JSON.parse(await r.text()); } catch (_e) { data = null; }
    return { status: r.status, data };
  }
  return { status: 401, data: null };
}

async function getCustomerId(env: any, f: any) {
  if (env.CORREO_CUSTOMER_ID) return String(env.CORREO_CUSTOMER_ID);
  if (cache.customerId) return cache.customerId;
  if (!env.MICORREO_EMAIL || !env.MICORREO_PASSWORD) throw new Error("falta customerId");
  const res = await api(env, f, "/users/validate", { email: env.MICORREO_EMAIL, password: env.MICORREO_PASSWORD });
  if (res.status !== 200 || !res.data || !res.data.customerId) throw new Error("users/validate " + res.status);
  cache.customerId = String(res.data.customerId);
  return cache.customerId;
}

export async function handler(req: Request, env: any, f: any = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "metodo", message: "Método no permitido." });

  let body: any;
  try { body = await req.json(); } catch (_e) { return json(400, { error: "datos", message: "Pedido inválido." }); }

  const m = String(body && body.cp || "").match(/\d{4}/);
  if (!m) return json(400, { error: "cp", message: "Poné tu código postal de 4 números." });
  const cp = m[0];

  const items = body && body.items;
  if (!Array.isArray(items) || !items.length || items.length > 30) return json(400, { error: "datos", message: "El carrito es inválido." });
  const wanted: any = {};
  let units = 0;
  for (const it of items) {
    const id = it && it.variant_id, q = Number(it && it.qty);
    if (typeof id !== "string" || !UUID.test(id) || !Number.isInteger(q) || q < 1 || q > MAX_UNITS) return json(400, { error: "datos", message: "El carrito es inválido." });
    wanted[id] = (wanted[id] || 0) + q; units += q;
  }
  if (units > MAX_UNITS) return json(400, { error: "demasiado", message: "Son muchas prendas para cotizar acá. Consultanos por WhatsApp." });

  if (!env.CORREO_USER || !env.CORREO_PASSWORD) {
    console.error("Faltan los secrets CORREO_USER / CORREO_PASSWORD");
    return json(500, { error: "config", message: "La cotización no está disponible por ahora." });
  }

  // Peso y medidas, desde la base.
  const ids = Object.keys(wanted);
  const vr = await f(
    env.SUPABASE_URL + "/rest/v1/variants?select=id,products(name,ship_weight,ship_length,ship_width,ship_height)&id=in.(" + ids.join(",") + ")",
    { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + env.SUPABASE_ANON_KEY } },
  );
  if (!vr.ok) { console.error("No pude leer los productos", vr.status); return json(500, { error: "base", message: "No pudimos cotizar ahora." }); }
  const rows: any[] = await vr.json();
  const dimensions: any[] = [];
  for (const id of ids) {
    const v = rows.find((x: any) => x.id === id), p = v && v.products;
    if (!p) return json(404, { error: "producto", message: "Un producto del carrito ya no está disponible." });
    const w = p.ship_weight, l = p.ship_length, a = p.ship_width, h = p.ship_height;
    if (!(w > 0 && l > 0 && a > 0 && h > 0)) return json(422, { error: "sin_medidas", message: "Este producto se cotiza por WhatsApp." });
    for (let i = 0; i < wanted[id]; i++) dimensions.push({ quantity: 1, weight: w, height: h, width: a, length: l });
  }

  try {
    const customerId = await getCustomerId(env, f);
    const res = await api(env, f, "/rates/packages", {
      customerId, postalCodeOrigin: env.ORIGIN_CP || "1834", postalCodeDestination: cp, deliveredType: null, dimensions,
    });
    if (res.status >= 400 || !res.data || !Array.isArray(res.data.rates)) {
      console.error("Correo respondió", res.status, JSON.stringify(res.data));
      return json(502, { error: "correo", message: "No pudimos cotizar el envío para ese código postal." });
    }
    const options = res.data.rates
      .filter((r: any) => r.productType === "CP" && (r.deliveredType === "D" || r.deliveredType === "S"))
      .map((r: any) => ({
        type: r.deliveredType,
        name: r.productName,
        price: Math.ceil(Number(r.price)),
        min: Number(r.deliveryTimeMin) || null,
        max: Number(r.deliveryTimeMax) || null,
      }))
      .filter((o: any) => o.price > 0)
      .sort((x: any, y: any) => (x.type === "D" ? 0 : 1) - (y.type === "D" ? 0 : 1));
    return json(200, { options, cp });
  } catch (e) {
    console.error("Error cotizando:", String(e && (e as any).message || e));
    return json(502, { error: "correo", message: "No pudimos cotizar ahora. Probá de nuevo en un rato." });
  }
}

// @ts-ignore: Deno solo existe dentro de Supabase.
if (typeof Deno !== "undefined") Deno.serve((req: Request) => handler(req, Deno.env.toObject()));
