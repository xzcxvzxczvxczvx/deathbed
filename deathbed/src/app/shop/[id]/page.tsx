import OrderStatusClient from "./OrderStatusClient";

export const dynamic = "force-dynamic";

export default async function ShopStatusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrderStatusClient orderId={id} />;
}
