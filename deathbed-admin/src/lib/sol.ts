// Solana native SOL transfer. Uses Turnkey's official @turnkey/solana
// wrapper (signTransaction) instead of raw signRawPayload — matches the
// pattern in the Turnkey SDK examples, and shields us from any internal
// changes to how ed25519 signatures are returned.
import { Connection, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TurnkeySigner } from "@turnkey/solana";
import { turnkey, orgId, HOT_WALLET_NAME } from "./turnkey";
import { usdToNativeUnits } from "./price";

const SOL_RPC = process.env.SOL_RPC_URL || "https://api.mainnet-beta.solana.com";

async function getHotSolAccount(): Promise<{ address: string }> {
  const tk = turnkey().apiClient();
  const { wallets } = await tk.getWallets({ organizationId: orgId() });
  const w = wallets.find((x) => x.walletName === HOT_WALLET_NAME);
  if (!w) throw new Error(`Turnkey wallet "${HOT_WALLET_NAME}" not found`);
  const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: w.walletId });
  const sol = accounts.find((a) => a.addressFormat === "ADDRESS_FORMAT_SOLANA");
  if (!sol) throw new Error("Solana account not found on hot wallet — sync wallets");
  return { address: sol.address };
}

export async function sendSol(args: { destinationAddr: string; amountUsd: number }) {
  const hot = await getHotSolAccount();
  const lamports = await usdToNativeUnits("sol", args.amountUsd, 9);
  if (lamports <= 0n) throw new Error("amount must be > 0");

  const conn = new Connection(SOL_RPC, "confirmed");
  const fromPk = new PublicKey(hot.address);
  const toPk = new PublicKey(args.destinationAddr);

  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: fromPk, toPubkey: toPk, lamports: Number(lamports) }),
  );
  const { blockhash } = await conn.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = fromPk;

  const signer = new TurnkeySigner({
    organizationId: orgId(),
    client: turnkey().apiClient(),
  });
  const signed = (await signer.signTransaction(tx, hot.address)) as Transaction;
  const raw = signed.serialize();
  const txHash = await conn.sendRawTransaction(raw, { skipPreflight: false });

  return {
    asset: "SOL",
    amountNative: (Number(lamports) / 1e9).toFixed(9),
    txHash,
    turnkeyActivityId: null,
  };
}
