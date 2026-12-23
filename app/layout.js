import "./globals.css";
import "./theme.css";
import "./case-intel.css";
import "./drafting.css";
import "./title-search.css";
import "./shell.css";
import "./workspace.css";
import "./dashboard.css";
import "./research.css";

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
