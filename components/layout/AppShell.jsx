import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";
import CommandPalette from "@/components/library/CommandPalette";

export default function AppShell({ children }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main">{children}</main>
      <BottomNav />
      <CommandPalette />
    </div>
  );
}
