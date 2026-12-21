// Tron USDT-TRC20 send path. Builds the unsigned tx via TronGrid's
// triggersmartcontract endpoint, has Turnkey sign the txID hash, then
// broadcasts the signed tx. No TronWeb dependency — we talk to the
// HTTP API directly. Reference: https://developers.tron.network/.
//
// All amounts are integer "sun"-style units. USDT-TRC20 has 6 decimals,
// so $1 USDT = 1_000_000 units.
import { turnkey, orgId, HOT_WALLET_NAME } from "./turnkey";

const TRONGRID_BASE = process.env.TRONGRID_BASE_URL || "https://api.trongrid.io";
const TRONGRID_API_KEY = process.env.TRONGRID_API_KEY || ""; // optional but recommended for rate limits

// USDT-TRC20 contract address. Same on all Tron networks (mainnet).
const USDT_TRC20_CONTRACT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";

const USDT_DECIMALS = 6;

function tronHeaders(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (TRONGRID_API_KEY) h["TRON-PRO-API-KEY"] = TRONGRID_API_KEY;
  return h;
}

// Resolves "Deathbed Hot Wallet" → the Tron account address Turnkey
// generated for us. We need both the address (to use as the tx sender)
// and the wallet account id (to tell Turnkey which key to sign with).
async function getHotTronAccount(): Promise<{ address: string; walletId: string }> {
  const tk = turnkey().apiClient();
  const { wallets } = await tk.getWallets({ organizationId: orgId() });
  const w = wallets.find((x) => x.walletName === HOT_WALLET_NAME);
  if (!w) throw new Error(`Turnkey wallet "${HOT_WALLET_NAME}" not found — create it from /payouts first`);
  const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: w.walletId });
  const tron = accounts.find((a) => a.addressFormat === "ADDRESS_FORMAT_TRON");
  if (!tron) throw new Error("Tron account not found on hot wallet — sync wallets from /payouts");
  return { address: tron.address, walletId: w.walletId };
}

type TriggerResponse = {
  result: { result?: boolean; code?: string; message?: string };
  transaction: {
    txID: string;
    raw_data: object;
    raw_data_hex: string;
    visible?: boolean;
  };
};

