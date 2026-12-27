import { TokenTypes } from '@/constants/TokenTypes';
import { propertiesForTokenType } from '@/core/properties/menu';
import { groupByProperty, propertyGroups } from '@/core/properties/registry';
import { planNodeProperties } from './nodePlan';

it('routes every editable property to exactly one execution group', () => {
  const registered = Object.values(propertyGroups).flat();
  expect(groupByProperty.size).toBe(registered.length);
  for (const type of Object.values(TokenTypes)) {
    // Compositions expand to individual properties. Motion types export as variables only.
    if (![TokenTypes.COMPOSITION, TokenTypes.DURATION, TokenTypes.CUBIC_BEZIER, TokenTypes.MOTION].includes(type)) {
      for (const item of propertiesForTokenType(type)) {
        const properties = [item, ...(item.childProperties ?? [])];
        expect(registered).toEqual(expect.arrayContaining(properties.map(({ name }) => name)));
      }
    }
  }
});

it('plans one ordered step per group and preserves input values including literal documentation', () => {
  const values = Object.freeze({
    tokenValue: 'none',
    description: 'none',
    tokenName: 'none',
    value: 'none',
    paddingTop: '3',
    spacing: '4',
    fill: 'none',
    borderRadius: '2',
    custom: 'unrecognized',
  });
  const plan = planNodeProperties('TEXT', values, { typography: 'heading' });
  expect(plan.apply).toEqual(['radius', 'spacing', 'typography', 'characters']);
  expect(plan.remove).toEqual(['fill']);
  expect(plan.ignored).toEqual(['custom']);
  expect(plan.values).not.toHaveProperty('fill');
  expect(values.fill).toBe('none');
});

it('handles reference-only typography without dispatching unrelated handlers', () => {
  expect(planNodeProperties('TEXT', {}, { typography: 'heading' }).apply).toEqual(['typography']);
  expect(planNodeProperties('TEXT', { fill: '#abcdef' }, {}).apply).toEqual(['fill']);
});

it('skips all changes on read-only nodes', () => {
  const plan = planNodeProperties('CONNECTOR', { fill: 'none', width: 30 }, {});
  expect(plan.apply).toEqual([]);
  expect(plan.remove).toEqual([]);
  expect(plan.ignored).toEqual(['fill', 'width']);
});
