import { useEffect, useState, useRef } from "react";
import { requireConnection } from "./workbook";
import {
  FileSpreadsheet,
  Table2,
  CalendarDays,
  Link2,
  List,
  MessagesSquare,
  Newspaper,
  RefreshCw,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import type { Language } from "./language";

type Tab = { slug: string; title: string; sheetId: number };
type SheetData = {
  slug: string;
  fields: string[];
  items: {
    row: number;
    values: Record<string, string | number | boolean | null>;
  }[];
};
const icons: Record<string, typeof Table2> = {
  "event-database": Table2,
  "social-post": Newspaper,
  "calendar-view": CalendarDays,
  links: Link2,
  list: List,
  "internal-communications": MessagesSquare,
};
function Cell({ value }: { value: string }) {
  if (/^https?:\/\/[^\s]+$/i.test(value))
    return (
      <a href={value} target="_blank" rel="noopener noreferrer">
        {value}
      </a>
    );
  return value;
}
export function SheetsView({ lang }: { lang: Language }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const catalogRef = useRef<Tab[]>([]);
  const [selected, setSelected] = useState("");
  const [data, setData] = useState<SheetData | null>(null);
  const [status, setStatus] = useState(0);
  const active = tabs.find((tab) => tab.slug === selected) ?? tabs[0];
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [version, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function read<T>(path: string): Promise<T> {
      const res = await fetch("/api/sheets/" + path, {
        signal,
        cache: "no-store",
      });
      if (!res.ok) throw res.status;
      return res.json();
    }
    const load = async () => {
      setData(null);
      setStatus(0);
      if (location.hash === "#sheets-error") {
        setStatus(400);
        return;
      }
      try {
        if (!catalogRef.current.length) await requireConnection(signal);
        const catalog = catalogRef.current.length
          ? catalogRef.current
          : await read<Tab[]>("tabs");
        if (signal.aborted) return;
        if (!catalog.length) throw 502;
        catalogRef.current = catalog;
        setTabs(catalog);
        const tab = catalog.find((tab) => tab.slug === selected) ?? catalog[0];
        const sheet = await read<SheetData>(
          "tabs/" + encodeURIComponent(tab.slug),
        );
        if (signal.aborted) return;
        if (
          sheet.slug !== tab.slug ||
          !Array.isArray(sheet.items) ||
          !Array.isArray(sheet.fields)
        )
          throw 502;
        setPage(1);
        setData(sheet);
        setStatus(200);
      } catch (error) {
        if (signal.aborted) return;
        if (error === 401 || error === 503) setTabs([]);
        setStatus(typeof error === "number" ? error : 502);
      }
    };
    void load();
    return () => controller.abort();
  }, [version, selected]);
  useEffect(() => {
    if (!tabs.length) return;
    const timer = setTimeout(
      () => {
        setTabs([]);
        setData(null);
        setStatus(401);
      },
      30 * 60 * 1000,
    );
    return () => clearTimeout(timer);
  }, [tabs]);
  async function disconnect() {
    setData(null);
    setQuery("");
    setTabs([]);
    catalogRef.current = [];
    setStatus(0);
    try {
      const result = await fetch("/api/sheets/disconnect", { method: "POST" });
      if (result.ok) {
        setTabs([]);
        setStatus(401);
        return;
      }
    } catch {}
    setStatus(409);
  }
  const filtered = (data?.items ?? []).filter((row) =>
    Object.values(row.values)
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const start = (page - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  function changePage(next: number) {
    document.querySelector(".sheet-grid")?.scrollTo({ top: 0 });
    setPage(next);
    window.scrollTo(0, 0);
  }
  const isCalendar = data?.slug === "calendar-view";
  const wideFields = new Set(
    data?.fields.filter((field) =>
      data.items.some((item) => String(item.values[field] ?? "").length > 36),
    ),
  );
  const messages: Record<number, string> = {
    0: t("Đang tải…", "Loading…"),
    401: t(
      "Đăng nhập bằng tài khoản Google có quyền xem bảng tính.",
      "Sign in with a Google account that can view this spreadsheet.",
    ),
    400: t(
      "Đăng nhập chưa hoàn tất. Vui lòng thử lại.",
      "Sign-in was unsuccessful. Please try again.",
    ),
    403: t(
      "Kiểm tra quyền xem bảng tính hoặc trạng thái API Google Sheets.",
      "Check spreadsheet permissions and whether the Sheets API is enabled.",
    ),
    409: t(
      "Chưa thể đăng xuất. Vui lòng thử lại.",
      "Sign-out failed. Please try again.",
    ),
    503: t(
      "Máy chủ chưa cấu hình Google OAuth.",
      "Google OAuth is not configured on the server.",
    ),
  };
  return (
    <article className="sheet-view">
      <header className="heading">
        <div>
          <h1>Google Sheets</h1>
          <p>
            {active ? active.title + " · " : ""}
            {t("Chỉ đọc", "Read only")}
          </p>
        </div>
        {status !== 0 && (
          <div className="sheet-actions">
            <button
              onClick={() => {
                if (location.hash === "#sheets-error")
                  history.replaceState(null, "", location.pathname);
                catalogRef.current = [];
                reload((v) => v + 1);
              }}
            >
              <RefreshCw />
              {t("Tải lại", "Refresh")}
            </button>
            {[200, 403, 409, 502].includes(status) && (
              <button onClick={disconnect}>
                <LogOut />
                {t("Đăng xuất", "Sign out")}
              </button>
            )}
          </div>
        )}
      </header>
      {tabs.length > 0 && (
        <nav
          className="sheet-tabs"
          aria-label={t("Trang tính", "Workbook tabs")}
        >
          {tabs.map((tab) => {
            const Icon = icons[tab.slug] ?? Table2;
            return (
              <button
                key={tab.sheetId}
                aria-pressed={active.slug === tab.slug}
                onClick={() => {
                  if (tab.slug === active.slug) return;
                  setQuery("");
                  setPage(1);
                  setData(null);
                  setStatus(0);
                  setSelected(tab.slug);
                }}
              >
                <Icon />
                {tab.title}
              </button>
            );
          })}
        </nav>
      )}
      {status === 200 && data ? (
        <section className="records">
          <header>
            <h2>
              {active.title} ({filtered.length})
            </h2>
            <div className="filters">
              <input
                type="search"
                placeholder={t("Tìm kiếm...", "Search...")}
                value={query}
                aria-label={t("Tìm trong trang tính", "Search this tab")}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </header>
          <div
            key={data.slug}
            className={
              isCalendar ? "scroll sheet-grid calendar" : "scroll sheet-grid"
            }
            tabIndex={0}
            role="region"
            aria-label={active.title}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {data.fields.map((field) => (
                    <th key={field} scope="col">
                      {field}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({ row, values }) => (
                  <tr key={row}>
                    <td>{row}</td>
                    {isCalendar && /^THÁNG /i.test(String(values.A)) ? (
                      <td className="month-cell" colSpan={data.fields.length}>
                        {String(values.A)}
                      </td>
                    ) : (
                      data.fields.map((field) => (
                        <td
                          key={field}
                          className={wideFields.has(field) ? "wide-cell" : ""}
                        >
                          <Cell value={String(values[field] ?? "")} />
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 0 && (
            <nav
              className="sheet-pages"
              aria-label={t("Phân trang", "Pagination")}
            >
              <span aria-live="polite">
                {start + 1}–{start + visible.length} {t("trong", "of")}{" "}
                {filtered.length}
              </span>
              <label>
                {t("Số dòng mỗi trang", "Rows per page")}
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                >
                  {[10, 25, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <button
                  aria-label={t("Trang đầu", "First page")}
                  disabled={page === 1}
                  onClick={() => changePage(1)}
                >
                  <ChevronsLeft />
                </button>
                <button
                  aria-label={t("Trang trước", "Previous page")}
                  disabled={page === 1}
                  onClick={() => changePage(page - 1)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  {t("Trang", "Page")} {page} / {pageCount}
                </span>
                <button
                  aria-label={t("Trang sau", "Next page")}
                  disabled={page === pageCount}
                  onClick={() => changePage(page + 1)}
                >
                  <ChevronRight />
                </button>
                <button
                  aria-label={t("Trang cuối", "Last page")}
                  disabled={page === pageCount}
                  onClick={() => changePage(pageCount)}
                >
                  <ChevronsRight />
                </button>
              </div>
            </nav>
          )}
          {!filtered.length && (
            <div className="empty">
              {data.items.length
                ? t("Không có kết quả phù hợp", "No matching rows")
                : t(
                    "Trang tính chưa có dữ liệu",
                    "This tab has no data rows yet",
                  )}
            </div>
          )}
        </section>
      ) : (
        <section className="empty" role="status">
          <FileSpreadsheet size={32} />
          {messages[status] ||
            t(
              "Không thể tải dữ liệu. Kiểm tra máy chủ và thử lại.",
              "Unable to load events. Check the server and try again.",
            )}
          {[401, 400, 403].includes(status) && (
            <form action="/api/sheets/connect" method="post">
              <button className="primary">
                {t("Kết nối Google", "Connect Google")}
              </button>
            </form>
          )}
        </section>
      )}
    </article>
  );
}
