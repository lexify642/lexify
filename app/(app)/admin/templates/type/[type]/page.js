import TemplateFiles from "@/components/admin/TemplateFiles";
export default async function Page({ params, searchParams }) {
  const { type } = await params;
  const sp = await searchParams;
  return <TemplateFiles type={decodeURIComponent(type)} lang={sp?.lang || "English"} />;
}
