import updateVariablesToReference from './updateVariablesToReference';
import { ReferenceVariableType } from './setValuesOnVariable';
import * as getVariablesWithoutZombiesModule from './getVariablesWithoutZombies';
import { parseComposedColorReference } from './composedColor';

// Mock the getVariablesWithoutZombies function
jest.mock('./getVariablesWithoutZombies');
const mockGetVariablesWithoutZombies = getVariablesWithoutZombiesModule.getVariablesWithoutZombies as jest.MockedFunction<typeof getVariablesWithoutZombiesModule.getVariablesWithoutZombies>;

describe('updateVariablesToReference', () => {
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Mock figma.variables.importVariableByKeyAsync
    figma.variables.importVariableByKeyAsync = jest.fn();
  });

  it('should prioritize variables from the same collection over global map', async () => {
    // Setup mock variables
    const collection1Id = 'coll1';
    const collection2Id = 'coll2';

    const sameCollectionVariable = {
      name: 'color/primary',
      key: 'V:same-collection',
      variableCollectionId: collection1Id,
    };

    const differentCollectionVariable = {
      name: 'color/primary',
      key: 'V:different-collection',
      variableCollectionId: collection2Id,
    };

    // Mock getVariablesWithoutZombies to return both variables
    mockGetVariablesWithoutZombies.mockResolvedValue([
      sameCollectionVariable as any,
      differentCollectionVariable as any,
    ]);

    // Mock importVariableByKeyAsync to return a mock variable
    const mockReferencedVariable = { id: 'imported-var-id' };
    (figma.variables.importVariableByKeyAsync as jest.Mock).mockResolvedValue(mockReferencedVariable);

    // Create a mock alias variable that belongs to collection1
    const mockAliasVariable = {
      variableCollectionId: collection1Id,
      setValueForMode: jest.fn(),
    };

    const referenceVariableCandidate: ReferenceVariableType = {
      variable: mockAliasVariable as any,
      modeId: 'mode1',
      referenceVariable: 'color.primary',
    };

    // Global map that would return the different collection variable
    const figmaVariables = new Map([
      ['color.primary', 'V:different-collection'],
    ]);

    // Call the function
    await updateVariablesToReference(figmaVariables, [referenceVariableCandidate]);

    // Verify that importVariableByKeyAsync was called with the same-collection variable key
    expect(figma.variables.importVariableByKeyAsync).toHaveBeenCalledWith('V:same-collection');

    // Verify that setValueForMode was called with the correct reference
    expect(mockAliasVariable.setValueForMode).toHaveBeenCalledWith('mode1', {
      type: 'VARIABLE_ALIAS',
      id: 'imported-var-id',
    });
  });

  it('should fall back to global map when no same-collection variable exists', async () => {
    // Setup mock variables - only one in different collection
    const collection1Id = 'coll1';
    const collection2Id = 'coll2';

    const differentCollectionVariable = {
      name: 'color/primary',
      key: 'V:different-collection',
      variableCollectionId: collection2Id,
    };

    // Mock getVariablesWithoutZombies to return only the different collection variable
    mockGetVariablesWithoutZombies.mockResolvedValue([
      differentCollectionVariable as any,
    ]);

    // Mock importVariableByKeyAsync
    const mockReferencedVariable = { id: 'imported-var-id' };
    (figma.variables.importVariableByKeyAsync as jest.Mock).mockResolvedValue(mockReferencedVariable);

    // Create a mock alias variable that belongs to collection1
    const mockAliasVariable = {
      variableCollectionId: collection1Id,
      setValueForMode: jest.fn(),
    };

    const referenceVariableCandidate: ReferenceVariableType = {
      variable: mockAliasVariable as any,
      modeId: 'mode1',
      referenceVariable: 'color.primary',
    };

    // Global map with the variable
    const figmaVariables = new Map([
      ['color.primary', 'V:global-fallback'],
    ]);

    // Call the function
    await updateVariablesToReference(figmaVariables, [referenceVariableCandidate]);

    // Verify that importVariableByKeyAsync was called with the global fallback key
    expect(figma.variables.importVariableByKeyAsync).toHaveBeenCalledWith('V:global-fallback');

    // Verify that setValueForMode was called
    expect(mockAliasVariable.setValueForMode).toHaveBeenCalledWith('mode1', {
      type: 'VARIABLE_ALIAS',
      id: 'imported-var-id',
    });
  });

  it('should handle cases where no reference variable is found', async () => {
    // Mock getVariablesWithoutZombies to return empty array
    mockGetVariablesWithoutZombies.mockResolvedValue([]);

    // Create a mock alias variable
    const mockAliasVariable = {
      variableCollectionId: 'coll1',
      setValueForMode: jest.fn(),
    };

    const referenceVariableCandidate: ReferenceVariableType = {
      variable: mockAliasVariable as any,
      modeId: 'mode1',
      referenceVariable: 'color.primary',
    };

    // Empty global map
    const figmaVariables = new Map();

    // Call the function
    const result = await updateVariablesToReference(figmaVariables, [referenceVariableCandidate]);

    // Verify that importVariableByKeyAsync was not called
    expect(figma.variables.importVariableByKeyAsync).not.toHaveBeenCalled();

    // Verify that setValueForMode was not called
    expect(mockAliasVariable.setValueForMode).not.toHaveBeenCalled();

    // Verify empty result
    expect(result).toEqual([]);
  });

  it('should fall back to finding variable by name when importVariableByKeyAsync fails for non-local library variables', async () => {
    // Simulate scenario where a remote/library variable is already imported and available by name
    // but importVariableByKeyAsync fails (e.g., library not properly enabled, permissions issue)
    const collection1Id = 'coll1';
    const libraryCollectionId = 'library-coll';
    const libraryVariableKey = 'eae96b38ba5c7e98ce9dcd43c105e19ccff36d4d'; // Sample library variable key (hash format)

    // Mock a variable from a published library that's already imported/available
    const libraryVariable = {
      name: 'library/colors/brand',
      key: libraryVariableKey,
      id: 'VariableID:remote:123',
      variableCollectionId: libraryCollectionId,
      remote: true,
    };

    // Mock getVariablesWithoutZombies to return the library variable
    // This simulates the variable being already imported and accessible in the consuming file
    mockGetVariablesWithoutZombies.mockResolvedValue([
      libraryVariable as any,
    ]);

    // Mock importVariableByKeyAsync to fail (simulating library not enabled or permission issue)
    (figma.variables.importVariableByKeyAsync as jest.Mock).mockRejectedValue(
      new Error(`could not find variable with key "${libraryVariableKey}"`),
    );

    // Create a mock alias variable in the local collection that needs to reference the library variable
    const mockAliasVariable = {
      variableCollectionId: collection1Id,
      setValueForMode: jest.fn(),
    };

    const referenceVariableCandidate: ReferenceVariableType = {
      variable: mockAliasVariable as any,
      modeId: 'mode1',
      referenceVariable: 'library.colors.brand', // Normalized name matching the library variable
    };

    // Global map with the library variable's key
    const figmaVariables = new Map([
      ['library.colors.brand', libraryVariableKey],
    ]);

    // Call the function
    const result = await updateVariablesToReference(figmaVariables, [referenceVariableCandidate]);

    // Verify that importVariableByKeyAsync was attempted
    expect(figma.variables.importVariableByKeyAsync).toHaveBeenCalledWith(libraryVariableKey);

    // Verify that setValueForMode was called with the fallback variable found by name
    expect(mockAliasVariable.setValueForMode).toHaveBeenCalledWith('mode1', {
      type: 'VARIABLE_ALIAS',
      id: 'VariableID:remote:123', // Using the library variable's ID
    });

    // Verify the variable was successfully updated
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(mockAliasVariable);
  });

  it('should successfully import and reference non-local library variables when import succeeds', async () => {
    // Test the successful path for remote/library variables
    const collection1Id = 'coll1';
    const libraryCollectionId = 'library-coll';

    // Mock a variable from a published library
    const libraryVariableByName = {
      name: 'library/colors/accent',
      key: 'abc123def456',
      variableCollectionId: libraryCollectionId,
    };

    // Mock the imported variable (what importVariableByKeyAsync returns)
    const importedLibraryVariable = {
      id: 'VariableID:remote:456',
      name: 'library/colors/accent',
      key: 'abc123def456',
      variableCollectionId: libraryCollectionId,
    };

    // Mock getVariablesWithoutZombies to return the library variable
    mockGetVariablesWithoutZombies.mockResolvedValue([
      libraryVariableByName as any,
    ]);

    // Mock importVariableByKeyAsync to succeed
    (figma.variables.importVariableByKeyAsync as jest.Mock).mockResolvedValue(importedLibraryVariable);

    // Create a mock alias variable that needs to reference the library variable
    const mockAliasVariable = {
      variableCollectionId: collection1Id,
      setValueForMode: jest.fn(),
    };

    const referenceVariableCandidate: ReferenceVariableType = {
      variable: mockAliasVariable as any,
      modeId: 'mode1',
      referenceVariable: 'library.colors.accent',
    };

    // Global map with the library variable's key
    const figmaVariables = new Map([
      ['library.colors.accent', 'abc123def456'],
    ]);

    // Call the function
    const result = await updateVariablesToReference(figmaVariables, [referenceVariableCandidate]);

    // Verify that importVariableByKeyAsync was called
    expect(figma.variables.importVariableByKeyAsync).toHaveBeenCalledWith('abc123def456');

    // Verify that setValueForMode was called with the imported variable
    expect(mockAliasVariable.setValueForMode).toHaveBeenCalledWith('mode1', {
      type: 'VARIABLE_ALIAS',
      id: 'VariableID:remote:456',
    });

    // Verify the variable was successfully updated
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(mockAliasVariable);
  });
  describe('composed colors', () => {
    const colorVariable = {
      id: 'VariableID:color', name: 'colors/red', key: 'K:color', variableCollectionId: 'coll1', resolvedType: 'COLOR',
    };
    const opacityVariable = {
      id: 'VariableID:opacity', name: 'opacity/50', key: 'K:opacity', variableCollectionId: 'coll1', resolvedType: 'FLOAT',
    };

    beforeEach(() => {
      mockGetVariablesWithoutZombies.mockResolvedValue([colorVariable as any, opacityVariable as any]);
      (figma.variables.importVariableByKeyAsync as jest.Mock).mockImplementation((key: string) => (
        Promise.resolve(key === 'K:color' ? colorVariable : opacityVariable)
      ));
    });

    it('links rgba({color}, 0.5) as a composed color with literal opacity', async () => {
      const target = { variableCollectionId: 'coll1', valuesByMode: {}, setValueForMode: jest.fn() };
      await updateVariablesToReference(new Map(), [{
        variable: target as any,
        modeId: 'mode1',
        referenceVariable: 'colors.red',
        composed: parseComposedColorReference('rgba({colors.red}, 0.5)')!,
        resolvedValue: '#ff000080',
        colorCandidates: [{ reference: 'colors.red', value: '#ff0000' }],
      }]);
      expect(target.setValueForMode).toHaveBeenCalledWith('mode1', {
        color: { type: 'VARIABLE_ALIAS', id: 'VariableID:color' },
        opacity: 50,
      });
    });

    it('links combine_alpha({color}, {opacity}, "source") with both parts aliased', async () => {
      const target = { variableCollectionId: 'coll1', valuesByMode: {}, setValueForMode: jest.fn() };
      await updateVariablesToReference(new Map(), [{
        variable: target as any,
        modeId: 'mode1',
        referenceVariable: 'colors.red',
        composed: parseComposedColorReference('combine_alpha({colors.red}, {opacity.50}, "source")')!,
        resolvedValue: '#ff000080',
        colorCandidates: [{ reference: 'colors.red', value: '#ff0000' }],
        opacityReferenceValue: '50%',
        opacityLinkable: true,
      }]);
      expect(target.setValueForMode).toHaveBeenCalledWith('mode1', {
        color: { type: 'VARIABLE_ALIAS', id: 'VariableID:color' },
        opacity: { type: 'VARIABLE_ALIAS', id: 'VariableID:opacity' },
      });
    });

    it('skips the write when the existing composed value is equivalent', async () => {
      const target = {
        variableCollectionId: 'coll1',
        valuesByMode: { mode1: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:color' }, opacity: 50 } },
        setValueForMode: jest.fn(),
      };
      const result = await updateVariablesToReference(new Map(), [{
        variable: target as any,
        modeId: 'mode1',
        referenceVariable: 'colors.red',
        composed: parseComposedColorReference('rgba({colors.red}, 50%)')!,
        resolvedValue: '#ff000080',
        colorCandidates: [{ reference: 'colors.red', value: '#ff0000' }],
      }]);
      expect(target.setValueForMode).not.toHaveBeenCalled();
      expect(result).toHaveLength(0);
    });

    it('writes the flat color when no color or opacity variable can be linked', async () => {
      const target = {
        variableCollectionId: 'coll1',
        valuesByMode: { mode1: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:color' }, opacity: 40 } },
        setValueForMode: jest.fn(),
      };
      await updateVariablesToReference(new Map(), [{
        variable: target as any,
        modeId: 'mode1',
        referenceVariable: 'colors.red',
        composed: parseComposedColorReference('set_alpha({colors.red}, 0.4)')!,
        resolvedValue: '#ff000066',
        colorCandidates: [],
      }]);
      expect(target.setValueForMode).toHaveBeenCalledWith('mode1', expect.objectContaining({
        r: 1, g: 0, b: 0, a: 0.4,
      }));
    });
  });

  describe('local variable reuse and remote import deduplication', () => {
    it('reuses local same-collection and cross-collection variables directly without calling importVariableByKeyAsync', async () => {
      const sameCollTarget = {
        id: 'VariableID:local:same',
        name: 'color/primary',
        key: 'K:local-same',
        variableCollectionId: 'coll1',
        remote: false,
      };
      const crossCollTarget = {
        id: 'VariableID:local:cross',
        name: 'primitive/blue',
        key: 'K:local-cross',
        variableCollectionId: 'coll-primitives',
        remote: false,
      };
      mockGetVariablesWithoutZombies.mockResolvedValue([sameCollTarget as any, crossCollTarget as any]);

      const alias1 = { variableCollectionId: 'coll1', valuesByMode: {}, setValueForMode: jest.fn() };
      const alias2 = { variableCollectionId: 'coll1', valuesByMode: {}, setValueForMode: jest.fn() };

      const figmaVariables = new Map([
        ['color.primary', 'K:other-key'],
        ['primitive.blue', 'K:local-cross'],
      ]);

      const result = await updateVariablesToReference(figmaVariables, [
        { variable: alias1 as any, modeId: 'm1', referenceVariable: 'color.primary' },
        { variable: alias2 as any, modeId: 'm1', referenceVariable: 'primitive.blue' },
      ]);

      expect(figma.variables.importVariableByKeyAsync).not.toHaveBeenCalled();
      expect(alias1.setValueForMode).toHaveBeenCalledWith('m1', { type: 'VARIABLE_ALIAS', id: 'VariableID:local:same' });
      expect(alias2.setValueForMode).toHaveBeenCalledWith('m1', { type: 'VARIABLE_ALIAS', id: 'VariableID:local:cross' });
      expect(result).toHaveLength(2);
    });

    it('deduplicates concurrent in-flight importVariableByKeyAsync calls within a batch and retries failed keys on subsequent batches', async () => {
      mockGetVariablesWithoutZombies.mockResolvedValue([]);

      let resolveRemote!: (v: any) => void;
      const pendingRemote = new Promise((resolve) => {
        resolveRemote = resolve;
      });
      let flakyAttempts = 0;
      (figma.variables.importVariableByKeyAsync as jest.Mock).mockImplementation((key: string) => {
        if (key === 'K:remote-ok') return pendingRemote;
        if (key === 'K:remote-flaky') {
          flakyAttempts += 1;
          if (flakyAttempts === 1) {
            return Promise.reject(new Error('transient error'));
          }
          return Promise.resolve({ id: 'VariableID:remote:flaky', name: 'remote/flaky', key: 'K:remote-flaky' });
        }
        return Promise.reject(new Error('not found'));
      });

      const okTargets = Array.from({ length: 3 }, () => ({
        variableCollectionId: 'coll1',
        valuesByMode: {},
        setValueForMode: jest.fn(),
      }));
      // 97 candidates in batch 1 (total 100 with okTargets) share the single failed in-flight call;
      // 5 candidates in batch 2 retry cleanly and succeed once the failed key is evicted.
      const batch1FlakyTargets = Array.from({ length: 97 }, () => ({
        variableCollectionId: 'coll1',
        valuesByMode: {},
        setValueForMode: jest.fn(),
      }));
      const batch2FlakyTargets = Array.from({ length: 5 }, () => ({
        variableCollectionId: 'coll1',
        valuesByMode: {},
        setValueForMode: jest.fn(),
      }));

      const figmaVariables = new Map([
        ['remote.ok', 'K:remote-ok'],
        ['remote.flaky', 'K:remote-flaky'],
      ]);

      const runPromise = updateVariablesToReference(figmaVariables, [
        ...okTargets.map((v) => ({ variable: v as any, modeId: 'm1', referenceVariable: 'remote.ok' })),
        ...batch1FlakyTargets.map((v) => ({ variable: v as any, modeId: 'm1', referenceVariable: 'remote.flaky' })),
        ...batch2FlakyTargets.map((v) => ({ variable: v as any, modeId: 'm1', referenceVariable: 'remote.flaky' })),
      ]);

      resolveRemote({ id: 'VariableID:remote:ok', name: 'remote/ok', key: 'K:remote-ok' });
      await runPromise;

      const calls = (figma.variables.importVariableByKeyAsync as jest.Mock).mock.calls.map(([k]) => k);
      expect(calls.filter((k) => k === 'K:remote-ok')).toHaveLength(1);
      // 1 deduplicated attempt in batch 1 (rejected & evicted) + 1 deduplicated retry in batch 2 (succeeded)
      expect(calls.filter((k) => k === 'K:remote-flaky')).toHaveLength(2);
      okTargets.forEach((v) => {
        expect(v.setValueForMode).toHaveBeenCalledWith('m1', { type: 'VARIABLE_ALIAS', id: 'VariableID:remote:ok' });
      });
      batch1FlakyTargets.forEach((v) => {
        expect(v.setValueForMode).not.toHaveBeenCalled();
      });
      batch2FlakyTargets.forEach((v) => {
        expect(v.setValueForMode).toHaveBeenCalledWith('m1', { type: 'VARIABLE_ALIAS', id: 'VariableID:remote:flaky' });
      });
    });
  });
});
