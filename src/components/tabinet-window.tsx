import { useState, useEffect } from "react";
import TabColumnBoard from "./tab-column-board";
import GridSpinner from "./ui/grid-spinner";
import { useBoardContext } from "@/contexts/board-context";
import { useExpandedTabs } from "@/contexts/expanded-tabs-context";

function TabinetWindow() {
  const { boards, updateBoard, deleteBoard } = useBoardContext();
  const { activeTabId } = useExpandedTabs();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(false);
  }, [boards]);

  if (loading) {
    return <GridSpinner fullScreen={false} className="h-full" />;
  }
  
  return (
    <div id="browser-workspace" className={activeTabId ? 'browser-workspace has-expanded-page' : 'browser-workspace'}>
      {!boards.length && <p className="tabinet-empty">Click Master at the top to give it a goal, or choose “New column” to browse.</p>}
      {boards.map((board) => (
        <div key={board.id} className="border p-2 rounded">
          <TabColumnBoard
            board={board}
            onUpdateBoard={updateBoard}
            onDeleteBoard={deleteBoard}
          />
        </div>
      ))}
    </div>
  );
}

export default TabinetWindow;
