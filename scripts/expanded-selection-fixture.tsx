import { createRoot } from 'react-dom/client';
import { ExpandedTabsProvider, useExpandedTabs } from '../src/contexts/expanded-tabs-context';

function SelectionFixture() {
  Object.assign(window, { expandedSelection: useExpandedTabs() });
  return null;
}
createRoot(document.getElementById('fixture')!).render(<ExpandedTabsProvider><SelectionFixture /></ExpandedTabsProvider>);
