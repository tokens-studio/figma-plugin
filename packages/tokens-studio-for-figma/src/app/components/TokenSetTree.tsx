import React, {
  useCallback, useMemo,
} from 'react';
import { useSelector } from 'react-redux';
import debounce from 'lodash.debounce';
import {
  activeTokenSetSelector,
  collapsedTokenSetsSelector,
  editProhibitedSelector,
  tokenFilterSelector,
  tokensSelector,
  usedTokenSetSelector,
} from '@/selectors';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { isEqual } from '@/utils/isEqual';
import {
  findOrderableTargetIndexesInTokenSetTreeList,
  tokenSetListToTree, TreeItem,
} from '@/utils/tokenset';
import { ensureFolderIsTogether } from '@/utils/dragDropOrder';
import { ReorderGroup } from '@/motion/ReorderGroup';
import { ItemData } from '@/context';
import { checkReorder } from '@/utils/motion';
import { DragItem } from './StyledDragger/DragItem';
import { TokenSetTreeItemContent } from './TokenSetTreeItemContent';
import { TokenSetTreeContent } from './TokenSetTree/TokenSetTreeContent';

type ExtendedTreeItem = TreeItem & {
  tokenSets: string[];
  items: TreeItem[]
  isActive: boolean
  canDelete: boolean
  checkedState: boolean | 'indeterminate'
  tokenCount?: number
  onRename: (tokenSet: string) => void
  onDelete: (tokenSet: string) => void
  onDuplicate: (tokenSet: string) => void
  onAddMode?: (folder: string) => void
  saveScrollPositionSet: (tokenSet: string) => void
};

type TokenSetTreeProps = {
  tokenSets: string[]
  onReorder: (sets: string[]) => void;
  onRename: (tokenSet: string) => void
  onDelete: (tokenSet: string) => void
  onDuplicate: (tokenSet: string) => void
  // Only for a Tokens Studio project in Simple view: adds a mode to the collection of this folder.
  onAddMode?: (folder: string) => void
  saveScrollPositionSet: (tokenSet: string) => void
};

