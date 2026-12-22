import type { StudioSimpleCollection, StudioSimpleMode, StudioSimpleView } from '@/types/StudioSimpleView';

// The changes the plugin's Simple view actions make to its copy of a project's collections and modes, shown
// while Studio saves them. Each one leaves the view as it is when what it changes is not there.

type View = StudioSimpleView | null;

function mapCollections(view: View, map: (collections: StudioSimpleCollection[]) => StudioSimpleCollection[]): View {
  return view ? { ...view, collections: map(view.collections) } : view;
}

function mapCollection(view: View, collectionId: string, map: (collection: StudioSimpleCollection) => StudioSimpleCollection): View {
  return mapCollections(view, (collections) => collections.map((collection) => (collection.id === collectionId ? map(collection) : collection)));
}

export function addCollection(view: View, collection: StudioSimpleCollection): View {
  if (view?.collections.some(({ id }) => id === collection.id)) return view;
  return mapCollections(view, (collections) => [...collections, collection]);
}

export function removeCollection(view: View, collectionId: string): View {
  return mapCollections(view, (collections) => collections.filter(({ id }) => id !== collectionId));
}

/** The name of the set Studio gives a mode: `<Collection>/<Mode>`. Undefined for a set named otherwise. */
function renamedSetName(mode: StudioSimpleMode, collectionName: string, folder: string, modeName: string) {
  return mode.tokenSetName === `${collectionName}/${mode.name}` ? `${folder}/${modeName}` : mode.tokenSetName;
}

/** Studio renames each mode's set with the collection. */
export function renameCollection(view: View, collectionId: string, name: string): View {
  return mapCollection(view, collectionId, (collection) => ({
    ...collection,
    name,
    modes: collection.modes.map((mode) => ({ ...mode, tokenSetName: renamedSetName(mode, collection.name, name, mode.name) })),
  }));
}

export function addMode(view: View, collectionId: string, mode: StudioSimpleMode): View {
  return mapCollection(view, collectionId, (collection) => (
    collection.modes.some(({ id }) => id === mode.id) ? collection : { ...collection, modes: [...collection.modes, mode] }
  ));
}

/** A collection without its default mode falls back to its first mode, as Studio's effective default does. */
export function removeMode(view: View, modeId: string): View {
  return mapCollections(view, (collections) => collections.map((collection) => {
    if (!collection.modes.some(({ id }) => id === modeId)) return collection;
    const modes = collection.modes.filter(({ id }) => id !== modeId);
    const defaultModeId = collection.defaultModeId === modeId ? modes[0]?.id : collection.defaultModeId;
    return { ...collection, modes, ...(defaultModeId ? { defaultModeId } : {}) };
  }));
}

/** Studio renames the mode's set with it. */
export function renameMode(view: View, modeId: string, name: string): View {
  return mapCollections(view, (collections) => collections.map((collection) => (
    collection.modes.some(({ id }) => id === modeId)
      ? {
        ...collection,
        modes: collection.modes.map((mode) => (
          mode.id === modeId ? { ...mode, name, tokenSetName: renamedSetName(mode, collection.name, collection.name, name) } : mode
        )),
      }
      : collection
  )));
}

/** Modes missing from `orderedIds` keep their order after the others. */
export function orderModes(view: View, collectionId: string, orderedIds: string[]): View {
  const position = (id: string) => {
    const index = orderedIds.indexOf(id);
    return index === -1 ? orderedIds.length : index;
  };
  return mapCollection(view, collectionId, (collection) => ({
    ...collection,
    // Array.prototype.sort is stable, so modes at the same position keep their order.
    modes: [...collection.modes].sort((a, b) => position(a.id) - position(b.id)),
  }));
}

export function setDefaultMode(view: View, collectionId: string, modeId: string): View {
  return mapCollection(view, collectionId, (collection) => (
    collection.modes.some(({ id }) => id === modeId) ? { ...collection, defaultModeId: modeId } : collection
  ));
}
