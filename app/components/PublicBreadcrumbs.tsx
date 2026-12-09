import { buildBreadcrumbStructuredData, type PublicBreadcrumbItem } from "@/app/lib/structuredData";
import StructuredData from "./StructuredData";

/** Keep the product breadcrumb JSON-LD without a redundant visible navigation row. */
export default function PublicBreadcrumbs({ items }: { items: readonly PublicBreadcrumbItem[] }) {
  return <StructuredData data={buildBreadcrumbStructuredData(items)} />;
}
