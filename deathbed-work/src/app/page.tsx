import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Root lands employees straight in the inbox — fulfillment queue is the
// default workspace.
export default function Root() {
  redirect("/inbox");
}
