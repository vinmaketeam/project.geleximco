import "@fontsource-variable/inter";
import "./globals.css";
export const metadata = {
  title: "Geleximco | Ban Truyền thông",
  description: "Quản lý sự kiện, công việc và quan hệ đối tác",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
