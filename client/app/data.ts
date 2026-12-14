import type { Source } from "./workbook";
export const types = ["Sự kiện", "Hoạt động", "Công việc", "Đối tác"];
export type Item = {
  id: string;
  k: number;
  name: string;
  date: string;
  owner: string;
  status: string;
  event?: string;
  activity?: string;
  time?: string;
  end?: string;
  place?: string;
  notes?: string;
  link?: string;
  category?: string;
  next?: string;
  approver?: string;
  decision?: string;
  scope?: string;
  photo?: string;
  source?: Source;
};
export const states = [
  [
    "Mới ghi nhận",
    "Chờ duyệt",
    "Đã duyệt",
    "Đang triển khai",
    "Hoàn tất",
    "Cần bổ sung",
  ],
  ["Dự kiến", "Đã chốt", "Hoàn tất"],
  ["Chưa bắt đầu", "Đang làm", "Hoàn tất"],
  ["Chưa gặp", "Đã gặp", "Đã follow-up"],
];
export const day = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
export const shift = (s: string, n: number) => {
  const d = new Date(s + "T12:00");
  d.setDate(d.getDate() + n);
  return day(d);
};
export const fmt = (s: string) =>
  s ? s.split("-").reverse().join("/") : "Chưa xếp lịch";
export const people = [
  "Minh Anh",
  "Thu Hà",
  "Đức Huy",
  "Ngọc Linh",
  "Quang Minh",
];
export function sample(today: string) {
  const d = (n: number) => shift(today, n);
  const data: Item[] = [
    "Hoa hậu Việt Nam 2026",
    "Hội nghị đối tác chiến lược",
    "Gala Dinner cuối năm",
    "Diễn đàn Kinh tế Việt Nam",
    "Lễ ký kết hợp tác đầu tư",
    "Ngày hội gia đình Geleximco",
    "Giải Golf Geleximco",
    "Hội thảo phát triển bền vững",
  ].map((name, i) => ({
    k: 0,
    id: String(i),
    name,
    date: d([5, 7, 14, 12, 18, 26, 28, 30][i]),
    owner: people[i % 5],
    status: states[0][[3, 1, 2, 3, 1, 0, 1, 2][i]],
    ...(i === 2 || i === 7
      ? {
          approver: "Quang Minh",
          decision: d(-2),
          scope: "Đồng ý kế hoạch tổ chức theo đề xuất.",
        }
      : {}),
    category: ["Tài trợ", "Đối ngoại", "Nội bộ"][i % 3],
    notes:
      i === 0
        ? "Geleximco là nhà tài trợ chính. Điều phối lịch lãnh đạo, tiếp đón đối tác và chuẩn bị đêm chung kết."
        : "",
    photo: [
      "1505373877841-8d25f7d46678",
      "1511578314322-379afb476865",
      "1519167758481-83f550bb49b3",
      "1511795409834-ef04bbd61622",
    ][i % 4],
  }));
  const agenda: [string, number, number, string, string, string][] = [
    [
      "Họp Ban tổ chức Hoa hậu Việt Nam",
      0,
      0,
      "08:30",
      "09:30",
      "Phòng họp A, Tòa nhà Geleximco",
    ],
    [
      "Khảo sát địa điểm Gala Dinner",
      2,
      0,
      "14:00",
      "15:30",
      "Trung tâm Hội nghị Quốc gia",
    ],
    [
      "Tiệc tối cùng đối tác Trung Quốc",
      0,
      0,
      "18:30",
      "20:30",
      "Khách sạn JW Marriott Hà Nội",
    ],
    ["Duyệt kịch bản chương trình", 0, 1, "09:00", "10:00", "Phòng họp B"],
    ["Gặp gỡ đối tác chiến lược", 1, 2, "10:00", "11:30", "Geleximco Tower"],
    ["Golf lãnh đạo và đối tác", 0, 5, "07:00", "10:00", "Sân golf Long Biên"],
    ["Đêm chung kết Hoa hậu Việt Nam", 0, 5, "20:00", "22:00", "Cung Thể thao"],
    ["Tổng kết sau sự kiện", 0, 7, "10:00", "11:00", "Phòng họp A"],
  ];
  agenda.forEach(([name, e, n, time, end, place], i) =>
    data.push({
      id: "a" + i,
      k: 1,
      name,
      event: String(e),
      date: d(n),
      time,
      end,
      place,
      owner: people[i % 5],
      status: i > 3 ? "Dự kiến" : "Đã chốt",
    }),
  );
  const tasks = [
    "Xác nhận danh sách khách",
    "Chuẩn bị bài phát biểu",
    "Gửi thư mời",
    "Kiểm tra âm thanh",
    "Đặt xe đưa đón",
    "Tổng hợp hồ sơ",
    "Chốt ngân sách",
    "In tài liệu",
    "Duyệt thiết kế",
    "Lập sơ đồ chỗ ngồi",
    "Gửi lịch lãnh đạo",
    "Liên hệ báo chí",
  ];
  for (let i = 0; i < 36; i++)
    data.push({
      id: "t" + i,
      k: 2,
      name: tasks[i % 12],
      owner: people[i % 5],
      event: String(Math.floor(i / 12)),
      date: d(i < 3 ? -1 : i % 10),
      status: i < 3 ? "Đang làm" : states[2][i % 6 < 3 ? 2 : i % 6 < 5 ? 1 : 0],
    });
  [
    "Nguyễn Văn Nam",
    "Trần Hải Yến",
    "Lý Minh",
    "Lê Anh Tuấn",
    "Vũ Thanh Nga",
    "Phạm Quang Hải",
  ].forEach((name, i) =>
    data.push({
      id: "p" + i,
      name,
      k: 3,
      owner: people[i % 5],
      event: String(i % 3),
      place: [
        "Ban tổ chức",
        "VTV",
        "Đoàn đối tác Trung Quốc",
        "VCCI",
        "JW Marriott",
        "Vietravel",
      ][i],
      date: d(i * 2),
      status: i < 4 ? "Đã gặp" : "Chưa gặp",
      next: i < 4 ? "Gửi hồ sơ năng lực" : "Xác nhận lịch gặp",
    }),
  );
  return data;
}
