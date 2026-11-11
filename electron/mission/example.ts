import { session, type Session } from "electron";

export const exampleUrls = Array.from(
  { length: 16 },
  (_, n) => `tabinet-example://catalog/product/${n + 1}`,
);
const registered = new WeakSet<Session>();
export function registerExamples(
  target: Session = session.defaultSession,
): void {
  if (registered.has(target)) return;
  registered.add(target);
  target.protocol.registerStringProtocol(
    "tabinet-example",
    (request, callback) => {
      const id = Number(new URL(request.url).pathname.split("/").pop());
      if (!Number.isInteger(id) || id < 1 || id > 16) {
        callback({ data: "Not found", mimeType: "text/plain" });
        return;
      }
      const price = 39 + id * 7;
      const available = id % 5 !== 0;
      const name =
        ["Field", "Studio", "Trail", "Everyday"][(id - 1) % 4] + " pack " + id;
      const details = `<h1>${name}</h1><p>A fictional product used to exercise real browser workers.</p><dl><dt>Price</dt><dd class="price" itemprop="price">$${price}.00</dd><dt>Availability</dt><dd data-stock>${available ? "In stock" : "Unavailable"}</dd><dt>Weight</dt><dd data-weight>${600 + id * 35} g</dd></dl>`;
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title><meta name="description" content="A fictional ${name.toLowerCase()} for the Tabinet example."><style>body{font:16px system-ui;background:#edf5ff;color:#182c48;padding:24px;max-width:780px}header{color:#0872dc;margin-bottom:32px}h1{font-size:clamp(28px,5vw,48px);letter-spacing:-1px}main{background:white;padding:24px;border-radius:8px}dt{color:#536780;margin-top:18px}dd{margin:5px 0;font-size:24px}footer{margin-top:28px;font-size:12px;line-height:1.6}</style></head><body><header>Tabinet / example catalog</header><main>${id === 7 ? '<p id="pending">Loading product…</p>' : details}</main><footer>Fictional product. Real browser execution. No purchase or external request.</footer>${id === 7 ? `<script>setTimeout(()=>document.querySelector('main').innerHTML=${JSON.stringify(details)},1800)</script>` : ""}</body></html>`;
      callback({ data: html, mimeType: "text/html", charset: "utf-8" });
    },
  );
}
