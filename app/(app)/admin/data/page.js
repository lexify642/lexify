import DatabaseCards from "@/components/admin/DatabaseCards";

export const metadata = { title: "Admin · All tables · LEXIFYI" };

export default function AdminDataPage() {
  return <div className="ad-page"><DatabaseCards /></div>;
}
