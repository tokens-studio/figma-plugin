import { mockCreateVariable } from '../../tests/__mocks__/figmaMock';
import { migrateMotionVariable } from './setMotionValuesOnVariable';
import setValuesOnVariable from './setValuesOnVariable';
import { TokenTypes } from '@/constants/TokenTypes';

function fixtures() {
  const collection = { id: 'transition' } as VariableCollection;
  const original = {
    id: 'existing',
    key: 'old',
    name: 'duration',
    variableCollectionId: collection.id,
    resolvedType: 'FLOAT',
    description: 'Animation',
    scopes: ['ALL_SCOPES'],
    hiddenFromPublishing: true,
    codeSyntax: { WEB: 'var(--duration)' },
    valuesByMode: { light: 140, dark: 300 },
    remove: jest.fn(),
  } as unknown as Variable;
  const replacement = {
    id: 'replacement',
    key: 'new',
    name: 'duration',
    variableCollectionId: collection.id,
    valuesByMode: {},
    setValueForMode: jest.fn(),
    setVariableCodeSyntax: jest.fn(),
    remove: jest.fn(),
  };
  return { collection, original, replacement };
}

it('converts milliseconds in other modes and copies metadata before retiring the original', () => {
  const { collection, original, replacement } = fixtures();
  mockCreateVariable.mockReturnValueOnce(replacement);
  expect(migrateMotionVariable(original, collection, 'TIMING', 'light', '0.2s', 'duration')).toBe(replacement);
  expect(replacement.setValueForMode.mock.calls).toEqual([['light', 0.2], ['dark', 0.3]]);
  expect(replacement.setVariableCodeSyntax).toHaveBeenCalledWith('WEB', 'var(--duration)');
  expect(replacement).toMatchObject({ description: 'Animation', hiddenFromPublishing: true, scopes: ['ALL_SCOPES'] });
  expect(original.remove).toHaveBeenCalledTimes(1);
});

it.each(['creation', 'write', 'metadata'])('keeps the existing key if Figma rejects %s', async (step) => {
  const { collection, original, replacement } = fixtures();
  const fail = () => { throw new Error('Rejected'); };
  mockCreateVariable.mockReturnValueOnce({ remove: jest.fn() }); // capability probe
  if (step === 'creation') mockCreateVariable.mockImplementationOnce(fail);
  else mockCreateVariable.mockReturnValueOnce(replacement);
  if (step === 'write') replacement.setValueForMode.mockImplementationOnce(fail);
  if (step === 'metadata') replacement.setVariableCodeSyntax.mockImplementationOnce(fail);
  const token = {
    name: 'duration',
    path: 'duration',
    type: TokenTypes.DURATION as const,
    variableId: original.key,
    rawValue: '200ms',
    value: '200ms',
  };
  const result = await setValuesOnVariable([original], [token], collection, 'light', '16');
  expect(result.failed).toBe(true);
  expect(result.variableKeyMap).toEqual({ duration: 'old' });
  expect(original.remove).not.toHaveBeenCalled();
  expect(replacement.remove).toHaveBeenCalledTimes(step === 'creation' ? 0 : 1);
});
