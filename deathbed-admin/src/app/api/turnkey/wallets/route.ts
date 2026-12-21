import { NextResponse } from "next/server";
import { turnkey, orgId, HOT_WALLET_NAME, CHAIN_ACCOUNT } from "@/lib/turnkey";
import { logAdminEvent } from "@/db/admin-events";

export const runtime = "nodejs";

// GET /api/turnkey/wallets — lists all wallets in our Turnkey sub-org and
// the accounts (chain addresses) within them. The admin pastes these
// addresses into NowPayments' payout configuration.
export async function GET() {
  try {
    const tk = turnkey().apiClient();
    const { wallets } = await tk.getWallets({ organizationId: orgId() });
    const detailed = [] as Array<{
      walletId: string;
      walletName: string;
      createdAt: string;
      accounts: Array<{ address: string; addressFormat: string; path: string }>;
    }>;
    for (const w of wallets) {
      const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: w.walletId });
      detailed.push({
        walletId: w.walletId,
        walletName: w.walletName,
        createdAt: w.createdAt?.seconds ?? "",
        accounts: accounts.map((a) => ({ address: a.address, addressFormat: a.addressFormat, path: a.path })),
      });
    }
    return NextResponse.json({ wallets: detailed });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Turnkey error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// POST /api/turnkey/wallets — creates the hot wallet if missing, plus
// one account per chain we support so NowPayments has a destination for
// each currency the customer might pay in.
export async function POST() {
  try {
    const tk = turnkey().apiClient();
    const { wallets } = await tk.getWallets({ organizationId: orgId() });
    const existing = wallets.find((w) => w.walletName === HOT_WALLET_NAME);

    const accountsSpec = Object.entries(CHAIN_ACCOUNT)
      // Dedupe by path — Tron + USDT-TRC20 share the same path; only ask
      // Turnkey to create each unique (path, addressFormat) once.
      .reduce<Array<{ path: string; addressFormat: string; curve: "CURVE_SECP256K1" | "CURVE_ED25519" }>>((acc, [, spec]) => {
        if (!acc.find((a) => a.path === spec.path && a.addressFormat === spec.addressFormat)) {
          acc.push({ path: spec.path, addressFormat: spec.addressFormat, curve: spec.curve });
        }
        return acc;
      }, [])
      .map((spec) => ({
        curve: spec.curve as never,
        pathFormat: "PATH_FORMAT_BIP32" as never,
        path: spec.path,
        addressFormat: spec.addressFormat as never,
      }));

    if (existing) {
      // Wallet already exists. Make sure every requested account exists.
      const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: existing.walletId });
      const missing = accountsSpec.filter(
        (spec) => !accounts.some((a) => a.path === spec.path && a.addressFormat === spec.addressFormat),
      );
      if (missing.length > 0) {
        await tk.createWalletAccounts({ organizationId: orgId(), walletId: existing.walletId, accounts: missing });
      }
      await logAdminEvent({
        eventType: "turnkey_wallet_sync",
        entityType: "wallet",
        entityId: existing.walletId,
        summary: missing.length
          ? `Synced Turnkey wallet — added ${missing.length} missing account${missing.length === 1 ? "" : "s"}`
          : "Synced Turnkey wallet — already up to date",
        meta: { walletId: existing.walletId, added: missing.map((m) => m.addressFormat) },
      });
      return NextResponse.json({ ok: true, walletId: existing.walletId, created: false, addedAccounts: missing.length });
    }

    const res = await tk.createWallet({
      organizationId: orgId(),
      walletName: HOT_WALLET_NAME,
      accounts: accountsSpec,
    });
    await logAdminEvent({
      eventType: "turnkey_wallet_create",
      entityType: "wallet",
      entityId: res.walletId,
      summary: `Created Turnkey hot wallet (${accountsSpec.length} accounts)`,
      meta: { walletId: res.walletId, accounts: accountsSpec.map((a) => a.addressFormat) },
    });
    return NextResponse.json({ ok: true, walletId: res.walletId, created: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Turnkey error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
