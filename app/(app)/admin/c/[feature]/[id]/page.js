import { notFound } from "next/navigation";
import FeatureEdit from "@/components/admin/FeatureEdit";
import { FEATURES } from "@/lib/adminFeatures";

export default async function AdminFeatureEditPage({ params }) {
  const { feature, id } = await params;
  if (!FEATURES[feature]) notFound();
  return <FeatureEdit featureKey={feature} id={decodeURIComponent(id)} />;
}
