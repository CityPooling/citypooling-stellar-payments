const EXPLORER = process.env.NEXT_PUBLIC_STELLAR_EXPLORER ?? "https://stellar.expert/explorer/testnet";

export function explorerUrl(txHash: string): string {
  return `${EXPLORER}/tx/${txHash}`;
}

export function explorerAccountUrl(address: string): string {
  return `${EXPLORER}/account/${address}`;
}
