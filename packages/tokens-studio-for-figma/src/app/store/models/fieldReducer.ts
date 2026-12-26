// Keep the action payload tied to the field it replaces, even for optional settings.
export function fieldReducer<State>() {
  return <Key extends keyof State>(key: Key) => (state: State, value: Required<State>[Key]): State => ({ ...state, [key]: value });
}
