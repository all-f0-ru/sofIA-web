import { NextResponse } from "next/server";

// API principal de sofIA (reemplaza la Edge Function de Netlify).
// Limita las consultas por visitante, reenvía la pregunta a n8n y verifica que las OT citadas existan.
// Variables (archivo .env del servidor): SOFIA_WEBHOOK_URL, SOFIA_API_KEY, SOFIA_DB_VALIDADOR_URL,
// SOFIA_LIMITE_MINUTO y SOFIA_LIMITE_DIA (opcionales). SOFIA_USERS solo si se reactiva el acceso.
export const dynamic = "force-dynamic";

type Usuario = { userId?: string; rol?: string };

const json = (obj: unknown, status = 200) =>
  NextResponse.json(obj, { status, headers: { "Cache-Control": "no-store" } });

// ---------------------------------------------------------------------------
// 1) LÍMITE DE CONSULTAS POR VISITANTE (OWASP LLM Top 10: consumo ilimitado)
// El sitio es público: se limita cuántas preguntas puede hacer cada IP para evitar
// abusos y controlar el costo del modelo. Una sola instancia del sitio, así que
// basta con memoria. Valores ajustables desde el .env del servidor.
// ---------------------------------------------------------------------------
const LIMITE_MINUTO = Number(process.env.SOFIA_LIMITE_MINUTO || 10);
const LIMITE_DIA = Number(process.env.SOFIA_LIMITE_DIA || 100);
const historial = new Map<string, number[]>();

function ipDe(request: Request): string {
  // Caddy (proxy HTTPS) agrega la IP real del visitante en X-Forwarded-For.
  const xff = request.headers.get("x-forwarded-for") || "";
  return xff.split(",")[0].trim() || request.headers.get("x-real-ip") || "desconocida";
}

function superaLimite(ip: string): boolean {
  const ahora = Date.now();
  const dia = 24 * 60 * 60 * 1000;
  const marcas = (historial.get(ip) || []).filter((t) => ahora - t < dia);
  const ultimoMinuto = marcas.filter((t) => ahora - t < 60 * 1000).length;
  if (ultimoMinuto >= LIMITE_MINUTO || marcas.length >= LIMITE_DIA) {
    historial.set(ip, marcas);
    return true;
  }
  marcas.push(ahora);
  historial.set(ip, marcas);
  if (historial.size > 5000) {
    // limpieza: se descartan visitantes sin actividad en el último día
    historial.forEach((v, k) => {
      if (!v.some((t) => ahora - t < dia)) historial.delete(k);
    });
  }
  return false;
}

// ---------------------------------------------------------------------------
// 2) CONTROL DE OT: toda OT que sofIA mencione debe existir en la base.
// Evita mostrar informes con filas inventadas por el modelo. Se consulta con un
// usuario de base de datos que SOLO puede leer la columna nro_ot (mínimo privilegio).
// ---------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Pool } = require("pg");
let pool: { query: (sql: string) => Promise<{ rows: { ot: string }[] }> } | null = null;
let cacheOt: { set: Set<string>; hasta: number } | null = null;

async function otValidas(): Promise<Set<string> | null> {
  if (cacheOt && cacheOt.hasta > Date.now()) return cacheOt.set;
  const url = process.env.SOFIA_DB_VALIDADOR_URL;
  if (!url) return null;
  try {
    if (!pool) pool = new Pool({ connectionString: url, max: 2, idleTimeoutMillis: 30000 });
    const r = await pool!.query("SELECT DISTINCT nro_ot::text AS ot FROM analitica.vw_desviacion_ot");
    const set = new Set(r.rows.map((x) => String(x.ot).trim()));
    cacheOt = { set, hasta: Date.now() + 60 * 1000 };
    return set;
  } catch (e) {
    console.error("[sofia] no se pudo leer la lista de OT:", e instanceof Error ? e.message : e);
    return null; // si la base no responde no se bloquea la respuesta
  }
}

// Números de OT citados en la respuesta: tablas cuya primera columna es la OT
// y menciones del tipo "OT 5003", "OT N° 5003" u "OT-5003".
function otCitadas(texto: string): string[] {
  const encontradas = new Set<string>();
  let enTablaOt = false;
  for (const linea of texto.split("\n")) {
    const l = linea.trim();
    if (!l.startsWith("|")) {
      enTablaOt = false;
      continue;
    }
    const celdas = l.split("|").slice(1, -1).map((c) => c.trim());
    if (!celdas.length) continue;
    if (/^:?-{2,}/.test(celdas[0])) continue; // fila separadora |---|
    if (/\bOT\b/i.test(celdas[0]) && !/^\d+$/.test(celdas[0])) {
      enTablaOt = true; // encabezado: "N° OT", "OT", "Orden (OT)"...
      continue;
    }
    const m = celdas[0].match(/^(?:OT[\s\-]*)?(\d{3,6})$/i);
    if (enTablaOt && m) encontradas.add(m[1]);
  }
  const re = /\bOT[\s\-]*(?:N[°º.o]*\s*)?(\d{3,6})\b/gi;
  let x: RegExpExecArray | null;
  while ((x = re.exec(texto))) encontradas.add(x[1]);
  return Array.from(encontradas);
}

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

  // Límite de consultas por visitante (antes de llamar al modelo, así no genera costo)
  if (superaLimite(ipDe(request))) return json({ error: "limite" }, 429);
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

    // Control de OT: si la respuesta cita una OT que no existe en la base (y que el
    // usuario no escribió en su pregunta), no se muestra.
    const citadas = otCitadas(data.respuesta);
    if (citadas.length) {
      const validas = await otValidas();
      if (validas) {
        const inventadas = citadas.filter((ot) => !validas.has(ot) && !message.includes(ot));
        if (inventadas.length) {
          console.warn("[sofia] respuesta bloqueada, OT inexistentes:", inventadas.join(", "), "sesión", sessionId);
          return json({
            respuesta:
              "No pude generar esta respuesta con seguridad: incluía órdenes de trabajo que no están en los registros, " +
              "así que no la muestro.\n\nVuelve a intentarlo, idealmente con **Nueva conversación**.",
            estado: "bloqueado",
          });
        }
      }
    }
    return json({ respuesta: data.respuesta, estado: data.estado || "ok" });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return json({ error: timeout ? "timeout" : "upstream" }, timeout ? 504 : 502);
  }
}

export async function GET() {
  return json({ error: "metodo" }, 405);
}
