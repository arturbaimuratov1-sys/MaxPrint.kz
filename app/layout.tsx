import "@fontsource-variable/onest";
import "lenis/dist/lenis.css";
import "./globals.css";
export const metadata = {
  title: "MaxPrint.kz — Печать наклеек на заказ",
  description:
    "Виниловые наклейки и UV DTF. Рассчитайте стоимость и отправьте заявку в MaxPrint.kz.",
  icons: { icon: "/mark.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
