// UTXO chain sender — BTC (P2WPKH segwit), LTC, DOGE.
//
// Build a transaction with bitcoinjs-lib's Psbt API, sign each input with
// Turnkey using a "custom signer" object whose .sign() calls Turnkey's
// signRawPayload, then broadcast via a chain-appropriate REST API.
//
// For LTC / DOGE we ask Turnkey for a compressed public key (no native
// address format on those chains) and derive the address ourselves using
// the chain's bech32 / base58 prefix params.
import * as bitcoin from "bitcoinjs-lib";
import { createHash } from "node:crypto";
import bs58 from "bs58";
import { turnkey, orgId, HOT_WALLET_NAME } from "./turnkey";
import { usdToNativeUnits } from "./price";

type ChainCfg = {
  network: bitcoin.networks.Network;
  addressFormat: "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH" | "ADDRESS_FORMAT_COMPRESSED";
  // For LTC/DOGE we derive the address from the compressed pubkey using this
  // function. For BTC, Turnkey gives us the address directly so this is null.
  deriveAddress: ((pubkey: Buffer) => string) | null;
  // UTXO + broadcast endpoints. Blockbook-style (api/v2) is consistent
  // across the three chains; we hit different hosts per chain.
  apiBase: string;
  symbol: "BTC" | "LTC" | "DOGE";
  chainKey: "btc" | "ltc" | "doge";
  decimals: 8;  // all three use 8-decimal satoshi units
};

const BTC: ChainCfg = {
  network: bitcoin.networks.bitcoin,
  addressFormat: "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH",
  deriveAddress: null,
  apiBase: process.env.BTC_API_BASE || "https://btc1.trezor.io/api/v2",
  symbol: "BTC",
  chainKey: "btc",
  decimals: 8,
};

// Litecoin mainnet params. Same secp256k1 key, different address prefixes.
const LTC_NETWORK: bitcoin.networks.Network = {
  messagePrefix: "\x19Litecoin Signed Message:\n",
  bech32: "ltc",
  bip32: { public: 0x019da462, private: 0x019d9cfe },
  pubKeyHash: 0x30,
  scriptHash: 0x32,
  wif: 0xb0,
};
const LTC: ChainCfg = {
  network: LTC_NETWORK,
  addressFormat: "ADDRESS_FORMAT_COMPRESSED",
  deriveAddress: (pub) => bitcoin.payments.p2wpkh({ pubkey: pub, network: LTC_NETWORK }).address!,
  apiBase: process.env.LTC_API_BASE || "https://ltc1.trezor.io/api/v2",
  symbol: "LTC",
  chainKey: "ltc",
  decimals: 8,
};

// Dogecoin mainnet params. P2PKH only (no native segwit).
const DOGE_NETWORK: bitcoin.networks.Network = {
  messagePrefix: "\x19Dogecoin Signed Message:\n",
  bech32: "",
  bip32: { public: 0x02facafd, private: 0x02fac398 },
  pubKeyHash: 0x1e,
  scriptHash: 0x16,
  wif: 0x9e,
};
const DOGE: ChainCfg = {
  network: DOGE_NETWORK,
  addressFormat: "ADDRESS_FORMAT_COMPRESSED",
  deriveAddress: (pub) => bitcoin.payments.p2pkh({ pubkey: pub, network: DOGE_NETWORK }).address!,
  apiBase: process.env.DOGE_API_BASE || "https://doge1.trezor.io/api/v2",
  symbol: "DOGE",
  chainKey: "doge",
  decimals: 8,
};

async function getHotAccount(cfg: ChainCfg): Promise<{ address: string; pubkeyHex: string }> {
  const tk = turnkey().apiClient();
  const { wallets } = await tk.getWallets({ organizationId: orgId() });
  const w = wallets.find((x) => x.walletName === HOT_WALLET_NAME);
  if (!w) throw new Error(`Turnkey wallet "${HOT_WALLET_NAME}" not found`);
  const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: w.walletId });
  const acc = accounts.find((a) => a.addressFormat === cfg.addressFormat);
  if (!acc) throw new Error(`${cfg.symbol} account not found on hot wallet — sync wallets`);
  // For BTC Turnkey gave us a full P2WPKH address. For LTC/DOGE it gave us
  // the compressed pubkey hex; we derive the address ourselves.
  if (cfg.deriveAddress) {
    const pubkey = Buffer.from(acc.address.replace(/^0x/, ""), "hex");
    const address = cfg.deriveAddress(pubkey);
    return { address, pubkeyHex: acc.address.replace(/^0x/, "") };
  }
  // BTC: address comes from the P2WPKH account, pubkey comes from the
  // companion COMPRESSED account at the same derivation path.
  const pubkeyAccount = accounts.find(
    (a) => a.addressFormat === "ADDRESS_FORMAT_COMPRESSED" && a.path === acc.path,
  );
  if (!pubkeyAccount) {
    throw new Error("BTC compressed pubkey companion account missing — re-sync the Turnkey wallet from /payouts");
  }
  return { address: acc.address, pubkeyHex: pubkeyAccount.address.replace(/^0x/, "") };
}

type UtxoApiUtxo = { txid: string; vout: number; value: string; confirmations: number };
async function fetchUtxos(cfg: ChainCfg, address: string): Promise<UtxoApiUtxo[]> {
  const r = await fetch(`${cfg.apiBase}/utxo/${address}`);
  if (!r.ok) throw new Error(`${cfg.symbol} utxo lookup HTTP ${r.status}`);
  const j = (await r.json()) as UtxoApiUtxo[];
  return j.filter((u) => u.confirmations >= 1);
}