export default function TokenSetTree({
  tokenSets, onReorder, onRename, onDelete, onDuplicate, onAddMode, saveScrollPositionSet,
}: TokenSetTreeProps) {
  const tokens = useSelector(tokensSelector);
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const editProhibited = useSelector(editProhibitedSelector);
  const collapsed = useSelector(collapsedTokenSetsSelector);
  const externalItems = useMemo(() => tokenSetListToTree(tokenSets), [tokenSets]);
  const [items, setItems] = React.useState<TreeItem[]>(externalItems);
  const tokenFilter = useSelector(tokenFilterSelector);

  const debouncedOnReorder = React.useMemo(() => debounce(onReorder, 500), [onReorder]);

  const filteredSetItems = React.useMemo(() => {
    const tokenSetsContainingItemsThatMatchFilter = new Set<string>();
    const tokenCountMap = new Map<string, number>();

    Object.entries(tokens).forEach(([setName, setContent]) => {
      const matchingTokens = setContent.filter((token) => token.name.toLowerCase().includes(tokenFilter.toLowerCase()));

      const setNameMatches = setName.toLowerCase().includes(tokenFilter.toLowerCase());

      if (matchingTokens.length > 0 || setNameMatches) {
        // Add the matching set and all its parent folders
        let currentPath = setName;
        while (currentPath) {
          tokenSetsContainingItemsThatMatchFilter.add(currentPath);

          // Only count direct matches for the specific set, not parent folders
          if (currentPath === setName) {
            tokenCountMap.set(currentPath, matchingTokens.length);
          }

          currentPath = currentPath.split('/').slice(0, -1).join('/');
        }
      }
    });

    return externalItems
      .filter((item) => tokenSetsContainingItemsThatMatchFilter.has(item.path))
      .map((item) => ({
        ...item,
        tokenCount: tokenFilter ? tokenCountMap.get(item.path) || 0 : undefined,
      }));
  }, [externalItems, tokenFilter, tokens]);

  // The order last sent to bring the sets in line with their folders. When the remote refuses it, the plugin goes
  // back to the old order, which differs from the folders again: sending the same order again would never end.
  const lastFolderOrder = React.useRef<string[] | null>(null);

  React.useEffect(() => {
    // Compare saved tokenSet order with GUI tokenSet order and update the tokenSet if there is a difference.
    // A read-only project keeps its order: the change would be refused.
    if (!editProhibited && !isEqual(Object.keys(tokens), externalItems.filter(({ isLeaf }) => isLeaf).map(({ path }) => path))) {
      const folderOrder = filteredSetItems.filter(({ isLeaf }) => isLeaf).map(({ path }) => path);
      if (!isEqual(folderOrder, lastFolderOrder.current)) {
        lastFolderOrder.current = folderOrder;
        debouncedOnReorder(folderOrder);
      }
    }
    // Filter externalItems based on tokenFilter. Filter on the children as well as the name of the set
    setItems(filteredSetItems);
  }, [externalItems, tokens, debouncedOnReorder, tokenFilter, filteredSetItems, editProhibited]);

  const determineCheckedState = useCallback((item: TreeItem) => {
    if (item.isLeaf) {
      if (usedTokenSet?.[item.path] === TokenSetStatus.SOURCE) {
        return 'indeterminate';
      }
      return usedTokenSet?.[item.path] === TokenSetStatus.ENABLED;
    }

    const itemPaths = items.filter((i) => i.path.startsWith(item.path) && i.path !== item.path).map((i) => i.path);
    const childTokenSetStatuses = Object.entries(usedTokenSet)
      .filter(([tokenSet]) => itemPaths.includes(tokenSet))
      .map(([, tokenSetStatus]) => tokenSetStatus);

    if (childTokenSetStatuses.every((status) => (
      status === TokenSetStatus.ENABLED
    ))) {
      // @README all children are ENABLED
      return true;
    }

    if (childTokenSetStatuses.some((status) => (
      status === TokenSetStatus.ENABLED
      || status === TokenSetStatus.SOURCE
    ))) {
      // @README some children are ENABLED or treated as SOURCE
      return 'indeterminate';
    }

    return false;
  }, [items, usedTokenSet]);

  const mappedItems = useMemo(() => (
    items.map((item) => ({
      ...item,
      tokenSets,
      items,
      onRename,
      onDelete,
      onDuplicate,
      onAddMode,
      saveScrollPositionSet,
      isActive: activeTokenSet === item.path && item.isLeaf,
      canDelete: !editProhibited || Object.keys(tokenSets).length > 1,
      checkedState: determineCheckedState(item) as ReturnType<typeof determineCheckedState>,
    }))
  ), [
    items,
    activeTokenSet,
    editProhibited,
    tokenSets,
    determineCheckedState,
    onRename,
    onDelete,
    onDuplicate,
    onAddMode,
    saveScrollPositionSet,
  ]);

  const handleReorder = React.useCallback((reorderedItems: ExtendedTreeItem[]) => {
    const nextItems = reorderedItems.reduce<typeof items>((acc, item) => {
      const found = items.find(({ id }) => item.id === id);
      if (found) {
        // check if this group is collapsed
        acc.push(found);
        const itemIsCollapsed = collapsed.includes(item.key);
        if (itemIsCollapsed && !item.isLeaf) {
          // also include all children
          return acc.concat(items.filter((possibleChild) => (
            possibleChild.parent && possibleChild.parent.startsWith(item.path)
          )));
        }
      }
      return acc;
    }, []);

    setItems(nextItems);

    debouncedOnReorder(nextItems
      .filter(({ isLeaf }) => isLeaf)
      .map(({ path }) => path));
  }, [items, collapsed, debouncedOnReorder]);

  const handleCheckReorder = React.useCallback((
    order: ItemData<typeof mappedItems[number]>[],
    value: typeof mappedItems[number],
    offset: number,
    velocity: number,
  ) => {
    const availableIndexes = findOrderableTargetIndexesInTokenSetTreeList(
      velocity,
      value,
      order,
    );
    let nextOrder = checkReorder(order, value, offset, velocity, availableIndexes);
    // ensure folders stay together
    if (!value.isLeaf) {
      nextOrder = ensureFolderIsTogether(value, order, nextOrder);
    }
    return nextOrder;
  }, []);

  return (
    <ReorderGroup
      layoutScroll
      values={mappedItems}
      checkReorder={handleCheckReorder}
      onReorder={handleReorder}
    >
      <TokenSetTreeContent<ExtendedTreeItem>
        items={mappedItems}
        renderItem={DragItem}
        renderItemContent={TokenSetTreeItemContent}
      />
    </ReorderGroup>
  );
}
