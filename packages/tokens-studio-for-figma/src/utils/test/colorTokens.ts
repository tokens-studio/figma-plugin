// Multiplying by an odd number visits distinct RGB values without using randomness.
export function colorTokens(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    name: `token.${i}`,
    value: `#${((i * 2654435761) % 0x1000000).toString(16).padStart(6, '0')}`,
    description: `High entropy ${i} ${(i * 9973).toString(36)}`,
  }));
}
