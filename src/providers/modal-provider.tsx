import { useEffect, useState } from "react";

import KanbanModal from "@/components/modals/kanban-modal";
import { HistoryModal } from "@/components/modals/history-modal";
import { DownloadsModal } from "@/components/modals/downloads-modal";

const ModalProvider = () => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return null;
  }

  return (
    <>
      <DownloadsModal/>
      <HistoryModal/>
      <KanbanModal />
    </>
  );
};

export default ModalProvider;