async function buildUsdtTransfer(args: { from: string; to: string; amountSun: bigint }): Promise<TriggerResponse> {
  const body = {
    owner_address: args.from,
    contract_address: USDT_TRC20_CONTRACT,
    function_selector: "transfer(address,uint256)",
    parameter: encodeTransferParam(args.to, args.amountSun),
    fee_limit: 100_000_000,            // 100 TRX cap, plenty for a transfer
    call_value: 0,
    visible: true,                      // accept base58 addresses
  };
  const r = await fetch(`${TRONGRID_BASE}/wallet/triggersmartcontract`, {
    method: "POST", headers: tronHeaders(), body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`TronGrid triggersmartcontract HTTP ${r.status}`);
  const j = (await r.json()) as TriggerResponse;
  if (!j.transaction) throw new Error(`TronGrid did not return a transaction: ${JSON.stringify(j.result)}`);
  return j;
}

// ABI-encode the (address, uint256) parameter pair for transfer().
// The address is 20 bytes of the hex form (we strip Tron's leading 0x41
// version byte and left-pad to 32 bytes). The amount is left-padded to 32 bytes.
function encodeTransferParam(toBase58: string, amount: bigint): string {
  const toHex = tronAddressToEvmHex(toBase58);
  const addrPart = toHex.padStart(64, "0");
  const amountPart = amount.toString(16).padStart(64, "0");
  return addrPart + amountPart;
}

// Tron base58 address → 20-byte hex (no 0x41 prefix, no checksum).
// Implementation lifted from the Tron docs' reference — base58check decode
// strips the 4-byte checksum tail, then we strip the 1-byte 0x41 prefix.
function tronAddressToEvmHex(addr: string): string {
  const decoded = base58Decode(addr);
  if (decoded.length !== 25) throw new Error(`bad tron address length ${decoded.length}`);
  // decoded = [0x41][20 bytes addr][4 bytes checksum]
  const body = decoded.slice(1, 21);
  return Buffer.from(body).toString("hex");
}

const B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58Decode(s: string): Uint8Array {
  const map = new Map<string, number>();
  for (let i = 0; i < B58_ALPHABET.length; i++) map.set(B58_ALPHABET[i], i);
  let num = 0n;
  for (const ch of s) {
    const v = map.get(ch);
    if (v === undefined) throw new Error(`invalid base58 char ${ch}`);
    num = num * 58n + BigInt(v);
  }
  // Convert big-endian. Preserve leading zeros (each leading '1' = 0x00 byte).
  let leading = 0;
  for (const ch of s) { if (ch === "1") leading++; else break; }
  const hex = num.toString(16);
  const bytes = Buffer.from(hex.length % 2 ? "0" + hex : hex, "hex");
  const out = new Uint8Array(leading + bytes.length);
  out.set(bytes, leading);
  return out;
}

type SignRawPayloadResponse = { r: string; s: string; v: string };

async function signTronTxWithTurnkey(walletAccountAddress: string, rawDataHex: string): Promise<string> {
  const tk = turnkey().apiClient();
  // Matches Turnkey's official Tron example: hand over the raw_data_hex
  // and let Turnkey SHA256 it. Their server returns r/s/v already in the
  // format Tron expects (r||s||v as hex strings), so we just concatenate.
  const res = await tk.signRawPayload({
    signWith: walletAccountAddress,
    payload: rawDataHex,
    encoding: "PAYLOAD_ENCODING_HEXADECIMAL" as never,
    hashFunction: "HASH_FUNCTION_SHA256" as never,
  });
  const { r, s, v } = res as unknown as SignRawPayloadResponse;
  return r + s + v;
}

async function broadcastSignedTx(
  unsigned: TriggerResponse["transaction"],
  signatureHex: string,
): Promise<{ txid: string; broadcasted: boolean; message?: string }> {
  const body = {
    ...unsigned,
    signature: [signatureHex],
  };
  const r = await fetch(`${TRONGRID_BASE}/wallet/broadcasttransaction`, {
    method: "POST", headers: tronHeaders(), body: JSON.stringify(body),
  });
  const j = await r.json() as { result?: boolean; txid?: string; code?: string; message?: string };
  return {
    txid: j.txid ?? unsigned.txID,
    broadcasted: j.result === true,
    message: j.message,
  };
}

// Native TRX send. Tron's TransferContract op moves TRX directly between
// addresses (no contract call). Same signing path as TRC20.
export async function sendTrx(args: { destinationAddr: string; amountUsd: number }) {
  const { usdToNativeUnits } = await import("./price");
  const hot = await getHotTronAccount();
  const amountSun = await usdToNativeUnits("tron", args.amountUsd, 6); // TRX has 6 decimals (1 TRX = 1_000_000 sun)
  if (amountSun <= 0n) throw new Error("amount must be > 0");
  const body = {
    owner_address: hot.address,
    to_address: args.destinationAddr,
    amount: Number(amountSun),
    visible: true,
  };
  const r = await fetch(`${TRONGRID_BASE}/wallet/createtransaction`, {
    method: "POST", headers: tronHeaders(), body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`TronGrid createtransaction HTTP ${r.status}`);
  const j = (await r.json()) as TriggerResponse["transaction"] & { result?: { message?: string } };
  if (!j.txID) throw new Error(`Tron createtransaction failed: ${JSON.stringify(j.result)}`);
  const tx = j as TriggerResponse["transaction"];
  const signatureHex = await signTronTxWithTurnkey(hot.address, tx.raw_data_hex);
  const result = await broadcastSignedTx(tx, signatureHex);
  if (!result.broadcasted) throw new Error(`Tron broadcast rejected: ${result.message ?? "unknown"}`);
  return {
    asset: "TRX",
    amountNative: (Number(amountSun) / 1e6).toFixed(6),
    txHash: result.txid,
    turnkeyActivityId: null,
  };
}

export async function sendUsdtTrc20(args: { destinationAddr: string; amountUsd: number }): Promise<{
  asset: string;
  amountNative: string;
  txHash: string;
  turnkeyActivityId: string | null;
}> {
  const hot = await getHotTronAccount();
  // USDT 1:1 with USD (close enough for affiliate payouts; if you want
  // strict conversion, plug a price oracle here).
  const amountSun = BigInt(Math.round(args.amountUsd * 10 ** USDT_DECIMALS));
  if (amountSun <= 0n) throw new Error("amount must be > 0");

  const built = await buildUsdtTransfer({
    from: hot.address,
    to: args.destinationAddr,
    amountSun,
  });

  const signatureHex = await signTronTxWithTurnkey(hot.address, built.transaction.raw_data_hex);
  const result = await broadcastSignedTx(built.transaction, signatureHex);
  if (!result.broadcasted) {
    throw new Error(`Tron broadcast rejected: ${result.message ?? "unknown error"}`);
  }
  return {
    asset: "USDT",
    amountNative: (Number(amountSun) / 10 ** USDT_DECIMALS).toFixed(USDT_DECIMALS),
    txHash: result.txid,
    turnkeyActivityId: null,
  };
}
