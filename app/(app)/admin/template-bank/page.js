import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import TemplateWordUpload from "@/components/admin/TemplateWordUpload";

export const metadata = { title: "Admin · Upload Word templates · LEXIFYI" };

export default function AdminTemplateUploadPage() {
  return (
    <AppShell>
      <Topbar />
      <TemplateWordUpload />
    </AppShell>
  );
}
