import AppShell from "../AppShell";
import WorkAdmin from "./WorkAdmin";

export const dynamic = "force-dynamic";

export default function WorkHome() {
  return (
    <AppShell title="Work — Staff accounts">
      <WorkAdmin />
    </AppShell>
  );
}
