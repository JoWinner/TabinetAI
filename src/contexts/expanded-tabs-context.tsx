import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Column } from '@/types/tabinet';

export interface ExpandedPage {
  id: string;
  title: string;
  url: string;
  boardId: string;
  goalId?: string;
  minionId?: string;
  spaceId?: string;
  deviceView?: Column['deviceView'];
  userAgent?: string;
  webContentsId?: number;
}

interface ExpandedTabs {
  tabs: ExpandedPage[];
  activeTabId: string | null;
  activePage: ExpandedPage | null;
  expandTab: (page: ExpandedPage) => void;
  selectTab: (id: string | null) => void;
  closeTab: (id: string) => void;
  syncTab: (page: ExpandedPage) => void;
  removeTab: (id: string) => void;
}
const Context = createContext<ExpandedTabs | null>(null);

async function preserveScrollOnResize(id: string) {
  const pane = document.getElementById(`browser-${id}`);
  if (pane?.classList.contains('space-controlled')) return;
  const guest = pane?.querySelector('webview') as Electron.WebviewTag | null;
  if (!guest) return;
  try {
    // Chromium can adjust scroll anchoring after the guest viewport resizes.
    // Listen in that guest so restoration follows its reflow, not the host's.
    await Promise.race([
      guest.executeJavaScript(`(() => {
        const x = window.scrollX, y = window.scrollY, url = location.href;
        const restore = () => requestAnimationFrame(() => {
          if (location.href === url) window.scrollTo(x, y);
        });
        window.addEventListener('resize', restore, { once: true });
        setTimeout(() => window.removeEventListener('resize', restore), 500);
        return { x, y };
      })()`),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 120)),
    ]);
  } catch { /* A guest may be closing or changing documents. */ }
}

export function ExpandedTabsProvider({ children }: { children: ReactNode }) {
  const [tabs, setTabs] = useState<ExpandedPage[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const currentTab = useRef(activeTabId);
  currentTab.current = activeTabId;
  const desiredTab = useRef<string | null>(null);
  const openTabs = useRef(new Set<string>());
  const selection = useRef(0);
  const selectTab = useCallback((id: string | null) => {
    const request = ++selection.current;
    if (id !== null && !openTabs.current.has(id)) {
      desiredTab.current = currentTab.current;
      return;
    }
    desiredTab.current = id;
    if (id === currentTab.current) return;
    const ids = [...new Set([currentTab.current, id].filter((value): value is string => !!value))];
    void (async () => {
      await Promise.all(ids.map(preserveScrollOnResize));
      if (request !== selection.current || desiredTab.current !== id || (id !== null && !openTabs.current.has(id))) return;
      setActiveTabId(id);
    })();
  }, []);
  const expandTab = useCallback((page: ExpandedPage) => {
    openTabs.current.add(page.id);
    setTabs(previous => previous.some(tab => tab.id === page.id) ? previous.map(tab => tab.id === page.id ? page : tab) : [...previous, page]);
    selectTab(page.id);
  }, [selectTab]);
  const syncTab = useCallback((page: ExpandedPage) => {
    setTabs(previous => {
      const before = previous.find(tab => tab.id === page.id);
      if (!before || JSON.stringify(before) === JSON.stringify(page)) return previous;
      return previous.map(tab => tab.id === page.id ? page : tab);
    });
  }, []);
  const removeTab = useCallback((id: string) => {
    openTabs.current.delete(id);
    setTabs(previous => previous.filter(tab => tab.id !== id));
    if (currentTab.current === id) selectTab(null);
    else if (desiredTab.current === id) {
      ++selection.current;
      desiredTab.current = currentTab.current;
    }
  }, [selectTab]);
  // Closing this header tab only returns its existing browser pane to Workspace.
  const closeTab = removeTab;
  const activePage = tabs.find(tab => tab.id === activeTabId) ?? null;
  const value = useMemo(() => ({ tabs, activeTabId, activePage, expandTab, selectTab, closeTab, syncTab, removeTab }), [tabs, activeTabId, activePage, expandTab, selectTab, closeTab, syncTab, removeTab]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useExpandedTabs() {
  const context = useContext(Context);
  if (!context) throw Error('Expanded tabs require the browser workspace.');
  return context;
}
