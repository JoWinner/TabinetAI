import { MouseEventHandler } from "react";

import { Columns3 } from "lucide-react";

import useModal from "@/hooks/use-modal";
import IconButton from "@/components/ui/icon-button";

const KanbanModalButton = () => {
  const viewKanbanModal = useModal();

  const onPreview: MouseEventHandler<HTMLButtonElement> = (event) => {
    event.stopPropagation();

    viewKanbanModal.onOpen("openKanban");
  };

  return (
    <div className="flex gap-x-6 justify-center">
      <IconButton
        onClick={onPreview}
        label="Open board"
        icon={<Columns3 className="h-[18px] w-[18px]" />}
      />
    </div>
  );
};
export default KanbanModalButton;
