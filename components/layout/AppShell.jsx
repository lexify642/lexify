import CommandPalette from "@/components/library/CommandPalette";
import Sidebar from "./Sidebar";

// A dark sidebar on the left lists every feature; the page fills the rest.
export default function AppShell({ children }) {
  return (
    <div className="app-shell lx-shell">
      <Sidebar />
      <main className="main">{children}</main>
      <CommandPalette />
    </div>
  );
}
