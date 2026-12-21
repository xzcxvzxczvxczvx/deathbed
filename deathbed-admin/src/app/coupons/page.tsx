import AppShell from "../AppShell";
import CouponsAdmin from "./CouponsAdmin";

export const dynamic = "force-dynamic";

export default function CouponsHome() {
  return (
    <AppShell title="Coupons & Affiliates">
      <CouponsAdmin />
    </AppShell>
  );
}
