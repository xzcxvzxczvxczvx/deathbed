import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { products } from "@/db/schema";
import { withRetry } from "@/db/retry";
import ValorantBoostCalculator from "./ValorantBoostCalculator";
import MarvelRivalsBoostCalculator from "./MarvelRivalsBoostCalculator";

export const dynamic = "force-dynamic";

// Pretty URL slugs → actual product IDs in the DB.
const SLUG_TO_PRODUCT: Record<string, string> = {
  valorant: "valorant-rank-boost",
  rivals: "marvel-rivals-rank-boost",
};

export default async function BoostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: slug } = await params;
  const id = SLUG_TO_PRODUCT[slug] ?? slug;
  const [product] = await withRetry(() =>
    db.select().from(products).where(eq(products.id, id)).limit(1),
  );
  if (!product || product.categoryId !== "game-boosting") notFound();

  return (
    <div className="max-w-[1100px] mx-auto px-4 md:px-6 lg:px-8 py-10">
      <a href="/#products" className="text-sm text-[var(--text-muted)] hover:text-[var(--primary)]">
        ← back to shop
      </a>
      <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mt-4 mb-2">
        {product.name}
      </h1>
      {product.description && (
        <p className="text-sm text-[var(--text-muted)] max-w-2xl mb-8">
          {product.description}
        </p>
      )}
      {id === "valorant-rank-boost" && <ValorantBoostCalculator productId={id} />}
      {id === "marvel-rivals-rank-boost" && (
        <MarvelRivalsBoostCalculator productId={id} />
      )}
    </div>
  );
}
