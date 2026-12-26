import { Properties } from '@/constants/Properties';
import removeValuesFromNode from './removeValuesFromNode';

describe('removeTokensByValue', () => {
  let mockNode: FrameNode;
  beforeEach(() => {
    mockNode = ({
      cornerRadius: 10,
      topLeftRadius: 10,
      topRightRadius: 10,
      bottomRightRadius: 10,
      bottomLeftRadius: 10,
      strokeWeight: 10,
      strokeTopWeight: 10,
      strokeRightWeight: 10,
      strokeBottomWeight: 10,
      strokeLeftWeight: 10,
      effects: [
        {
          type: 'DROP_SHADOW',
          color: {
            a: 0.5,
            r: 0,
            g: 0,
            b: 0,
          },
        },
        {
          type: 'INNER_SHADOW',
          color: {
            a: 0.5,
            r: 0,
            g: 0,
            b: 0,
          },
        },
      ],
      opacity: 0.6,
      fills: [
        {
          type: 'GRADIENT_LINEAR',
          gradientTransform: [
            [1, 0, 0],
            [0, 1, 0],
          ],
        },
      ],
      strokes: [{
        type: 'SOLID',
        opacity: 1,
        color: { r: 1, g: 0, b: 0 },
      }],
      paddingTop: 10,
      paddingRight: 10,
      paddingBottom: 10,
      paddingLeft: 10,
      itemSpacing: 10,
      textDecoration: 'underline',
      visible: false,
    } as unknown) as FrameNode;
  });

  it.each([
    [Properties.borderRadius, { cornerRadius: 0 }],
    [Properties.borderRadiusTopLeft, { topLeftRadius: 0 }],
    [Properties.borderRadiusTopRight, { topRightRadius: 0 }],
    [Properties.borderRadiusBottomRight, { bottomRightRadius: 0 }],
    [Properties.borderRadiusBottomLeft, { bottomLeftRadius: 0 }],
    [Properties.opacity, { opacity: 1 }],
    [Properties.borderWidthTop, { strokeWeight: 0 }],
    [Properties.borderWidthRight, { strokeWeight: 0 }],
    [Properties.borderWidthBottom, { strokeWeight: 0 }],
    [Properties.borderWidthLeft, { strokeWeight: 0 }],
    [Properties.borderWidth, { strokeWeight: 0 }],
    [Properties.fill, { fills: [] }],
    [Properties.border, { strokes: [], strokeWeight: 0 }],
    [Properties.spacing, {
      paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0, itemSpacing: 10,
    }],
    [Properties.paddingTop, { paddingTop: 0 }],
    [Properties.paddingRight, { paddingRight: 0 }],
    [Properties.paddingBottom, { paddingBottom: 0 }],
    [Properties.paddingLeft, { paddingLeft: 0 }],
    [Properties.horizontalPadding, { paddingLeft: 0, paddingRight: 0 }],
    [Properties.verticalPadding, { paddingTop: 0, paddingBottom: 0 }],
    [Properties.itemSpacing, { itemSpacing: 0 }],
    [Properties.asset, { fills: [] }],
    [Properties.borderColor, { strokes: [] }],
    [Properties.textDecoration, { textDecoration: 'NONE' }],
    [Properties.visibility, { visible: true }],
  ] as const)('resets %s', (property, expected) => {
    removeValuesFromNode(mockNode, property);
    expect(mockNode).toMatchObject(expected);
  });

  it.each([
    [Properties.borderTop, 'strokeTopWeight'],
    [Properties.borderRight, 'strokeRightWeight'],
    [Properties.borderBottom, 'strokeBottomWeight'],
    [Properties.borderLeft, 'strokeLeftWeight'],
  ] as const)('removing %s keeps strokes on the remaining sides', (property, field) => {
    removeValuesFromNode(mockNode, property);
    expect(mockNode.strokes).toEqual([{ color: { r: 1, g: 0, b: 0 }, opacity: 1, type: 'SOLID' }]);
    expect(mockNode[field]).toEqual(0);
  });

  it('clears strokes when the last side is removed', () => {
    [Properties.borderTop, Properties.borderRight, Properties.borderBottom, Properties.borderLeft]
      .forEach((property) => removeValuesFromNode(mockNode, property));
    expect(mockNode.strokes).toEqual([]);
  });

  it('should only remove drop shadow', () => {
    removeValuesFromNode(mockNode, Properties.boxShadow);
    expect(mockNode.effects).toEqual([
      {
        type: 'INNER_SHADOW',
        color: {
          a: 0.5,
          r: 0,
          g: 0,
          b: 0,
        },
      },
    ]);
  });
});
