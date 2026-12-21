// Server-side Turnkey client. Wraps the SDK with our env vars + a thin
// API surface we actually use (create wallet, list wallets, sign raw
// transaction). All Turnkey calls go through this module so we can swap
// auth/transport later without touching API routes.
import { Turnkey } from "@turnkey/sdk-server";

let _client: Turnkey | null = null;

export function turnkey(): Turnkey {
  if (_client) return _client;
  const apiBaseUrl = process.env.TURNKEY_API_BASE_URL || "https://api.turnkey.com";
  const apiPublicKey = process.env.TURNKEY_API_PUBLIC_KEY;
  const apiPrivateKey = process.env.TURNKEY_API_PRIVATE_KEY;
  const defaultOrganizationId = process.env.TURNKEY_ORG_ID;
  if (!apiPublicKey || !apiPrivateKey || !defaultOrganizationId) {
    throw new Error("TURNKEY_API_PUBLIC_KEY / TURNKEY_API_PRIVATE_KEY / TURNKEY_ORG_ID must be set");
  }
  _client = new Turnkey({ apiBaseUrl, apiPublicKey, apiPrivateKey, defaultOrganizationId });
  return _client;
}

export function orgId(): string {
  const id = process.env.TURNKEY_ORG_ID;
  if (!id) throw new Error("TURNKEY_ORG_ID not set");
  return id;
}

// Address-format identifier per Turnkey docs. Tron addresses are derived
// from the same secp256k1 key as Ethereum but with a different hashing +
// base58check encoding, so we ask Turnkey for both formats on a single
// wallet account.
export const ADDRESS_FORMATS = {
  ETHEREUM: "ADDRESS_FORMAT_ETHEREUM",
  TRON: "ADDRESS_FORMAT_TRON",
} as const;

export const PATH_FORMAT = "PATH_FORMAT_BIP32";

// Each chain we support maps to a wallet-account path + address format.
// One Turnkey wallet can hold many accounts; we use a single wallet
// ("Deathbed Hot Wallet") with one account per chain.
export type TurnkeyCurve = "CURVE_SECP256K1" | "CURVE_ED25519";

export const CHAIN_ACCOUNT: Record<string, { addressFormat: string; path: string; curve: TurnkeyCurve }> = {
  "usdt-trc20": { addressFormat: "ADDRESS_FORMAT_TRON",                   path: "m/44'/195'/0'/0/0", curve: "CURVE_SECP256K1" },
  tron:         { addressFormat: "ADDRESS_FORMAT_TRON",                   path: "m/44'/195'/0'/0/0", curve: "CURVE_SECP256K1" },
  "usdt-erc20": { addressFormat: "ADDRESS_FORMAT_ETHEREUM",               path: "m/44'/60'/0'/0/0",  curve: "CURVE_SECP256K1" },
  eth:          { addressFormat: "ADDRESS_FORMAT_ETHEREUM",               path: "m/44'/60'/0'/0/0",  curve: "CURVE_SECP256K1" },
  "bnb-bsc":    { addressFormat: "ADDRESS_FORMAT_ETHEREUM",               path: "m/44'/60'/0'/0/0",  curve: "CURVE_SECP256K1" },
  sol:          { addressFormat: "ADDRESS_FORMAT_SOLANA",                 path: "m/44'/501'/0'/0'",  curve: "CURVE_ED25519" },
  btc:          { addressFormat: "ADDRESS_FORMAT_BITCOIN_MAINNET_P2WPKH", path: "m/84'/0'/0'/0/0",   curve: "CURVE_SECP256K1" },
  // Same derivation path as `btc` above, but ask Turnkey for the
  // compressed pubkey as well so the BTC sender can construct PSBT
  // inputs (bitcoinjs-lib needs the raw pubkey, not just the address).
  "btc-pubkey": { addressFormat: "ADDRESS_FORMAT_COMPRESSED",             path: "m/84'/0'/0'/0/0",   curve: "CURVE_SECP256K1" },
  // LTC + DOGE don't have a Turnkey-native address format, so we ask for
  // a compressed public key and derive the address ourselves at send time.
  // We use the SAME secp256k1 key (different derivation paths to keep
  // chain hygiene) and derive P2WPKH-equivalent / P2PKH addresses.
  ltc:          { addressFormat: "ADDRESS_FORMAT_COMPRESSED",             path: "m/84'/2'/0'/0/0",   curve: "CURVE_SECP256K1" },
  doge:         { addressFormat: "ADDRESS_FORMAT_COMPRESSED",             path: "m/44'/3'/0'/0/0",   curve: "CURVE_SECP256K1" },
};

export const HOT_WALLET_NAME = "Deathbed Hot Wallet";
