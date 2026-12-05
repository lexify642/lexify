import { notFound } from "next/navigation";
import FeatureList from "@/components/admin/FeatureList";
import { FEATURES } from "@/lib/adminFeatures";

export default async function AdminFeaturePage({ params }) {
  const { feature } = await params;
  if (!FEATURES[feature]) notFound();
  return <FeatureList featureKey={feature} />;
}
