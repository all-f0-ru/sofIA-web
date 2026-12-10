import { NextResponse } from "next/server";

// API principal de sofIA (reemplaza la Edge Function de Netlify).
// Valida el código de acceso, asigna el rol y reenvía la pregunta a n8n.
// Variables (archivo .env del servidor): SOFIA_USERS, SOFIA_WEBHOOK_URL, SOFIA_API_KEY
export const dynamic = "force-dynamic";

type Usuario = { userId?: string; rol?: string };

const json = (obj: unknown, status = 200) =>
  NextResponse.json(obj, { status, headers: { "Cache-Control": "no-store" } });

// ACCESO DESACTIVADO: se conserva para volver a activar los códigos de acceso.
function leerUsuarios(): Record<string, Usuario> {
  try {
    return JSON.parse(process.env.SOFIA_USERS || "{}");
  } catch {
    return {};
  }
}

export async function POST(request: Request) {
  let b: Record<string, unknown>;
  try {
    const texto = await request.text();
    if (texto.length > 4000) return json({ error: "solicitud" }, 413);
    b = JSON.parse(texto);
  } catch {
    return json({ error: "solicitud" }, 400);
  }

  // ACCESO DESACTIVADO: el enfoque es la IA agéntica, cualquiera que entre al sitio puede consultar.
  // El control de acceso a los datos queda en la base de datos (usuarios con mínimo privilegio).
  // 1) Acceso: el código identifica al usuario. El navegador no decide userId ni rol.
  // const codigo = String(b.codigo || "").trim();
  // const usuario = codigo ? leerUsuarios()[codigo] : undefined;
  // if (!usuario || !usuario.userId) {
  //   await new Promise((r) => setTimeout(r, 800)); // frena intentos repetidos
  //   return json({ error: "acceso" }, 401);
  // }
  // if (b.ping) return json({ ok: true, esAdmin: usuario.rol === "administrador" });

  // 2) Validación mínima del mensaje
  const message = String(b.message || "").trim().slice(0, 1000);
  if (!message) return json({ error: "vacio" }, 400);
  const sessionId = String(b.sessionId || "").replace(/[^\w-]/g, "").slice(0, 64);
  // Sin código de acceso: cada conversación se registra en la auditoría como un visitante web.
  const usuario: Usuario = { userId: "web-" + (sessionId || "anonimo").slice(0, 24), rol: "usuario" };

  const url = process.env.SOFIA_WEBHOOK_URL;
  const key = process.env.SOFIA_API_KEY;
  if (!url || !key) return json({ error: "configuracion" }, 500);

  // 3) Llamada a n8n
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify({ message, sessionId, userId: usuario.userId, rol: usuario.rol || "sin-rol" }),
      signal: AbortSignal.timeout(90000),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data || typeof data.respuesta !== "string") return json({ error: "upstream" }, 502);
    return json({ respuesta: data.respuesta, estado: data.estado || "ok" });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return json({ error: timeout ? "timeout" : "upstream" }, timeout ? 504 : 502);
  }
}

export async function GET() {
  return json({ error: "metodo" }, 405);
}
