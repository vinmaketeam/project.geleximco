export const tabs = [
  {
    slug: 'event-database',
    sheetId: 0,
    title: '1. Event Database',
    hasHeader: true,
    end: 'AA1024',
  },
  {
    slug: 'social-post',
    sheetId: 199144862,
    title: '4. Social Post',
    hasHeader: true,
    end: 'AC1000',
  },
  {
    slug: 'calendar-view',
    sheetId: 1388105812,
    title: '2. Calendar View',
    hasHeader: false,
    end: 'Z1000',
  },
  {
    slug: 'links',
    sheetId: 1152985856,
    title: '3. Tổng hợp các link',
    hasHeader: true,
    end: 'Z1000',
  },
  {
    slug: 'list',
    sheetId: 359878165,
    title: 'list',
    hasHeader: false,
    end: 'Z1001',
  },
  {
    slug: 'internal-communications',
    sheetId: 1829331003,
    title: 'Truyền thông nội bộ',
    hasHeader: true,
    end: 'Z999',
  },
] as const;
export type Tab = (typeof tabs)[number];

function letter(index: number) {
  return (index >= 26 ? 'A' : '') + String.fromCharCode(65 + (index % 26));
}

// A grid has no header row. Preserve its first row and original column positions.
export function tabData(tab: Tab, values: unknown) {
  if (!Array.isArray(values) || !values.every((row) => Array.isArray(row)))
    throw new Error('Invalid sheet response');
  const rows: unknown[][] = values;
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const headers = tab.hasHeader ? (rows[0] ?? []) : null;
  const columns = Array.from({ length: width }, (_, i) => {
    const value = headers?.[i];
    const label = (typeof value === 'string' ? value : '')
      .trim()
      .replace(/\s+/g, ' ');
    return label || letter(i);
  });
  const fields = columns.map((name, i) =>
    columns.indexOf(name) === columns.lastIndexOf(name)
      ? name
      : letter(i) + ' · ' + name,
  );
  const items = rows.flatMap((cells, i) => {
    if ((tab.hasHeader && i === 0) || cells.every((v) => v == null || v === ''))
      return [];
    return [
      {
        row: i + 1,
        values: Object.fromEntries(
          fields.map((name, j) => [name, cells[j] ?? null]),
        ),
      },
    ];
  });
  return {
    slug: tab.slug,
    title: tab.title,
    sheetId: tab.sheetId,
    headers,
    fields,
    total: items.length,
    items,
  };
}
