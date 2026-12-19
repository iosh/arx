export const addHexPrefix = (value: string): string =>
  value.startsWith("0x") || value.startsWith("0X") ? `0x${value.slice(2)}` : `0x${value}`;
