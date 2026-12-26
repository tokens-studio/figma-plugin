import { makeToken } from '@/utils/test/tokens';
import { TokenFormatOptions, setFormat } from '@/plugin/TokenFormatStoreClass';
import { validateRenameGroupName, validateDuplicateGroupName, ErrorType } from './validateGroupName';

const tokens = {
  global: [
    makeToken('buttons.foo.default', 'color', '#0fa'),
    makeToken('buttons.foo.primary', 'color', '#0af'),
    makeToken('buttons.foo.secondary', 'color', '#a0f'),
    makeToken('buttons.foo.superlongtokenname', 'color', '#0af'),
    makeToken('buttons.default', 'sizing', '16'),
    makeToken('buttons.primary', 'sizing', '12'),
    makeToken('buttons.superlongtokenname', 'sizing', '16'),
    makeToken('buttons2.default', 'color', '#0af'),
  ],
  theme: [
    makeToken('buttons.test.test.default', 'color', '#0af'),
    makeToken('buttons.test.test.primary', 'color', '#0af'),
    makeToken('buttons.test.test.secondary', 'color', '#a0f'),
    makeToken('buttons.test.test.superlongtokenname', 'color', '#0af'),
  ],
};

const tokens2 = {
  global: [
    makeToken('buttons123.default', 'color', '#0fa'),
    makeToken('buttons123.primary', 'color', '#0af'),
    makeToken('buttons123.secondary', 'color', '#a0f'),
    makeToken('buttons123.superlongtokenname', 'color', '#0af'),
    makeToken('buttons.default', 'sizing', '16'),
    makeToken('buttons.primary', 'sizing', '12'),
    makeToken('buttons.superlongtokenname', 'sizing', '16'),
    makeToken('buttons2', 'sizing', '12'),
    makeToken('buttons3.test', 'spacing', '16'),
  ],
};

const tokens3 = {
  global: [
    makeToken('colors.red.100', 'color', '#0af'),
    makeToken('colors.red.bar', 'color', '#0fa'),
    makeToken('colors.foo.bar.100', 'color', '#f7fafc'),
    makeToken('colors.foo.bar.200', 'color', '#edf2f7'),
    makeToken('colors.foo.bar.300', 'color', '#e2e8f0'),
    makeToken('colors.foo.bar.400', 'color', '#cbd5e0'),
    makeToken('colors.foo.bar.500', 'color', '#a0aec0'),
    makeToken('colors.foo.bar.600', 'color', '#718096'),
    makeToken('colors.foo.bar.700', 'color', '#4a5568'),
    makeToken('colors.foo.bar.800', 'color', '#2d3748'),
    makeToken('colors.foo.bar.900', 'color', '#1a202c'),
  ],
};

describe('validateRenameGroupName', () => {
  const activeTokenSet = 'global';
  it('should allow renaming nested group name without overlap', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons.test';
    const newName = 'buttons';
    expect(validateRenameGroupName(tokens[activeTokenSet], type, oldName, newName)).toEqual(null);
  });
  it('should not allow renaming group to empty group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons.test';
    const newName = '';
    expect(validateRenameGroupName(tokens[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.EmptyGroupName,
    });
  });
  it('should not allow renaming parent group that would result in token name overlap with group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'colors.foo';
    const newName = 'colors.red';
    expect(validateRenameGroupName(tokens3[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: [makeToken('colors.red.bar', 'color', '#0fa')],
    });
  });
  it('should not allow renaming group to existing group name with overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons2';
    const newName = 'buttons';

    expect(validateRenameGroupName(tokens[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingGroup,
      possibleDuplicates: [makeToken('buttons.default', 'sizing', '16')],
    });
  });
  it('should prevent overlapping token name with group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons2';
    const newName = 'buttons.default';
    expect(validateRenameGroupName(tokens[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: [makeToken('buttons.default', 'sizing', '16')],
    });
  });
  it('should prevent overlapping tokens due to overlapping group name and token names', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons123';
    const newName = 'buttons';
    expect(validateRenameGroupName(tokens2[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingGroup,
      possibleDuplicates: [makeToken('buttons.default', 'sizing', '16'),
        makeToken('buttons.primary', 'sizing', '12'),
        makeToken('buttons.superlongtokenname', 'sizing', '16')],
    });
  });
  it('should not allow renaming group with existing token name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons123';
    const newName = 'buttons2';
    expect(validateRenameGroupName(tokens2[activeTokenSet], type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: [makeToken('buttons2', 'sizing', '12')],
    });
  });
  it('should allow renaming group to a group name that exists, but doesn\'t have overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const type = 'color';
    const oldName = 'buttons123';
    const newName = 'buttons3';
    expect(validateRenameGroupName(tokens2[activeTokenSet], type, oldName, newName)).toEqual(null);
  });
});

describe('validateDuplicateGroupName', () => {
  it('should allow renaming group name if no overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'theme';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons.test.test';
    const newName = 'buttons.test';
    expect(validateDuplicateGroupName(tokens, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual(null);
  });
  it('should not allow renaming group name to empty group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'theme';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons.test.test';
    const newName = '';
    expect(validateDuplicateGroupName(tokens, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      type: ErrorType.EmptyGroupName,
    });
  });
  it('should not allow renaming nested group name with overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'theme';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons.test.test';
    const newName = 'buttons';
    expect(validateDuplicateGroupName(tokens, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      possibleDuplicates: {
        global: [
          { name: 'buttons.default', type: 'sizing', value: '16' },
          { name: 'buttons.primary', type: 'sizing', value: '12' },
          { name: 'buttons.superlongtokenname', type: 'sizing', value: '16' },
        ],
      },
      type: ErrorType.OverlappingGroup,
    });
  });
  it('should allow renaming nested group name without overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons';
    const newName = 'buttons.foo';
    expect(validateDuplicateGroupName(tokens, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual(null);
  });
  it('should prevent overlapping token name with group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons2';
    const newName = 'buttons.default';
    expect(validateDuplicateGroupName(tokens, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: {
        global: [makeToken('buttons.default', 'sizing', '16')],
      },
    });
  });
  it('should prevent overlapping tokens due to overlapping group name and token names', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons123';
    const newName = 'buttons';
    expect(validateDuplicateGroupName(tokens2, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingGroup,
      possibleDuplicates: {
        global: [makeToken('buttons.default', 'sizing', '16'),
          makeToken('buttons.primary', 'sizing', '12'),
          makeToken('buttons.superlongtokenname', 'sizing', '16')],
      },
    });
  });
  it('should not allow duplicating group with existing token name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons123';
    const newName = 'buttons2';
    expect(validateDuplicateGroupName(tokens2, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: {
        global: [makeToken('buttons2', 'sizing', '12')],
      },
    });
  });
  it('should allow renaming group to a group name that exists, but doesn\'t have overlapping tokens', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const type = 'color';
    const selectedTokenSets = ['global'];
    const oldName = 'buttons123';
    const newName = 'buttons3';
    expect(validateDuplicateGroupName(tokens2, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual(null);
  });
  it('should not allow renaming parent group that would result in token name overlap with group name', () => {
    setFormat(TokenFormatOptions.DTCG);
    const activeTokenSet = 'global';
    const selectedTokenSets = ['global'];
    const type = 'color';
    const oldName = 'colors.foo';
    const newName = 'colors.red';
    expect(validateDuplicateGroupName(tokens3, selectedTokenSets, activeTokenSet, type, oldName, newName)).toEqual({
      type: ErrorType.OverlappingToken,
      foundOverlappingTokens: {
        global: [makeToken('colors.red.bar', 'color', '#0fa')],
      },
    });
  });
});
