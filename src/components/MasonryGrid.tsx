'use client';

import { ReactNode, useSyncExternalStore } from 'react';

const TWO_COL_QUERY = '(min-width: 768px)';

function subscribeTwoCol(callback: () => void): () => void {
  const mq = window.matchMedia(TWO_COL_QUERY);
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getTwoColSnapshot(): boolean {
  return window.matchMedia(TWO_COL_QUERY).matches;
}

function getTwoColServerSnapshot(): boolean {
  return false;
}

interface MasonryGridProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  className?: string;
}

export function MasonryGrid<T>({
  items,
  getKey,
  renderItem,
  className = '',
}: MasonryGridProps<T>) {
  const isTwoCol = useSyncExternalStore(
    subscribeTwoCol,
    getTwoColSnapshot,
    getTwoColServerSnapshot
  );

  if (!isTwoCol || items.length <= 1) {
    return (
      <div className={`flex flex-col gap-3.5 ${className}`.trim()}>
        {items.map((item) => (
          <div key={getKey(item)}>{renderItem(item)}</div>
        ))}
      </div>
    );
  }

  const leftItems: T[] = [];
  const rightItems: T[] = [];
  items.forEach((item, idx) => {
    if (idx % 2 === 0) {
      leftItems.push(item);
    } else {
      rightItems.push(item);
    }
  });

  return (
    <div className={`grid grid-cols-2 items-start gap-3.5 ${className}`.trim()}>
      <div className="flex min-w-0 flex-col gap-3.5">
        {leftItems.map((item) => (
          <div key={getKey(item)}>{renderItem(item)}</div>
        ))}
      </div>
      <div className="flex min-w-0 flex-col gap-3.5">
        {rightItems.map((item) => (
          <div key={getKey(item)}>{renderItem(item)}</div>
        ))}
      </div>
    </div>
  );
}
