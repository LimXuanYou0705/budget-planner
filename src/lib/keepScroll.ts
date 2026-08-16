import { useRef } from 'react';

// Where each screen was left, so backing out of one and returning puts you where
// you were rather than at the top.
//
// Only the overlay screens need this. Home, Budget, Insights and Profile are
// pager children and stay mounted the whole time, so their scroll survives on
// its own; Assets, the record editor, the risk register and the full
// transaction list are mounted only while you are on them, and a fresh mount
// starts at zero.
//
// A module-level Map rather than state: it has to outlive the component that
// unmounts — which is the entire point — and updating it must not re-render
// anything, since it updates on every scroll frame.
const offsets = new Map<string, number>();

export function useKeepScroll(key: string, rowHeight = 96) {
  const ref = useRef<any>(null);
  // Captured once, at mount. Reading the live Map inside the restore would race
  // with the onScroll that the restore itself triggers.
  const target = useRef(offsets.get(key) ?? 0);
  const done = useRef(target.current <= 0);

  const onScroll = (e: any) => {
    const y = e?.nativeEvent?.contentOffset?.y;
    if (typeof y === 'number') offsets.set(key, y);
  };

  // Restored from here rather than from an effect on mount: a ScrollView cannot
  // scroll before it knows how tall its content is, and a virtualised list
  // reports a short height on its first pass and grows as it renders. Waiting
  // for a content size that can actually hold the offset is the only reliable
  // signal, and it fires again on every batch until it can.
  const onContentSizeChange = (_w: number, h: number) => {
    if (done.current) return;
    const y = target.current;
    if (h < y + 1) return;
    done.current = true;
    const node = ref.current;
    if (node?.scrollToOffset) node.scrollToOffset({ offset: y, animated: false });
    else node?.scrollTo?.({ y, animated: false });
  };

  return {
    // Spread onto the ScrollView or FlatList.
    bind: { ref, onScroll, onContentSizeChange, scrollEventThrottle: 64 },
    // Kept OUT of `bind`, because a plain ScrollView has no such prop and would
    // pass it down to the native view. For a FlatList: render enough rows in the
    // first pass to reach the offset, or the content never grows tall enough to
    // scroll to and you stay at the top. Bounded so a deep position can't turn
    // into a thousand-row render.
    initialNumToRender: target.current > 0 ? Math.min(60, Math.ceil(target.current / rowHeight) + 4) : 8,
  };
}

// For a screen that should genuinely start fresh next time.
export const forgetScroll = (key: string) => { offsets.delete(key); };
