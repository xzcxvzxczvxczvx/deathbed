// EVM send path — covers Ethereum mainnet (USDT-ERC20, native ETH) and
// BNB Smart Chain (USDT-BEP20, native BNB).
//
// Uses Turnkey's official @turnkey/viem account adapter — same pattern as
// the with-viem example. createAccount returns a viem Account that signs
// every operation via Turnkey's API; we drop it into createWalletClient
// and call sendTransaction / writeContract normally.
import {
  createPublicClient, createWalletClient, http, encodeFunctionData,
  type Address, type Chain, parseUnits,
} from "viem";
import { mainnet, bsc } from "viem/chains";
import { createAccount } from "@turnkey/viem";
import { turnkey, orgId, HOT_WALLET_NAME } from "./turnkey";

type EvmChainConfig = {
  chain: Chain;
  rpcUrl: string;
  usdtContract: Address | null;
  usdtDecimals: number;
  nativeSymbol: string;
};

const ETH: EvmChainConfig = {
  chain: mainnet,
  rpcUrl: process.env.ETH_RPC_URL || "https://eth.llamarpc.com",
  usdtContract: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  usdtDecimals: 6,
  nativeSymbol: "ETH",
};
const BSC: EvmChainConfig = {
  chain: bsc,
  rpcUrl: process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org",
  usdtContract: "0x55d398326f99059fF775485246999027B3197955",
  usdtDecimals: 18,
  nativeSymbol: "BNB",
};

const ERC20_TRANSFER_ABI = [{
  type: "function",
  name: "transfer",
  stateMutability: "nonpayable",
  inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }],
  outputs: [{ name: "", type: "bool" }],
}] as const;

async function getHotEvmAddress(): Promise<Address> {
  const tk = turnkey().apiClient();
  const { wallets } = await tk.getWallets({ organizationId: orgId() });
  const w = wallets.find((x) => x.walletName === HOT_WALLET_NAME);
  if (!w) throw new Error(`Turnkey wallet "${HOT_WALLET_NAME}" not found — create it from /payouts first`);
  const { accounts } = await tk.getWalletAccounts({ organizationId: orgId(), walletId: w.walletId });
  const eth = accounts.find((a) => a.addressFormat === "ADDRESS_FORMAT_ETHEREUM");
  if (!eth) throw new Error("Ethereum account not found on hot wallet — sync wallets from /payouts");
  return eth.address as Address;
}

async function makeWalletClient(cfg: EvmChainConfig) {
  const signWith = await getHotEvmAddress();
  const account = await createAccount({
    client: turnkey().apiClient(),
    organizationId: orgId(),
    signWith,
  });
  return createWalletClient({
    account,
    chain: cfg.chain,
    transport: http(cfg.rpcUrl),
  });
}

async function sendErc20Stablecoin(cfg: EvmChainConfig, args: { destinationAddr: string; amountUsd: number }) {
  if (!cfg.usdtContract) throw new Error(`no USDT contract for ${cfg.chain.name}`);
  const to = args.destinationAddr as Address;
  const amount = parseUnits(args.amountUsd.toString(), cfg.usdtDecimals);
  const wallet = await makeWalletClient(cfg);
  // writeContract handles nonce + gas + signing + broadcast through the
  // viem account; the account delegates signing to Turnkey transparently.
  const txHash = await wallet.writeContract({
    address: cfg.usdtContract,
    abi: ERC20_TRANSFER_ABI,
    functionName: "transfer",
    args: [to, amount],
  });
  return {
    asset: "USDT",
    amountNative: (Number(amount) / 10 ** cfg.usdtDecimals).toFixed(cfg.usdtDecimals),
    txHash,
    turnkeyActivityId: null,
  };
  void createPublicClient; void encodeFunctionData;
}

export async function sendUsdtErc20(args: { destinationAddr: string; amountUsd: number }) {
  return sendErc20Stablecoin(ETH, args);
}
export async function sendUsdtBep20(args: { destinationAddr: string; amountUsd: number }) {
  return sendErc20Stablecoin(BSC, args);
}

async function sendNativeEvm(cfg: EvmChainConfig, chainKey: "eth" | "bnb-bsc", args: { destinationAddr: string; amountUsd: number }) {
  const { usdToNativeUnits } = await import("./price");
  const value = await usdToNativeUnits(chainKey, args.amountUsd, 18);
  if (value <= 0n) throw new Error("amount must be > 0");
  const wallet = await makeWalletClient(cfg);
  const txHash = await wallet.sendTransaction({
    to: args.destinationAddr as Address,
    value,
  });
  return {
    asset: cfg.nativeSymbol,
    amountNative: (Number(value) / 1e18).toString(),
    txHash,
    turnkeyActivityId: null,
  };
}

export async function sendEth(args: { destinationAddr: string; amountUsd: number }) {
  return sendNativeEvm(ETH, "eth", args);
}
export async function sendBnb(args: { destinationAddr: string; amountUsd: number }) {
  return sendNativeEvm(BSC, "bnb-bsc", args);
}
