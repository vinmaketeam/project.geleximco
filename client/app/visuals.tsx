import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { day, shift, type Item } from "./data";
import { onDay } from "./workbook";
import { useTranslate, type Language } from "./language";

type Props = {
  items: Item[];
  lang: Language;
  pick: (label: string, items: Item[]) => void;
};
const date = (iso: string) => new Date(iso + "T12:00");
const monday = (iso: string) => shift(iso, -((date(iso).getDay() + 6) % 7));
const nextMonth = (iso: string, offset: number) =>
  day(new Date(date(iso).getFullYear(), date(iso).getMonth() + offset, 1, 12));
const locale = (lang: Language) => (lang === "vi" ? "vi-VN" : "en-GB");
function format(
  iso: string,
  lang: Language,
  options: Intl.DateTimeFormatOptions,
) {
  return date(iso).toLocaleDateString(locale(lang), options);
}

export function Volume({ items, lang, pick }: Props) {
  const vi = lang === "vi";
  const [monthly, setMonthly] = useState(false);
  const [offset, setOffset] = useState(0);
  const buckets = new Map<string, Item[]>();
  for (const item of items) {
    if (!item.date) continue;
    const start = monthly ? item.date.slice(0, 7) + "-01" : monday(item.date);
    const list = buckets.get(start) ?? [];
    list.push(item);
    buckets.set(start, list);
  }
  const keys = [...buckets.keys()].sort();
  const periods: string[] = [];
  for (
    let d = keys[0];
    d && d <= keys[keys.length - 1];
    d = monthly ? nextMonth(d, 1) : shift(d, 7)
  )
    periods.push(d);
  const count = 10;
  const back = Math.min(offset, Math.max(0, periods.length - count));
  const end = periods.length - back;
  const shown = periods.slice(Math.max(0, end - count), end);
  const max = Math.max(1, ...shown.map((d) => buckets.get(d)?.length ?? 0));
  const total = shown.reduce((n, d) => n + (buckets.get(d)?.length ?? 0), 0);
  const label = (d: string) =>
    format(
      d,
      lang,
      monthly
        ? { month: "short", year: "numeric" }
        : { day: "numeric", month: "short", year: "numeric" },
    ) +
    (monthly
      ? ""
      : " – " +
        format(shift(d, 6), lang, {
          day: "numeric",
          month: "short",
          year: "numeric",
        }));
  return (
    <section className="viz volume">
      <header>
        <div>
          <h2>{vi ? "Số sự kiện theo thời gian" : "Event volume"}</h2>
          <p>
            {vi ? "Theo ngày bắt đầu" : "By start date"} · {total}{" "}
            {vi ? "sự kiện" : "events"}
            {!monthly &&
              (vi ? " · Tuần bắt đầu từ T2" : " · Weeks start Monday")}
            {shown.length > 0 && (
              <>
                {" "}
                · {shown[0].slice(0, 4)}
                {shown[0].slice(0, 4) !== shown[shown.length - 1].slice(0, 4) &&
                  "–" + shown[shown.length - 1].slice(0, 4)}
              </>
            )}
          </p>
        </div>
        <div className="period-switch">
          {[vi ? "Tuần" : "Week", vi ? "Tháng" : "Month"].map((name, i) => (
            <button
              key={name}
              aria-pressed={monthly === !!i}
              onClick={() => {
                setMonthly(!!i);
                setOffset(0);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </header>
      {!shown.length ? (
        <div className="empty">
          {vi ? "Chưa có ngày diễn ra" : "No dated events"}
        </div>
      ) : (
        <>
          <div className="plot-scroll">
            <div
              className="columns"
              style={{ minWidth: shown.length * (monthly ? 48 : 30) }}
            >
              {shown.map((d) => {
                const rows = buckets.get(d) ?? [];
                const completed = rows.filter(
                  (x) => x.status === "Hoàn tất",
                ).length;
                const description =
                  label(d) +
                  " · " +
                  rows.length +
                  " · " +
                  completed +
                  (vi ? " hoàn tất" : " completed");
                return (
                  <button
                    key={d}
                    disabled={!rows.length}
                    title={description}
                    aria-label={description}
                    onClick={() => pick(label(d), rows)}
                  >
                    <span className="column-space">
                      <b>{rows.length}</b>
                      <span
                        className="column"
                        style={{ height: (rows.length / max) * 82 + "%" }}
                      >
                        <i
                          style={{
                            height:
                              (completed / (rows.length || 1)) * 100 + "%",
                          }}
                        />
                      </span>
                    </span>
                    <span>
                      {format(
                        d,
                        lang,
                        monthly
                          ? { year: "2-digit", month: "short" }
                          : { day: "2-digit", month: "2-digit" },
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="volume-key">
            <span>
              <i />
              {vi ? "Hoàn tất" : "Completed"}
            </span>
            <span>
              <i />
              {vi ? "Trạng thái khác" : "Other statuses"}
            </span>
            {periods.length > count && (
              <>
                <button
                  aria-label={vi ? "Kỳ trước" : "Earlier periods"}
                  disabled={end <= count}
                  onClick={() => setOffset(back + count)}
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label={vi ? "Kỳ sau" : "Later periods"}
                  disabled={!back}
                  onClick={() => setOffset(Math.max(0, back - count))}
                >
                  <ChevronRight />
                </button>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}

type Dimension =
  "category" | "unit" | "priority" | "channel" | "status" | "owner";
export function Breakdown({
  items,
  lang,
  pick,
  dimensions,
}: Props & { dimensions: Dimension[] }) {
  const vi = lang === "vi",
    tr = useTranslate();
  const labels = {
    category: vi ? "Loại sự kiện" : "Event category",
    unit: vi ? "Đơn vị" : "Business unit",
    priority: vi ? "Mức độ ưu tiên" : "Priority",
    channel: vi ? "Kênh đăng" : "Publishing channel",
    status: vi ? "Trạng thái" : "Status",
    owner: vi ? "Người phụ trách" : "Owner",
  };
  const [choice, setChoice] = useState(dimensions[0]);
  const [expanded, setExpanded] = useState(false);
  const field = dimensions.includes(choice) ? choice : dimensions[0];
  const buckets = new Map<string, Item[]>();
  for (const item of items) {
    const raw = {
      category: item.category,
      unit: item.source?.unit,
      priority: item.source?.priority,
      channel: item.category,
      status: item.status,
      owner: item.owner,
    }[field];
    const label = raw ? tr(raw) : vi ? "Chưa cập nhật" : "Not recorded";
    const list = buckets.get(label) ?? [];
    list.push(item);
    buckets.set(label, list);
  }
  const groups = [...buckets.entries()].sort(
    (a, b) => b[1].length - a[1].length,
  );
  return (
    <section className={"viz breakdown " + field}>
      <header>
        <h2>{labels[field]}</h2>
        {dimensions.length > 1 ? (
          <select
            aria-label={vi ? "Nhóm theo" : "Group by"}
            value={field}
            onChange={(e) => {
              setChoice(e.target.value as Dimension);
              setExpanded(false);
            }}
          >
            {dimensions.map((d) => (
              <option key={d} value={d}>
                {labels[d]}
              </option>
            ))}
          </select>
        ) : (
          <small>
            {items.length} {vi ? "mục" : "items"}
          </small>
        )}
      </header>
      {!groups.length && (
        <div className="empty">{vi ? "Chưa có dữ liệu" : "No data"}</div>
      )}
      {groups.slice(0, expanded ? undefined : 5).map(([label, rows]) => (
        <button className="rank" key={label} onClick={() => pick(label, rows)}>
          <span>{label}</span>
          <b>{rows.length}</b>
          <small>{Math.round((rows.length / items.length) * 100)}%</small>
          <span className="track">
            <i style={{ width: (rows.length / items.length) * 100 + "%" }} />
          </span>
        </button>
      ))}
      {groups.length > 5 && (
        <button className="link" onClick={() => setExpanded(!expanded)}>
          {expanded
            ? vi
              ? "Thu gọn"
              : "Show less"
            : (vi ? "Xem tất cả" : "Show all") + " (" + groups.length + ")"}
        </button>
      )}
    </section>
  );
}

export function MonthGrid({
  items,
  lang,
  selected,
  select,
}: {
  items: Item[];
  lang: Language;
  selected: string;
  select: (d: string) => void;
}) {
  const vi = lang === "vi";
  const start = selected.slice(0, 7) + "-01";
  const next = nextMonth(start, 1);
  const days = [];
  for (let d = start; d < next; d = shift(d, 1))
    days.push({ d, n: items.filter((x) => onDay(x, d)).length });
  const peak = Math.max(1, ...days.map((x) => x.n));
  return (
    <section className="viz month-grid">
      <header>
        <h2>{format(start, lang, { month: "long", year: "numeric" })}</h2>
        <div>
          <button
            aria-label={vi ? "Tháng trước" : "Previous month"}
            onClick={() => select(nextMonth(start, -1))}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label={vi ? "Tháng sau" : "Next month"}
            onClick={() => select(next)}
          >
            <ChevronRight />
          </button>
        </div>
      </header>
      <div className="month-body">
        {(vi
          ? ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
          : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
        ).map((d) => (
          <span key={d}>{d}</span>
        ))}
        {days.map(({ d, n }, i) => {
          const desc =
            format(d, lang, { dateStyle: "long" }) +
            " · " +
            n +
            (vi ? " hoạt động" : " scheduled");
          return (
            <button
              key={d}
              aria-pressed={selected === d}
              aria-label={desc}
              title={desc}
              onClick={() => select(d)}
              style={{
                gridColumnStart: i
                  ? undefined
                  : ((date(start).getDay() + 6) % 7) + 1,
                background: n
                  ? "rgba(56,116,237," + (0.09 + (0.26 * n) / peak) + ")"
                  : undefined,
              }}
            >
              {Number(d.slice(-2))}
              {n > 0 && <b>{n}</b>}
            </button>
          );
        })}
      </div>
      <p>
        {vi
          ? "Số nhỏ cho biết số hoạt động trong ngày."
          : "Small numbers show activities per day."}
      </p>
    </section>
  );
}
