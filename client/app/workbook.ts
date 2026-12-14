import { day, type Item } from "./data";

type Cell = string | number | boolean | null;
type Row = { row: number; values: Record<string, Cell> };
type Tab = { title: string; fields: string[]; slug: string; items: Row[] };
export type Source = {
  title: string;
  row: number;
  values: Row["values"];
  date: string;
  until: string;
  unit: string;
  priority: string;
};
const cell = (row: Row, key: string) => String(row.values[key] ?? "").trim();

// Sheet dates are day/month/year. A range like 5-6/12 can inherit
// the year only when the same month has unambiguous dated entries.
function dates(raw: string, years: Map<number, Set<number>>) {
  const parts = raw.match(
    /^(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\/(\d{1,2})(?:\/(\d{4}|\d{2}))?$/,
  );
  if (!parts) return { date: "", until: "" };
  const month = Number(parts[3]);
  const candidates = years.get(month);
  const year = parts[4]
    ? Number(parts[4]) + (parts[4].length === 2 ? 2000 : 0)
    : candidates?.size === 1
      ? [...candidates][0]
      : 0;
  const iso = (n: number) => {
    const d = new Date(year, month - 1, n, 12);
    return year && d.getMonth() === month - 1 && d.getDate() === n
      ? day(d)
      : "";
  };
  const date = iso(Number(parts[1])),
    until = iso(Number(parts[2] || parts[1]));
  return { date, until };
}

const statuses = new Map([
  ["done", "Hoàn tất"],
  ["wip", "Đang làm"],
  ["to do", "Chưa bắt đầu"],
  ["cancel", "Đã hủy"],
]);
export function mapRows(tab: Tab): Item[] {
  const internal = tab.slug === "internal-communications";
  const event = tab.slug === "event-database";
  const dateField = event ? "Event Date" : "NGÀY ĐĂNG";
  const years = new Map<number, Set<number>>();
  for (const row of tab.items) {
    const { date } = dates(cell(row, dateField), new Map());
    if (!date) continue;
    const month = Number(date.slice(5, 7));
    years.set(
      month,
      (years.get(month) ?? new Set<number>()).add(Number(date.slice(0, 4))),
    );
  }
  return tab.items.flatMap((row) => {
    const v = (key: string) => cell(row, key);
    const name = event
      ? v("Event Name")
      : internal
        ? v("SỰ KIỆN") ||
          v("NỘI DUNG").split("\n")[0].slice(0, 100) ||
          v("KÊNH ĐĂNG")
        : v("Bài") || v("Chủ đề");
    if (!name) return [];
    const raw = v(dateField);
    const { date, until } = dates(raw, years);
    const status = v(event ? "Event Status" : "TRẠNG THÁI");
    const time = v("Time").split(/\s*[-–]\s*/);
    return [
      {
        id: tab.slug + "-" + row.row,
        k: event ? 0 : 2,
        name,
        date,
        time: time[0],
        end: time.slice(1).join(" – "),
        owner: v(event ? "PIC" : "PHỤ TRÁCH CONTENT"),
        status: statuses.get(status.toLowerCase()) || status || "Chưa cập nhật",
        place: v("Venue"),
        category: v(event ? "Event Category" : internal ? "KÊNH ĐĂNG" : "Kênh"),
        notes: v(event ? "Event Information" : "NỘI DUNG"),
        source: {
          title: tab.title,
          row: row.row,
          values: row.values,
          date: raw,
          until,
          unit: v("Business Unit"),
          priority: v("Priority"),
        },
      },
    ];
  });
}
export function onDay(item: Item, date: string) {
  return (
    !!item.date &&
    item.date <= date &&
    date <= (item.source?.until || item.date)
  );
}
export async function requireConnection(signal: AbortSignal) {
  const response = await fetch("/api/sheets/status", { signal, cache: "no-store" });
  if (!response.ok) throw response.status;
  const status = await response.json();
  if (!status.configured) throw 503;
  if (!status.connected) throw 401;
}

export async function loadWorkbook(signal: AbortSignal) {
  await requireConnection(signal);
  async function load(slug: string): Promise<Tab> {
    const response = await fetch("/api/sheets/tabs/" + slug, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) throw response.status;
    const tab = await response.json();
    if (tab.slug !== slug || !Array.isArray(tab.items)) throw 502;
    return tab;
  }
  const events = await load("event-database");
  if (!events.fields.includes("Event Name")) throw 502;
  const unavailable: string[] = [];
  async function optional(slug: string, title: string) {
    try {
      return await load(slug);
    } catch (error) {
      if (signal.aborted || error === 401 || error === 403) throw error;
      unavailable.push(title);
      return null;
    }
  }
  const [internal, social, resources] = await Promise.all([
    optional("internal-communications", "Truyền thông nội bộ"),
    optional("social-post", "Social Post"),
    optional("links", "Tổng hợp các link"),
  ]);
  const items = [events, internal, social].flatMap((tab) =>
    tab ? mapRows(tab) : [],
  );
  const links = (resources?.items ?? [])
    .map((r) => ({ name: cell(r, "Hạng mục"), href: cell(r, "Link") }))
    .filter((link) => /^https?:\/\//i.test(link.href));
  return { items, links, unavailable };
}
