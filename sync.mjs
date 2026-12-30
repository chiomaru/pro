import { getStore } from "@netlify/blobs";
export default async (req) => {
  const s = getStore({ name: "pr-sync", consistency: "strong" });
  const tok = req.headers.get("x-token") || "";
  if (!/^[0-9a-f]{64}$/.test(tok)) return new Response("no", { status: 401 });
  // sandi pertama yang mendaftar menjadi pemilik
  await s.set("owner", tok, { onlyIfNew: true });
  if ((await s.get("owner")) !== tok) return new Response("no", { status: 401 });
  const f = new URL(req.url).searchParams.get("f");
  if (f && !/^F[a-z0-9]{5,40}$/i.test(f)) return new Response("bad", { status: 400 });
  const key = f ? "file/" + f : "data";
  if (req.method === "GET") {
    const r = await s.getWithMetadata(key);
    return r ? new Response(r.data, { headers: { "x-etag": r.etag, "cache-control": "no-store" } }) : new Response(null, { status: 204 });
  }
  if (req.method === "PUT") {
    const m = req.headers.get("x-match");
    const r = await s.set(key, await req.text(), f ? {} : m ? { onlyIfMatch: m } : { onlyIfNew: true });
    return r.modified ? new Response("ok") : new Response("conflict", { status: 409 });
  }
  // ganti sandi: hanya perangkat yang masih memegang sandi lama
  if (req.method === "POST") {
    const n = req.headers.get("x-new") || "";
    if (!/^[0-9a-f]{64}$/.test(n)) return new Response("bad", { status: 400 });
    const { blobs } = await s.list();
    for (const b of blobs) if (b.key !== "owner") await s.delete(b.key);
    await s.set("owner", n);
    return new Response("ok");
  }
  return new Response("no", { status: 405 });
};
export const config = { path: "/api/sync" };
