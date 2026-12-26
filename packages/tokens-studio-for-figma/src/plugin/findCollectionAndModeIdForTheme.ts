export function findCollectionAndModeIdForTheme(collectionName: string, modeName: string, allCollections: VariableCollection[]) {
  const collection = allCollections.find((candidate) => candidate.name === collectionName);
  const modeId = collection?.modes.find((mode) => mode.name === modeName)?.modeId;
  return { collection, modeId };
}