async function fetchFeeRate(cfg: ChainCfg): Promise<number> {
  // Sats/vbyte. Blockbook exposes /estimatefee/N. Default to 10 if API fails.
  try {
    const r = await fetch(`${cfg.apiBase}/estimatefee/4`);
    if (!r.ok) throw new Error("");
    const j = (await r.json()) as { result?: string };
    const btcPerKb = Number(j.result ?? 0);
    if (!btcPerKb || btcPerKb <= 0) return 10;
    const satPerVbyte = Math.ceil((btcPerKb * 1e8) / 1000);
    return Math.max(1, satPerVbyte);
  } catch { return 10; }
}

async function broadcast(cfg: ChainCfg, rawHex: string): Promise<string> {
  const r = await fetch(`${cfg.apiBase}/sendtx/${rawHex}`);
  if (!r.ok) throw new Error(`${cfg.symbol} broadcast HTTP ${r.status}`);
  const j = (await r.json()) as { result?: string; error?: { message?: string } };
  if (j.error?.message) throw new Error(`${cfg.symbol} broadcast error: ${j.error.message}`);
  if (!j.result) throw new Error(`${cfg.symbol} broadcast returned no txid`);
  return j.result;
}

// A custom bitcoinjs Signer that delegates to Turnkey instead of holding
// a local key. bitcoinjs-lib calls .sign(hash) for every input; we pass
// the hash to Turnkey, get back r/s, return as a 64-byte buffer.
function makeTurnkeySigner(pubkey: Buffer, fromAddress: string) {
  return {
    publicKey: pubkey,
    network: undefined as unknown as bitcoin.networks.Network,
    sign: async (hash: Buffer): Promise<Buffer> => {
      const tk = turnkey().apiClient();
      const res = (await tk.signRawPayload({
        signWith: fromAddress,
        payload: hash.toString("hex"),
        encoding: "PAYLOAD_ENCODING_HEXADECIMAL" as never,
        hashFunction: "HASH_FUNCTION_NO_OP" as never,
      })) as unknown as { r: string; s: string };
      return Buffer.concat([
        Buffer.from(res.r.padStart(64, "0"), "hex"),
        Buffer.from(res.s.padStart(64, "0"), "hex"),
      ]);
    },
  };
}

async function sendUtxo(cfg: ChainCfg, args: { destinationAddr: string; amountUsd: number }) {
  const hot = await getHotAccount(cfg);
  const amountSat = await usdToNativeUnits(cfg.chainKey, args.amountUsd, cfg.decimals);
  if (amountSat <= 0n) throw new Error("amount must be > 0");

  const utxos = await fetchUtxos(cfg, hot.address);
  if (utxos.length === 0) throw new Error(`${cfg.symbol} hot wallet has no spendable UTXOs`);

  const feeRate = await fetchFeeRate(cfg);
  const psbt = new bitcoin.Psbt({ network: cfg.network });
  const pubkey = Buffer.from(hot.pubkeyHex, "hex");

  let inputSat = 0n;
  for (const u of utxos) {
    inputSat += BigInt(u.value);
    const input: Record<string, unknown> = { hash: u.txid, index: u.vout };
    if (cfg.symbol === "DOGE") {
      input.nonWitnessUtxo = Buffer.alloc(0); // placeholder; replaced below
    } else {
      const script = bitcoin.payments.p2wpkh({ pubkey, network: cfg.network }).output!;
      input.witnessUtxo = { script, value: BigInt(u.value) };
    }
    psbt.addInput(input as never);
    if (inputSat >= amountSat + BigInt(feeRate * 200)) break; // rough headroom
  }
  // DOGE prev-tx fill-in
  if (cfg.symbol === "DOGE") {
    for (let i = 0; i < psbt.txInputs.length; i++) {
      const u = utxos[i];
      const r = await fetch(`${cfg.apiBase}/tx-specific/${u.txid}`);
      if (!r.ok) throw new Error(`DOGE prev-tx HTTP ${r.status}`);
      const j = (await r.json()) as { hex: string };
      psbt.updateInput(i, { nonWitnessUtxo: Buffer.from(j.hex, "hex") });
    }
  }

  // Add recipient output, then estimate fee from vbytes, then add change.
  psbt.addOutput({ address: args.destinationAddr, value: amountSat } as never);
  // Rough vbyte estimate: ~110 per segwit input, ~150 per p2pkh input, + 31 output
  const vbytes = (cfg.symbol === "DOGE" ? 150 : 110) * psbt.txInputs.length + 31 * 2;
  const fee = BigInt(feeRate * vbytes);
  const change = inputSat - amountSat - fee;
  if (change < 0n) throw new Error(`insufficient ${cfg.symbol}: need ${amountSat + fee}, have ${inputSat}`);
  if (change > 546n) {
    psbt.addOutput({ address: hot.address, value: change } as never);
  }

  const signer = makeTurnkeySigner(pubkey, hot.address);
  // bitcoinjs-lib's signInputAsync supports async signers.
  for (let i = 0; i < psbt.txInputs.length; i++) {
    await psbt.signInputAsync(i, signer as unknown as Parameters<typeof psbt.signInputAsync>[1]);
  }
  psbt.finalizeAllInputs();
  const rawHex = psbt.extractTransaction().toHex();
  const txid = await broadcast(cfg, rawHex);
  return {
    asset: cfg.symbol,
    amountNative: (Number(amountSat) / 10 ** cfg.decimals).toFixed(cfg.decimals),
    txHash: txid,
    turnkeyActivityId: null,
  };
  void createHash; void bs58;
}

export const sendBtc = (a: { destinationAddr: string; amountUsd: number }) => sendUtxo(BTC, a);
export const sendLtc = (a: { destinationAddr: string; amountUsd: number }) => sendUtxo(LTC, a);
export const sendDoge = (a: { destinationAddr: string; amountUsd: number }) => sendUtxo(DOGE, a);
