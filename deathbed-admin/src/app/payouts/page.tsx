import AppShell from "../AppShell";
import PayoutsAdmin from "./PayoutsAdmin";

export const dynamic = "force-dynamic";

export default function PayoutsHome() {
  return (
    <AppShell title="Affiliate Payouts">
      <PayoutsAdmin />
    </AppShell>
  );
}
