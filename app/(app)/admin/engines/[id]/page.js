import EngineEdit from "@/components/admin/EngineEdit";
export default async function Page({ params }) {
  const { id } = await params;
  return <EngineEdit id={decodeURIComponent(id)} />;
}
