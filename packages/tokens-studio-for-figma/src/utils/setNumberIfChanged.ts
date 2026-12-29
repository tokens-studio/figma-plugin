type NumberField =
  | 'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft' | 'itemSpacing' | 'counterAxisSpacing'
  | 'topLeftRadius' | 'topRightRadius' | 'bottomRightRadius' | 'bottomLeftRadius' | 'opacity'
  | 'minWidth' | 'maxWidth' | 'minHeight' | 'maxHeight';

// Figma stores numbers as 32-bit floats, so 13.3 reads back as 13.300000190734863
function isSameNumber(a: unknown, b: number) {
  return typeof a === 'number' && Math.fround(a) === Math.fround(b);
}

function isBound(node: SceneNode, field: string) {
  return Boolean(node.boundVariables?.[field as VariableBindableNodeField]);
}

// Writing to a layer is expensive in Figma even if the value stays the same, above all inside component sets.
// A bound field is always written, as that is what removes the variable.
export function setNumberIfChanged<F extends NumberField>(
  node: SceneNode & { [key in F]: number | null },
  field: F,
  value: number,
) {
  if (isSameNumber(node[field], value) && !isBound(node, field)) return;
  (node as { [key in F]: number | null })[field] = value;
}

export function resizeIfChanged(
  node: SceneNode & { resize: (width: number, height: number) => void },
  width: number,
  height: number,
) {
  // resize also turns hug and fill into fixed, so only a layer that is already fixed can be skipped
  const isFixed = 'layoutSizingHorizontal' in node
    && node.layoutSizingHorizontal === 'FIXED'
    && node.layoutSizingVertical === 'FIXED';
  if (
    isFixed
    && isSameNumber(node.width, width)
    && isSameNumber(node.height, height)
    && !isBound(node, 'width')
    && !isBound(node, 'height')
  ) return;
  node.resize(width, height);
}

const cornerFields = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'];

export function setCornerRadiusIfChanged(node: SceneNode & CornerMixin, value: number) {
  // cornerRadius is figma.mixed when the corners differ, which is never the same number
  if (isSameNumber(node.cornerRadius, value) && !cornerFields.some((field) => isBound(node, field))) return;
  node.cornerRadius = value;
}
