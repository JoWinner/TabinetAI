import type { MissionInput, Plan } from "./types";

export const defaultPlan: Plan = {
  title: "Capture page facts",
  explanation:
    "Read the title, heading, description, price, and main text from each source. No AI connection is required for this capture plan.",
  fields: [
    {
      key: "title",
      label: "Title",
      selector: "title",
      attribute: "",
      required: true,
    },
    {
      key: "heading",
      label: "Heading",
      selector: "h1",
      attribute: "",
      required: false,
    },
    {
      key: "description",
      label: "Description",
      selector: 'meta[name="description"]',
      attribute: "content",
      required: false,
    },
    {
      key: "price",
      label: "Price",
      selector: '[itemprop="price"], [data-price], .price',
      attribute: "",
      required: false,
    },
    {
      key: "text",
      label: "Main text",
      selector: "main, article, body",
      attribute: "",
      required: false,
    },
  ],
};

export function publicUrl(value: string, userProvidedUrls: string[] = []): string {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const explicitLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(host) && userProvidedUrls.some(value => {
    try { const supplied = new URL(value); return supplied.origin === url.origin && !supplied.username && !supplied.password; }
    catch { return false; }
  });
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !host ||
    (!explicitLoopback && (host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.includes(":") ||
    !host.includes(".")))
  ) {
    throw new Error(
      "Use public HTTP or HTTPS URLs without embedded credentials.",
    );
  }
  return url.href;
}

export function parseInput(raw: MissionInput): MissionInput {
  if (
    !raw ||
    typeof raw.goal !== "string" ||
    raw.goal.trim().length < 8 ||
    raw.goal.length > 6000
  ) {
    throw new Error("Describe your goal in 8–6,000 characters.");
  }
  if (
    !Array.isArray(raw.urls) ||
    raw.urls.length > 1000 ||
    !Array.isArray(raw.tabIds ?? [])
  )
    throw new Error("Provide up to 1,000 URLs or open tabs.");
  const urls = [
    ...new Set(
      raw.urls
        .filter((u) => typeof u === "string" && u.trim())
        .map((u) => publicUrl(u.trim())),
    ),
  ];
  const tabIds = [
    ...new Set(
      (raw.tabIds ?? []).filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  ];
  if (!urls.length && !tabIds.length)
    throw new Error("Add at least one URL or choose open browser tabs.");
  if (urls.length + tabIds.length > 1000)
    throw new Error("A mission can contain at most 1,000 tasks.");
  return { goal: raw.goal.trim(), urls, tabIds };
}

export function parsePlan(raw: unknown): Plan {
  const plan = raw as Plan;
  if (
    !plan ||
    typeof plan.title !== "string" ||
    !plan.title.trim() ||
    plan.title.length > 160 ||
    typeof plan.explanation !== "string" ||
    plan.explanation.length > 4000 ||
    !Array.isArray(plan.fields) ||
    !plan.fields.length ||
    plan.fields.length > 12
  )
    throw new Error("A plan needs a title and 1–12 extraction fields.");
  const keys = new Set<string>();
  for (const f of plan.fields) {
    if (
      !f ||
      typeof f.key !== "string" ||
      !/^[a-z][a-z0-9_]{0,39}$/.test(f.key) ||
      keys.has(f.key) ||
      ["constructor", "prototype"].includes(f.key) ||
      typeof f.label !== "string" ||
      !f.label.trim() ||
      f.label.length > 100 ||
      typeof f.selector !== "string" ||
      !f.selector.trim() ||
      f.selector.length > 1000 ||
      typeof f.attribute !== "string" ||
      !/^[a-zA-Z0-9_:-]{0,60}$/.test(f.attribute) ||
      typeof f.required !== "boolean"
    )
      throw new Error(
        "Invalid extraction field. Use unique lowercase keys and valid CSS selectors.",
      );
    keys.add(f.key);
  }
  if (!plan.fields.some((f) => f.required))
    throw new Error(
      "Mark at least one field as required so every task has a completion condition.",
    );
  return {
    title: plan.title.trim(),
    explanation: plan.explanation,
    fields: plan.fields.map((f) => ({ ...f })),
  };
}

// Values are serialized as data. Models never supply executable JavaScript.
export function extractionScript(plan: Plan): string {
  return `(() => { const fields = ${JSON.stringify(plan.fields)};
    const values = Object.create(null), missing = [], evidence = [], errors = [];
    for (const field of fields) {
      let value = '';
      try {
        for (const element of document.querySelectorAll(field.selector)) {
          if (element.matches('input, textarea, select, script, style, iframe')) continue;
          value = (field.attribute ? element.getAttribute(field.attribute) : (element.innerText || element.textContent) || '').replace(/\\s+/g, ' ').trim().slice(0, 12000);
          if (value) break;
        }
      } catch { errors.push('Invalid selector for ' + field.label); }
      values[field.key] = value;
      if (!value && field.required) missing.push(field.label);
      if (value) evidence.push({ field: field.key, selector: field.selector, value, url: location.href, capturedAt: new Date().toISOString() });
    }
    return { title: document.title.slice(0, 300), url: location.href, values, evidence, missing, errors };
  })()`;
}

export const observationScript = `(() => {
  const root = document.querySelector('main, article') || document.body;
  const nodes = [...root.querySelectorAll('h1,h2,h3,p,a,table,dl,[itemprop],[data-price],button')].slice(0, 100);
  return JSON.stringify({ url: location.href, title: document.title,
    text: (root.innerText || '').slice(0, 10000),
    elements: nodes.map(e => ({ tag: e.tagName.toLowerCase(), id: e.id,
      class: String(e.className).slice(0, 160), itemprop: e.getAttribute('itemprop'),
      text: (e.innerText || e.textContent || '').slice(0, 240) })) });
})()`;
