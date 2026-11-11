import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { TabColumnBoard as tcBoard } from "@/types/tabinet";
import {
  getTabColumnBoards,
  saveTabColumnBoard,
  deleteTabColumnBoard,
  updateTabColumnBoard,
} from "@/data/IPCMessages";

interface BoardContextType {
  boards: tcBoard[];
  createNewBoard: () => Promise<void>;
  deleteBoard: (id: string) => Promise<void>;
  updateBoard: (board: tcBoard) => Promise<void>;
}

const BoardContext = createContext<BoardContextType | undefined>(undefined);

// eslint-disable-next-line react-refresh/only-export-components
export const useBoardContext = () => {
  const context = useContext(BoardContext);
  if (!context) {
    throw new Error("useBoardContext must be used within a BoardProvider");
  }
  return context;
};

export const BoardProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [boards, setBoards] = useState<tcBoard[]>([]);

  const fetchBoards = useCallback(async () => {
    const fetchedBoards = await getTabColumnBoards();
    setBoards(fetchedBoards);
  }, []);

  useEffect(() => {
    fetchBoards();
    return window.master.onWorkspace(fetchBoards, 'browser');
  }, [fetchBoards]);

  const createNewBoard = useCallback(async () => {
    const newBoard: tcBoard = {
      id: crypto.randomUUID(),
      name: `${boards.length + 1}`,
      columns: [],
    };
    await saveTabColumnBoard(newBoard);
    await fetchBoards();
  }, [boards.length, fetchBoards]);

  const deleteBoard = useCallback(
    async (id: string) => {
      await deleteTabColumnBoard(id);
      await fetchBoards();
    },
    [fetchBoards]
  );

  const updateBoard = useCallback(
    async (updatedBoard: tcBoard) => {
      await updateTabColumnBoard(updatedBoard);
      await fetchBoards();
    },
    [fetchBoards]
  );

  return (
    <BoardContext.Provider
      value={{ boards, createNewBoard, deleteBoard, updateBoard }}
    >
      {children}
    </BoardContext.Provider>
  );
};
