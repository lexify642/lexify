import "./globals.css";
import "./theme.css";

export const metadata = {
  title: "LEXIFYI",
  description: "Legal practice management workspace",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
