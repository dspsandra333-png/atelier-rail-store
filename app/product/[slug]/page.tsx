import { ProductDetailView } from "@/components/product-detail-view";
import { INITIAL_PRODUCTS } from "@/lib/data/mock-store";

export function generateStaticParams() {
  return INITIAL_PRODUCTS.map((item) => ({
    slug: item.slug,
  }));
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}
