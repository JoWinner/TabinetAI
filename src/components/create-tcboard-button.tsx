import { PlusIcon } from "lucide-react";
import { Button } from "./ui/button";
import { useBoardContext } from "@/contexts/board-context";

export function CreateTabColumnBoardButton() {
  const { createNewBoard } = useBoardContext();

  return (
    <Button onClick={createNewBoard} variant="ghost" className="tabinet-new-column" title="Create a browser column">
      <PlusIcon className="h-4 w-4" /> New column
    </Button>
  );
}
