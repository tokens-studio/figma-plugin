export function makeToken<T extends string, V>(name: string, type: T, value: V) {
  return { name, type, value };
}

export function resolvedToken<T extends string, V, R>(name: string, type: T, value: V, rawValue: R) {
  return { ...makeToken(name, type, value), rawValue };
}

export function aliasCase<T extends string, I, V>(type: T, name: string, input: I, value: V) {
  return { ...makeToken(name, type, value), input };
}

export function dropShadow(color: string, y: number, blur: number, spread: number) {
  return {
    type: 'dropShadow' as const, color, x: 0, y, blur, spread,
  };
}
