import { getDatabase } from "@netlify/database";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });

const KINDS = ["grew", "lesson", "seed"];

const clamp = (s, max = 1000) =>
  typeof s === "string" ? s.trim().slice(0, max) : "";

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  try {
    const db = getDatabase();

    if (req.method === "GET") {
      const token = new URL(req.url).searchParams.get("token");
      if (!token || token.length > 64) return json({ error: "invalid token" }, 400);

      const rows = await db.sql`
        SELECT id, kind, body, created_at
        FROM drops WHERE device_token = ${token}
        ORDER BY created_at ASC LIMIT 500`;

      return json(rows);
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || !body.token || body.token.length > 64)
        return json({ error: "invalid token" }, 400);

      const kind = clamp(body.kind, 10);
      const text = clamp(body.body);
      if (!KINDS.includes(kind)) return json({ error: "invalid kind" }, 400);
      if (!text) return json({ error: "a few words are required" }, 400);

      const inserted = await db.sql`
        INSERT INTO drops (device_token, kind, body)
        VALUES (${body.token}, ${kind}, ${text})
        RETURNING id, kind, body, created_at`;

      return json(inserted[0]);
    }

    if (req.method === "DELETE") {
      const body = await req.json().catch(() => null);
      const token = body?.token;
      const id = Number(body?.id);

      if (!token || token.length > 64) return json({ error: "invalid token" }, 400);
      if (!Number.isInteger(id) || id < 1) return json({ error: "invalid id" }, 400);

      const removed = await db.sql`
        DELETE FROM drops
        WHERE id = ${id} AND device_token = ${token}
        RETURNING id`;

      if (removed.length === 0) return json({ error: "not found" }, 404);
      return json({ ok: true });
    }

    return json({ error: "method not allowed" }, 405);
  } catch (err) {
    console.error("drops api error:", err);
    return json({ error: "something went wrong" }, 500);
  }
};

export const config = { path: "/api/drops" };
