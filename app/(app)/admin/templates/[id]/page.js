import TemplateEditor from "@/components/admin/TemplateEditor";
export default async function Page({ params }) {
  const { id } = await params;
  return <TemplateEditor id={decodeURIComponent(id)} />;
}
