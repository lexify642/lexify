import CommandPalette from "@/components/library/CommandPalette";

// No sidebar: the full width goes to the work. Navigation is the Dashboard (feature cards),
// the Dashboard button and the All-features menu in the top bar.
export default function AppShell({ children }) {
  return (
    <div className="app-shell lx-shell">
      <main className="main">{children}</main>
      <CommandPalette />
    </div>
  );
}
