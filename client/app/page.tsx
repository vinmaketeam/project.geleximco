"use client";
import {
  LanguageContext,
  useTranslate,
  translator,
  type Language,
} from "./language";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { loadWorkbook, onDay } from "./workbook";
import { Volume, Breakdown, MonthGrid } from "./visuals";
import { SheetsView } from "./sheets-view";
import {
  Clock3,
  RefreshCw,
  FileSpreadsheet,
  LayoutDashboard,
  CalendarDays,
  CalendarRange,
  ListChecks,
  Users,
  ClipboardCheck,
  ChartNoAxesCombined,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Plus,
  Search,
  Bell,
  ChevronsUpDown,
  ArrowRight,
  MapPin,
  Utensils,
  Video,
  X,
  CircleHelp,
  Building2,
  Download,
  Check,
  ChevronDown,
  CalendarCheck,
} from "lucide-react";
import {
  type Item,
  types,
  states,
  day,
  shift,
  fmt,
  people,
  sample,
} from "./data";
const titles = [
  "Tổng quan",
  "Sự kiện",
  "Lịch hoạt động",
  "Công việc",
  "Đối tác",
  "Chờ phê duyệt",
  "Báo cáo",
  "Google Sheets",
];
const icons = [
  LayoutDashboard,
  CalendarRange,
  CalendarDays,
  ListChecks,
  Users,
  ClipboardCheck,
  ChartNoAxesCombined,
  Clock3,
  RefreshCw,
  FileSpreadsheet,
];
const colors = ["#16ad86", "#467df2", "#f5b236", "#ed5354"];
const groups = ["Hoàn tất", "Đang làm", "Chưa bắt đầu", "Quá hạn"];
const key = "geleximco-demo-v1";
function Avatar({ name }: { name: string }) {
  return (
    <span className={"avatar c" + (people.indexOf(name) + 1)}>
      {name
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((n) => n[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const tr = useTranslate();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button aria-label={tr("Đóng")} onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export default function Home() {
  const [lang, setLang] = useState<Language>("vi");
  const tr = translator(lang);
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);
  const [mode, setMode] = useState<
    "loading" | "demo" | "live" | "connect" | "error"
  >("loading");
  const [links, setLinks] = useState<{ name: string; href: string }[]>([]);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [revision, refresh] = useState(0);
  const live = mode === "live";
  const demo = mode === "demo";

  const nav =
    lang === "en"
      ? [
          "Overview",
          "Events",
          "Schedule",
          "Tasks",
          "Partners",
          "Pending approval",
          "Reports",
          "Google Sheets",
        ]
      : titles;
  const formatDate = (value: string) =>
    lang === "en" && value
      ? new Date(value + "T12:00").toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : tr(fmt(value));
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = "Geleximco | " + translator(lang)("Ban Truyền thông");
  }, [lang]);
  const [globalQuery, setGlobalQuery] = useState("");
  const [today, setToday] = useState("2026-12-14"),
    [selected, select] = useState(today),
    [items, setItems] = useState<Item[]>([]),
    [page, setPage] = useState(0),
    [popup, setPopup] = useState(""),
    [edit, setEdit] = useState<Item | null>(null),
    [q, query] = useState(""),
    [filter, setFilter] = useState(""),
    [menu, toggle] = useState(false),
    [flash, msg] = useState("");
  useEffect(() => {
    const init = () => {
      if (["#sheets", "#sheets-error"].includes(location.hash)) setPage(7);
      if (localStorage.getItem("geleximco-language") === "en") setLang("en");
      const now = day(new Date());
      setToday(now);
      select(now);
    };
    init();
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const sheetSearch = document.querySelector<HTMLInputElement>(
          ".sheet-view input[type=search]",
        );
        if (sheetSearch) {
          sheetSearch.focus();
          return;
        }
        setGlobalQuery("");
        setPopup("search");
      }
      if (e.key === "Escape") {
        setPopup("");
        toggle(false);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (flash) {
      const t = setTimeout(() => msg(""), 2600);
      return () => clearTimeout(t);
    }
  }, [flash]);
  const [selection, setSelection] = useState<{
    label: string;
    ids: Set<string>;
  } | null>(null);
  const recordsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selection) recordsRef.current?.scrollIntoView({ block: "start" });
  }, [selection]);
  const viewingSheets = page === 7;
  useEffect(() => {
    const controller = new AbortController();
    const clear = () => {
      setMode("loading");
      setItems([]);
      setLinks([]);
      setPopup("");
      setEdit(null);
      setSelection(null);
      setFilter("");
      query("");
      setGlobalQuery("");
    };
    const load = async () => {
      clear();
      if (viewingSheets) return;
      try {
        const workbook = await loadWorkbook(controller.signal);
        if (controller.signal.aborted) return;
        setItems(workbook.items);
        setLinks(workbook.links);
        setUnavailable(workbook.unavailable);
        setMode("live");
        const today = day(new Date());
        const dated = workbook.items
          .filter((x) => !x.k && x.date)
          .sort((a, b) => a.date.localeCompare(b.date));
        select(
          dated.some((x) => onDay(x, today))
            ? today
            : dated.find((x) => x.date >= today)?.date ||
                dated.at(-1)?.date ||
                today,
        );
      } catch (error) {
        if (!controller.signal.aborted)
          setMode(error === 401 || error === 403 ? "connect" : "error");
      }
    };
    void load();
    return () => controller.abort();
  }, [viewingSheets, revision]);
  useEffect(() => {
    if (!live) return;
    const controller = new AbortController();
    const recheck = async () => {
      if (controller.signal.aborted) return;
      try {
        const res = await fetch("/api/sheets/status", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok || !(await res.json()).connected) throw Error();
      } catch {
        if (!controller.signal.aborted) {
          setItems([]);
          setLinks([]);
          setEdit(null);
          setPopup("");
          setMode("connect");
        }
      }
    };
    const timer = setInterval(() => {
      void recheck();
    }, 60000);
    window.addEventListener("focus", recheck);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", recheck);
    };
  }, [live]);
  function useDemo() {
    const saved = localStorage.getItem(key);
    setItems(saved ? JSON.parse(saved) : sample(today));
    setMode("demo");
    select(today);
  }
  const by = (k: number) => items.filter((x) => x.k === k);
  const [events, localActivities, tasks, partners] = types.map((_, k) => by(k));
  const activities = live ? events : localActivities;
  const eventStates = [
    ...new Set([
      "Hoàn tất",
      "Đang làm",
      "Chưa bắt đầu",
      ...events.map((x) => x.status),
    ]),
  ];
  const taskStates = [...new Set(tasks.map((x) => x.status))];
  const get = (id?: string) => items.find((x) => x.id === id);
  const pending = live ? [] : events.filter((x) => x.status === "Chờ duyệt");
  const overdue = (x: Item) =>
    !live &&
    x.date &&
    x.date < today &&
    x.status !== "Hoàn tất" &&
    x.status !== "Đã follow-up";
  const group = (x: Item) => (overdue(x) ? 3 : groups.indexOf(x.status));
  const chartGroups = live ? eventStates : groups;
  const chartItems = live ? events : tasks;
  const counts = live
    ? eventStates.map((s) => events.filter((x) => x.status === s).length)
    : groups.map((_, i) => tasks.filter((x) => group(x) === i).length);
  const alerts = [
    ...pending,
    ...(live
      ? events.filter(
          (x) =>
            x.status !== "Hoàn tất" && x.status !== "Đã hủy" && onDay(x, today),
        )
      : []),
    ...tasks.filter(overdue),
    ...partners.filter(
      (x) => x.date && x.date <= today && x.status !== "Đã follow-up",
    ),
  ];
  const go = (p: number, f = "") => {
    if (location.hash.startsWith("#sheets"))
      history.replaceState(null, "", location.pathname);
    setPage(p);
    setPopup("");
    setSelection(null);
    setFilter(f);
    query("");
    toggle(false);
    window.scrollTo(0, 0);
  };
  function pick(label: string, matches: Item[]) {
    go(page === 3 ? 3 : 1);
    setSelection({ label, ids: new Set(matches.map((item) => item.id)) });
  }
  function open(x: Item) {
    setEdit(x);
    setPopup("edit");
  }
  function create(k: number, parent?: Item) {
    if (!demo) return;
    open({
      k,
      id: crypto.randomUUID(),
      name: "",
      status: states[k][0],
      date: k === 1 ? selected : "",
      owner: people[0],
      event: parent?.k === 0 ? parent.id : parent?.event,
      activity: parent?.k === 1 ? parent.id : parent?.activity,
      ...(parent?.k === 3
        ? {
            name: parent.next || "",
            date: parent.date,
            owner: parent.owner,
            notes: parent.name,
          }
        : {}),
    });
  }
  const save = (x: Item) => {
    if (!demo || x.source) return;
    const data = get(x.id)
      ? items.map((a) => (a.id === x.id ? x : a))
      : [x, ...items];
    localStorage.setItem(key, JSON.stringify(data));
    setItems(data);
    setPopup("");
    msg("Đã lưu thay đổi");
    if (x.k === 1 && x.date) select(x.date);
  };
  const search = (x: Item, term = q) =>
    [
      x.name,
      x.owner,
      x.place,
      get(x.event)?.name,
      x.next,
      ...Object.values(x.source?.values ?? {}),
    ]
      .join(" ")
      .toLowerCase()
      .includes(term.toLowerCase().trim());
  const weekday = (s: string) => (new Date(s + "T12:00").getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) =>
    shift(selected, i - weekday(selected)),
  );
  const agenda = activities
    .filter((x) => onDay(x, selected))
    .sort((a, b) =>
      (a.time || "").localeCompare(b.time || "", undefined, { numeric: true }),
    );
  const schedule = (
    <section className="schedule">
      <header>
        <h2>{tr(page === 2 ? "Lịch tuần" : "Lịch hoạt động")}</h2>
        <div className="weekTools">
          <button onClick={() => select(today)}>{tr("Hôm nay")} </button>
          <button
            aria-label={tr("Tuần trước")}
            onClick={() => select(shift(selected, -7))}
          >
            <ChevronLeft />
          </button>
          <b>
            {lang === "en"
              ? new Date(selected + "T12:00").toLocaleDateString("en-GB", {
                  month: "long",
                  year: "numeric",
                })
              : "Tháng " +
                Number(selected.slice(5, 7)) +
                ", " +
                selected.slice(0, 4)}
          </b>
          <button
            aria-label={tr("Tuần sau")}
            onClick={() => select(shift(selected, 7))}
          >
            <ChevronRight />
          </button>
        </div>
      </header>
      <div className="week">
        {week.map((s, i) => (
          <button
            key={s}
            className={s === selected ? "chosen" : s === today ? "today" : ""}
            onClick={() => select(s)}
          >
            {lang === "en"
              ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]
              : ["T2", "T3", "T4", "T5", "T6", "T7", "CN"][i]}
            <strong>{s.slice(-2)}</strong>
            {activities.some((x) => onDay(x, s)) && <i />}
          </button>
        ))}
      </div>
      <div className="agenda">
        {agenda.map((x) => {
          const Icon = x.name.includes("Tiệc")
            ? Utensils
            : x.name.includes("Khảo")
              ? MapPin
              : Video;
          return (
            <button className="slot" key={x.id} onClick={() => open(x)}>
              <span>
                {x.time || "--:--"}
                <small>{x.end}</small>
              </span>
              <span
                className={
                  "tile " +
                  (Icon === Video
                    ? "blue"
                    : Icon === MapPin
                      ? "violet"
                      : "orange")
                }
              >
                <Icon />
              </span>
              <span>
                {x.name}
                {x.status === "Dự kiến" && " · " + tr("Dự kiến")}
                <small>{x.place || get(x.event)?.name}</small>
              </span>
              <ChevronRight />
            </button>
          );
        })}
        {!agenda.length && (
          <div className="empty">
            {tr("Chưa có hoạt động ngày")} {formatDate(selected)}
            {demo && (
              <button className="link" onClick={() => create(1)}>
                + {tr("Thêm hoạt động")}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
  const gradient = counts
    .map((n, i) => {
      const start =
          (360 * counts.slice(0, i).reduce((a, b) => a + b, 0)) /
          (chartItems.length || 1),
        angle = start + (360 * n) / (chartItems.length || 1);
      return n
        ? colors[i % colors.length] +
            " " +
            start +
            "deg " +
            (angle - 1.5) +
            "deg, white " +
            (angle - 1.5) +
            "deg " +
            angle +
            "deg"
        : "";
    })
    .filter(Boolean)
    .join(",");
  const chart = (
    <section className="chart">
      <header>
        <h2>{live ? tr("Trạng thái sự kiện") : tr("Tiến độ công việc")} </h2>
        <button className="link" onClick={() => go(live ? 1 : 3)}>
          {tr("Xem tất cả")} <ArrowRight />
        </button>
      </header>
      <div
        className="ring"
        style={{
          background: gradient ? "conic-gradient(" + gradient + ")" : "#eee",
        }}
      >
        <div>
          <strong>{chartItems.length}</strong>
          {live ? nav[1] : nav[3]}
        </div>
      </div>
      <div className="legend">
        {chartGroups.map((name, i) => (
          <button key={i} onClick={() => go(live ? 1 : 3, name)}>
            <i style={{ background: colors[i % colors.length] }} />
            {tr(name)}
            <b>{counts[i]}</b>
            <small>
              {Math.round((100 * counts[i]) / (chartItems.length || 1))}%
            </small>
          </button>
        ))}
      </div>
    </section>
  );
  const stats = live
    ? ([
        [nav[1], events.length, CalendarCheck, "blue", 1, ""],
        [
          tr("Đang làm"),
          events.filter((x) => x.status === "Đang làm").length,
          Clock3,
          "orange",
          1,
          "Đang làm",
        ],
        [
          tr("Chưa bắt đầu"),
          events.filter((x) => x.status === "Chưa bắt đầu").length,
          ListChecks,
          "violet",
          1,
          "Chưa bắt đầu",
        ],
        [
          tr("Hoàn tất"),
          events.filter((x) => x.status === "Hoàn tất").length,
          ClipboardCheck,
          "green",
          1,
          "Hoàn tất",
        ],
      ] as const)
    : ([
        [
          "Sự kiện đang mở",
          events.filter((x) => x.status !== "Hoàn tất").length,
          CalendarCheck,
          "blue",
          1,
          "Đang mở",
        ],
        ["Chờ phê duyệt", pending.length, ClipboardCheck, "orange", 5, ""],
        [
          "Việc chưa hoàn tất",
          tasks.length - counts[0],
          ListChecks,
          "violet",
          3,
          "Chưa hoàn tất",
        ],
        [
          "Cần follow-up",
          partners.filter((x) => x.status === "Đã gặp").length,
          Users,
          "green",
          4,
          "Đã gặp",
        ],
      ] as const);
  const metrics = (
    <div className="metrics">
      {stats.map(([label, value, Icon, tone, p, f]) => (
        <button key={p} onClick={() => go(p, f)}>
          <span className={"tile " + tone}>
            <Icon />
          </span>
          <span>
            {tr(label)}
            <strong>{value}</strong>
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
  function badge(x: Item) {
    const s = !live && x.k === 2 ? groups[group(x)] : x.status;
    return (
      <em
        className={
          ["Đã duyệt", "Hoàn tất", "Đã chốt", "Đã follow-up"].includes(s)
            ? "green"
            : s === "Chờ duyệt" || s === "Dự kiến"
              ? "orange"
              : s === "Quá hạn" || s === "Cần bổ sung"
                ? "red"
                : s === "Đang triển khai" || s === "Đang làm"
                  ? "blue"
                  : "gray"
        }
      >
        {tr(s)}
      </em>
    );
  }
  function list(data: Item[]) {
    return data.length ? (
      data.map((x) => (
        <button className="result" key={x.id} onClick={() => open(x)}>
          <span>
            {x.name}
            <small>
              {tr(types[x.k])} · {x.owner} · {displayDate(x)}
            </small>
          </span>
          {badge(x)}
          <ChevronRight />
        </button>
      ))
    ) : (
      <div className="empty">{tr("Không có bản ghi phù hợp")} </div>
    );
  }
  const kind = page >= 1 && page <= 4 ? page - 1 : 0;
  const rows = (
    page === 5 ? pending : page === 2 ? activities : by(kind)
  ).filter(
    (x) =>
      !page ||
      ((!selection || selection.ids.has(x.id)) &&
        search(x) &&
        (!filter ||
          (filter === "Đang mở" || filter === "Chưa hoàn tất"
            ? x.status !== "Hoàn tất"
            : (!live && kind === 2 ? groups[group(x)] : x.status) === filter))),
  );
  if (live)
    rows.sort((a, b) =>
      page === 0
        ? b.date.localeCompare(a.date)
        : (a.date || "9999").localeCompare(b.date || "9999"),
    );
  function displayDate(x: Item) {
    return x.source?.date && (!x.date || x.source.until !== x.date)
      ? x.source.date
      : formatDate(x.date);
  }
  function progress(x: Item) {
    const related = tasks.filter((t) => t.event === x.id);
    return related.length
      ? Math.round(
          (related.filter((t) => t.status === "Hoàn tất").length * 100) /
            related.length,
        )
      : null;
  }
  function download() {
    const csv = [
      [
        "Sự kiện",
        "Phụ trách",
        "Ngày",
        "Trạng thái",
        live ? t("Đơn vị", "Business unit") : "Tiến độ (%)",
      ].map(tr),
      ...events.map((x) => [
        x.name,
        x.owner,
        displayDate(x),
        tr(x.status),
        live ? x.source?.unit : progress(x),
      ]),
    ]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Geleximco-" + today + ".csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  const table = (
    <section ref={recordsRef} className="records">
      <header>
        <h2>
          {live && page === 3
            ? t("Công việc truyền thông", "Communications work")
            : tr(
                !page
                  ? "Sự kiện gần đây"
                  : page === 6
                    ? "Báo cáo sự kiện"
                    : page === 5
                      ? "Hồ sơ chờ duyệt"
                      : "Tất cả " + types[kind].toLowerCase(),
              )}
        </h2>
        {!page ? (
          <button className="link" onClick={() => go(1)}>
            {tr("Xem tất cả")} <ArrowRight />
          </button>
        ) : (
          page !== 6 && (
            <div className="filters">
              <input
                placeholder={tr("Tìm kiếm...")}
                value={q}
                onChange={(e) => query(e.target.value)}
              />
              {page !== 5 && (
                <select
                  aria-label={tr("Trạng thái")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">{tr("Mọi trạng thái")} </option>

                  {(live
                    ? kind === 2
                      ? taskStates
                      : eventStates
                    : kind === 2
                      ? ["Chưa hoàn tất", ...groups]
                      : kind === 0
                        ? ["Đang mở", ...states[0]]
                        : states[kind]
                  ).map((s) => (
                    <option key={s} value={s}>
                      {tr(s)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )
        )}
      </header>
      {selection && (
        <div className="chart-filter">
          <button
            onClick={() => setSelection(null)}
            aria-label={t("Bỏ bộ lọc biểu đồ", "Clear chart filter")}
          >
            {selection.label}
            <X />
          </button>
          <span aria-live="polite">
            {rows.length} {t("kết quả", "results")}
          </span>
        </div>
      )}
      <div className={live ? "scroll workbook-table" : "scroll"}>
        <table>
          <thead>
            <tr>
              <th>{live && page === 2 ? tr(types[0]) : tr(types[kind])}</th>
              <th>{tr("Phụ trách")} </th>
              <th>
                {tr(
                  [
                    "Ngày diễn ra",
                    "Thời gian",
                    live ? t("Ngày đăng", "Publish date") : "Hạn xử lý",
                    "Hạn follow-up",
                  ][kind],
                )}
              </th>
              <th>{tr("Trạng thái")} </th>
              <th>
                {tr(
                  [
                    live ? t("Đơn vị", "Business unit") : "Tiến độ",
                    "Địa điểm",
                    live ? t("Kênh", "Channel") : "Hoạt động",
                    "Bước tiếp theo",
                  ][kind],
                )}
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, page ? undefined : 5).map((x) => {
              const percent = progress(x);
              return (
                <tr key={x.id} onClick={() => open(x)}>
                  <td>
                    <button onClick={() => open(x)}>
                      {x.photo && (
                        <span
                          className="photo"
                          style={{
                            backgroundImage: "url(/" + x.photo + ".jpg)",
                          }}
                        />
                      )}
                      <span>
                        {x.name}
                        <small>
                          {x.k === 0
                            ? tr(x.category || "")
                            : x.k === 3
                              ? x.place
                              : get(x.event)?.name}
                        </small>
                      </span>
                    </button>
                  </td>
                  <td>
                    {x.owner && <Avatar name={x.owner} />}
                    {x.owner || "—"}
                  </td>
                  <td>
                    {displayDate(x)} {x.time} {x.end && "– " + x.end}
                  </td>
                  <td>{badge(x)}</td>
                  <td>
                    {live ? (
                      [x.source?.unit, x.place, x.category][kind] || "—"
                    ) : kind ? (
                      [null, x.place, get(x.activity)?.name, x.next][kind] ||
                      "—"
                    ) : percent === null ? (
                      "—"
                    ) : (
                      <div className="progress">
                        <div>
                          <i style={{ width: percent + "%" }} />
                        </div>
                        {percent}%
                      </div>
                    )}
                  </td>
                  <td>
                    <ChevronRight />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty">{tr("Không có bản ghi phù hợp")} </div>
        )}
      </div>
    </section>
  );
  return (
    <LanguageContext.Provider value={lang}>
      <div className={menu ? "shell toggle" : "shell"}>
        <div className="shade" onClick={() => toggle(false)} />
        <aside>
          <div className="brand">
            <span />
            GELEXIMCO
          </div>
          <nav>
            {nav.map((t, i) => {
              const Icon = icons[i];
              return (
                <div key={i}>
                  {i === 0 ? (
                    <h4>{tr("Không gian làm việc")} </h4>
                  ) : i === 5 ? (
                    <h4>{tr("Quản lý")} </h4>
                  ) : null}
                  <button
                    onClick={() => go(i)}
                    className={page === i ? "active" : ""}
                  >
                    <Icon />
                    {t}
                    {i === 5 && pending.length > 0 && (
                      <strong>{pending.length}</strong>
                    )}
                  </button>
                </div>
              );
            })}
          </nav>
          <button className="help" onClick={() => setPopup("help")}>
            <CircleHelp />
            {tr("Hướng dẫn")}{" "}
          </button>
          {!demo ? (
            <button className="profile" onClick={() => go(7)}>
              <FileSpreadsheet />
              <span>
                Google Sheets
                <small>
                  {live
                    ? t("Chỉ đọc", "Read only")
                    : t("Kết nối", "Connection")}
                </small>
              </span>
            </button>
          ) : (
            <button className="profile" onClick={() => setPopup("profile")}>
              <Avatar name="Minh Anh" />
              <span>
                Nguyễn Minh Anh<small>{tr("Điều phối viên")} </small>
              </span>
              <ChevronsUpDown />
            </button>
          )}
        </aside>
        <main>
          <div className="bar">
            <button aria-label="Menu" onClick={() => toggle(!menu)}>
              <PanelLeft />
            </button>
            <span className="divider" />
            <Building2 />
            {tr("Ban Truyền thông")} <ChevronRight />
            <span>{nav[page]}</span>
            <button
              className="find"
              onClick={() => {
                const sheetSearch = document.querySelector<HTMLInputElement>(
                  ".sheet-view input[type=search]",
                );
                if (sheetSearch) {
                  sheetSearch.focus();
                  return;
                }
                setGlobalQuery("");
                setPopup("search");
              }}
            >
              <Search />
              <span>{tr("Tìm kiếm...")} </span>
              <kbd>⌘ K</kbd>
            </button>
            <div
              className="languages"
              role="group"
              aria-label={lang === "en" ? "Language" : "Ngôn ngữ"}
            >
              {(["vi", "en"] as const).map((code) => (
                <button
                  key={code}
                  lang={code}
                  aria-label={code === "vi" ? "Tiếng Việt" : "English"}
                  aria-pressed={lang === code}
                  onClick={() => {
                    setLang(code);
                    localStorage.setItem("geleximco-language", code);
                  }}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              aria-label={tr("Thông báo")}
              className="bell"
              onClick={() => setPopup("alerts")}
            >
              <Bell />
              {alerts.length > 0 && <i />}
            </button>
          </div>
          {page === 7 ? (
            <SheetsView lang={lang} />
          ) : !live && !demo ? (
            <article>
              <h1>{nav[page]}</h1>
              <section className="empty connect-panel">
                <FileSpreadsheet />
                {mode === "loading" ? (
                  t("Đang tải dữ liệu…", "Loading workbook…")
                ) : (
                  <>
                    {" "}
                    <h2>
                      {mode === "error"
                        ? t(
                            "Không tải được dữ liệu",
                            "Unable to load the workbook",
                          )
                        : t("Kết nối Google Sheets", "Connect Google Sheets")}
                    </h2>
                    <p>
                      {t(
                        "Đăng nhập bằng tài khoản có quyền xem bảng tính để xem dữ liệu thật.",
                        "Sign in with access to the workbook to view live records.",
                      )}
                    </p>
                    <form action="/api/sheets/connect" method="post">
                      <button className="primary">
                        {t("Kết nối Google", "Connect Google")}
                      </button>
                    </form>
                    <button
                      className="link"
                      onClick={() => refresh((v) => v + 1)}
                    >
                      {t("Thử lại", "Retry")}
                    </button>
                    <button onClick={useDemo}>
                      {t("Xem bản dùng thử", "Open local demo")}
                    </button>
                  </>
                )}
              </section>
            </article>
          ) : (
            <article>
              <header className="heading">
                <div>
                  <h1>{nav[page]}</h1>
                  <p>
                    {page
                      ? tr("Ban Truyền thông") + " · Geleximco"
                      : lang === "en"
                        ? new Date(today + "T12:00").toLocaleDateString(
                            "en-GB",
                            {
                              dateStyle: "full",
                            },
                          )
                        : (weekday(today) === 6
                            ? "Chủ nhật"
                            : "Thứ " +
                              ["Hai", "Ba", "Tư", "Năm", "Sáu", "Bảy"][
                                weekday(today)
                              ]) +
                          ", " +
                          today.slice(8) +
                          " tháng " +
                          Number(today.slice(5, 7)) +
                          ", " +
                          today.slice(0, 4)}
                  </p>
                </div>
                {live && page !== 6 ? (
                  <button
                    className="primary"
                    onClick={() => refresh((v) => v + 1)}
                  >
                    <RefreshCw />
                    {t("Tải lại", "Refresh")}
                  </button>
                ) : page === 6 ? (
                  <button className="primary" onClick={download}>
                    <Download />
                    {tr("Xuất CSV")}{" "}
                  </button>
                ) : (
                  <div className="create">
                    <button
                      className="primary"
                      onClick={() =>
                        page && page < 5
                          ? create(kind)
                          : setPopup(popup === "new" ? "" : "new")
                      }
                    >
                      <Plus />
                      {tr(
                        page && page < 5
                          ? "Thêm " + types[kind].toLowerCase()
                          : "Tạo mới",
                      )}
                      {(!page || page === 5) && <ChevronDown />}
                    </button>
                    {popup === "new" && (
                      <>
                        <div className="cover" onClick={() => setPopup("")} />
                        <section className="dropdown">
                          {types.map((t, i) => {
                            const Icon = icons[i + 1];
                            return (
                              <button key={t} onClick={() => create(i)}>
                                <Icon />
                                {tr(t)}
                              </button>
                            );
                          })}
                        </section>
                      </>
                    )}
                  </div>
                )}
              </header>
              <div className="source-note">
                <FileSpreadsheet />
                {demo
                  ? t("Bản dùng thử · Dữ liệu cục bộ", "Demo · Local data")
                  : page === 3
                    ? t(
                        "Google Sheets · Truyền thông nội bộ & Social Post · Chỉ đọc",
                        "Google Sheets · Internal communications & Social Post · Read only",
                      )
                    : t(
                        "Google Sheets · Dữ liệu chỉ đọc",
                        "Google Sheets · Read only",
                      )}{" "}
                <button className="link" onClick={() => go(7)}>
                  {t("Mở bảng tính", "View tabs")} <ArrowRight />
                </button>
              </div>
              {live && unavailable.length > 0 && (
                <div role="status" className="source-note">
                  {t("Không tải được trang tính", "Could not load")}{" "}
                  {unavailable.join(", ")}
                  <button
                    className="link"
                    onClick={() => refresh((v) => v + 1)}
                  >
                    {t("Thử lại", "Retry")}
                  </button>
                </div>
              )}
              {(!page || page === 6) && metrics}
              {!page && (
                <>
                  <div className="split">
                    {schedule}
                    {chart}
                  </div>
                  <Volume items={events} lang={lang} pick={pick} />
                </>
              )}
              {page === 1 && (
                <div className="viz-pair">
                  <Volume items={events} lang={lang} pick={pick} />
                  <Breakdown
                    items={events}
                    lang={lang}
                    pick={pick}
                    dimensions={
                      live
                        ? ["category", "unit", "priority", "owner"]
                        : ["category", "owner"]
                    }
                  />
                </div>
              )}
              {page === 2 && (
                <div className="split schedule-pair">
                  {schedule}
                  <MonthGrid
                    items={activities}
                    lang={lang}
                    selected={selected}
                    select={select}
                  />
                </div>
              )}
              {page === 3 && (
                <div className="viz-pair">
                  <Breakdown
                    items={tasks}
                    lang={lang}
                    pick={pick}
                    dimensions={live ? ["channel"] : ["owner"]}
                  />
                  <Breakdown
                    items={tasks}
                    lang={lang}
                    pick={pick}
                    dimensions={["status"]}
                  />
                </div>
              )}
              {page === 6 && (
                <>
                  <div className="split">
                    <Volume items={events} lang={lang} pick={pick} />
                    {chart}
                  </div>
                  <div className="viz-pair">
                    <Breakdown
                      items={events}
                      lang={lang}
                      pick={pick}
                      dimensions={live ? ["priority"] : ["status"]}
                    />
                    <Breakdown
                      items={events}
                      lang={lang}
                      pick={pick}
                      dimensions={
                        live
                          ? ["unit", "category", "owner"]
                          : ["category", "owner"]
                      }
                    />
                  </div>
                </>
              )}
              {live && (page === 4 || page === 5) ? (
                <section className="empty">
                  {page === 4
                    ? t(
                        "Bảng tính chưa có danh sách đối tác.",
                        "The workbook has no partner directory.",
                      )
                    : t(
                        "Bảng tính chưa có dữ liệu phê duyệt.",
                        "The workbook has no approval records.",
                      )}
                </section>
              ) : (
                table
              )}
              {live && !page && links.length > 0 && (
                <section className="resources">
                  <h2>{t("Tài liệu", "Resources")}</h2>
                  {links.map(({ href, name }) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {name || href}
                      <ArrowRight />
                    </a>
                  ))}
                </section>
              )}
            </article>
          )}
        </main>
        {popup === "edit" && live && edit?.source && (
          <Modal title={edit.name} close={() => setPopup("")}>
            <div className="pad">
              <p>
                {edit.source.title} · {t("Dòng", "Row")} {edit.source.row}
              </p>
              <dl className="source-fields">
                {Object.entries(edit.source.values).map(
                  ([key, v]) =>
                    v !== null &&
                    v !== "" && (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>
                          {/^https?:\/\/[^\s]+$/i.test(String(v)) ? (
                            <a
                              href={String(v)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {String(v)}
                            </a>
                          ) : (
                            String(v)
                          )}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
            </div>
          </Modal>
        )}
        {popup === "edit" && demo && edit && (
          <Editor
            key={edit.id}
            item={edit}
            items={items}
            save={save}
            close={() => setPopup("")}
            create={create}
            open={open}
          />
        )}
        {popup === "search" && (
          <Modal title={tr("Tìm kiếm")} close={() => setPopup("")}>
            <div className="pad">
              <input
                autoFocus
                placeholder={tr("Tên, người phụ trách, địa điểm...")}
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
              />
              {list(items.filter((x) => search(x, globalQuery)))}
            </div>
          </Modal>
        )}
        {popup === "alerts" && (
          <Modal title={tr("Cần xử lý")} close={() => setPopup("")}>
            <div className="pad">{list(alerts)}</div>
          </Modal>
        )}
        {popup === "help" && !demo && (
          <Modal title={tr("Hướng dẫn")} close={() => setPopup("")}>
            <div className="pad info">
              {t(
                "Dữ liệu chỉ đọc từ Google Sheets. Mở một dòng để xem chi tiết. Chỉnh sửa trong bảng tính rồi tải lại trang.",
                "Records are read-only. Open a row for details. Make changes in Google Sheets, then refresh the page.",
              )}
            </div>
          </Modal>
        )}
        {demo && ["help", "profile"].includes(popup) && (
          <Modal
            title={
              popup === "help" ? tr("Hướng dẫn sử dụng") : "Nguyễn Minh Anh"
            }
            close={() => setPopup("")}
          >
            <div className="pad info">
              {popup === "help" ? (
                <>
                  {tr(
                    "Tìm sự kiện trước khi tạo mới để tránh trùng hồ sơ. Mở sự kiện để cập nhật tài liệu, ghi quyết định và thêm hoạt động, công việc hoặc đối tác liên quan.",
                  )}{" "}
                  <br />
                  <br />
                  {tr(
                    "Chọn ngày để xem lịch. Bấm vào số liệu hoặc chú thích biểu đồ để xem danh sách tương ứng. Vào Báo cáo để xuất CSV.",
                  )}{" "}
                </>
              ) : (
                tr("Điều phối viên · Ban Truyền thông")
              )}
              <p>
                {tr(
                  "Bản dùng thử với dữ liệu mẫu. Thay đổi chỉ lưu trong trình duyệt này.",
                )}{" "}
              </p>
            </div>
          </Modal>
        )}
        {flash && (
          <div className="toast">
            <Check />
            {tr(flash)}
          </div>
        )}
      </div>
    </LanguageContext.Provider>
  );
}
function Editor({
  item,
  items,
  save,
  close,
  create,
  open,
}: {
  item: Item;
  items: Item[];
  save: (x: Item) => void;
  close: () => void;
  create: (k: number, x: Item) => void;
  open: (x: Item) => void;
}) {
  const tr = useTranslate();
  const [x, set] = useState(item);
  const k = x.k,
    exists = items.some((y) => y.id === x.id),
    dirty = x !== item;
  const update = (field: string, v: string) =>
    set({ ...x, [field]: v, ...(field === "event" ? { activity: "" } : {}) });
  function field(
    label: string,
    key: Exclude<keyof Item, "source">,
    type = "text",
    required = false,
    wide = false,
  ) {
    return (
      <label className={wide ? "wide" : ""}>
        {tr(label)}
        {required ? " *" : ""}
        <input
          type={type}
          required={required}
          pattern={type === "text" ? ".*\\S.*" : undefined}
          value={x[key] ?? ""}
          list={key === "owner" ? "owners" : undefined}
          onChange={(e) => update(key, e.target.value)}
        />
      </label>
    );
  }
  const timeError = k === 1 && x.time && x.end && x.time >= x.end;
  const related = items.filter((y) =>
    k === 0 ? y.event === x.id : k === 1 && y.activity === x.id,
  );
  const decision = ["Đã duyệt", "Cần bổ sung"].includes(x.status);
  return (
    <Modal
      title={tr((exists ? "Chi tiết " : "Thêm ") + types[k].toLowerCase())}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!timeError) save(x);
        }}
      >
        <div className="fields">
          {field(
            k === 3 ? "Tên liên hệ" : "Tên " + types[k].toLowerCase(),
            "name",
            "text",
            true,
            true,
          )}
          {k === 0 ? (
            <label>
              {tr("Loại sự kiện")}{" "}
              <select
                value={x.category || ""}
                required
                onChange={(e) => update("category", e.target.value)}
              >
                <option value="">{tr("Chọn loại")} </option>
                {["Tài trợ", "Đối ngoại", "Nội bộ"].map((s) => (
                  <option key={s} value={s}>
                    {tr(s)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              {tr("Sự kiện")}{" "}
              <select
                required={k !== 3}
                value={x.event || ""}
                onChange={(e) => update("event", e.target.value)}
              >
                <option value="">{tr("Chọn sự kiện")} </option>
                {items
                  .filter((y) => !y.k)
                  .map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            {tr("Trạng thái")}{" "}
            <select
              value={x.status}
              onChange={(e) => update("status", e.target.value)}
            >
              {states[k].map((s) => (
                <option key={s} value={s}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </label>
          {field("Phụ trách", "owner", "text", true)}
          <datalist id="owners">
            {people.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </datalist>
          {field(
            ["Ngày dự kiến", "Ngày hoạt động", "Hạn xử lý", "Hạn follow-up"][k],
            "date",
            "date",
            k === 2,
          )}
          {k === 1 && (
            <>
              {field("Bắt đầu", "time", "time")}
              {field("Kết thúc", "end", "time")}
              {timeError && (
                <p className="wide red">
                  {tr("Giờ kết thúc phải sau giờ bắt đầu.")}{" "}
                </p>
              )}
              {field("Địa điểm", "place", "text", false, true)}
            </>
          )}
          {k >= 2 && (
            <label className="wide">
              {tr("Hoạt động liên quan")}{" "}
              <select
                value={x.activity || ""}
                onChange={(e) => update("activity", e.target.value)}
              >
                <option value="">{tr("Chưa liên kết")} </option>
                {items
                  .filter((y) => y.k === 1 && y.event === x.event)
                  .map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {k === 3 && field("Tổ chức", "place", "text", false, true)}
          {(k === 0 || k === 3) &&
            field("Hành động tiếp theo", "next", "text", false, true)}
          <label className="wide">
            {
              [
                "Nguồn tin và ghi chú",
                "Nội dung hoạt động",
                "Ghi chú và kết quả",
                "Ghi chú cuộc gặp",
              ].map(tr)[k]
            }
            <textarea
              value={x.notes || ""}
              onChange={(e) => update("notes", e.target.value)}
            />
          </label>
          {k === 0 && (
            <>
              {field("Liên kết hồ sơ, email", "link", "url", false, true)}
              <h3 className="wide">{tr("Quyết định phê duyệt")} </h3>
              {field("Người duyệt", "approver", "text", decision)}
              {field("Ngày duyệt", "decision", "date", decision)}
              {field(
                "Căn cứ và phạm vi phê duyệt",
                "scope",
                "text",
                decision,
                true,
              )}
            </>
          )}
        </div>
        {exists && k !== 2 && (
          <div className="related">
            <h3>{k === 3 ? "Follow-up" : tr("Liên kết")}</h3>
            {dirty ? (
              <small>{tr("Lưu thay đổi trước khi mở bản ghi khác.")} </small>
            ) : (
              <>
                <div>
                  {(k === 0 ? [1, 2, 3] : k === 1 ? [2, 3] : [2]).map((i) => (
                    <button type="button" key={i} onClick={() => create(i, x)}>
                      + {tr(types[i])}
                    </button>
                  ))}
                </div>
                {related.map((y) => (
                  <button
                    className="result"
                    type="button"
                    key={y.id}
                    onClick={() => open(y)}
                  >
                    {y.name}
                    <small>{tr(y.status)}</small>
                    <ChevronRight />
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <footer>
          <button type="button" onClick={close}>
            {tr("Hủy")}{" "}
          </button>
          <button className="primary">{tr("Lưu thay đổi")} </button>
        </footer>
      </form>
    </Modal>
  );
}
