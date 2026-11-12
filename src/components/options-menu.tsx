import { EllipsisVertical, HistoryIcon, Wrench } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { toast } from '@/components/ui/use-toast';
import useModal from "@/hooks/use-modal";
import { reloadApp } from "@/data/IPCMessages";

export function OptionsMenu() {
  const { onOpen } = useModal();

  const handleReload = async () => {
    await reloadApp();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="tabinet-icon-button" aria-label="More options" title="More options">
          <EllipsisVertical
            className="w-5 h-5 cursor-pointer"
            strokeWidth={1.75}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => onOpen("viewHistory")}
            className="flex w-full justify-start "
          >
            <p>History</p>
            <HistoryIcon className="w-5 h-5 ml-1" />
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => {
            void window.creatorBrowser.openYard().catch(() => toast({ title: 'Creator’s Yard could not open', variant: 'destructive' }));
          }}>
            <Wrench className="w-4 h-4 mr-2" aria-hidden="true" /> Creator’s Yard
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-muted-foreground">
          Shortcuts
        </DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={handleReload}
            className="flex w-full justify-between"
          >
            <span className="flex-grow">Reload</span>
            <span className="text-sm text-muted-foreground">Ctrl+R</span>
          </DropdownMenuItem>
          <DropdownMenuLabel className="flex font-normal w-full justify-between">
            <span className="flex-grow">Force Reload</span>
            <span className="text-sm text-muted-foreground">Ctrl+Shift+R</span>
          </DropdownMenuLabel>
          <DropdownMenuLabel className="flex font-normal w-full justify-between">
            <span className="flex-grow">Developer Tools</span>
            <span className="text-sm text-muted-foreground">Ctrl+Shift+I</span>
          </DropdownMenuLabel>
          <DropdownMenuLabel className="flex font-normal w-full justify-between">
            <span className="flex-grow">Zoom In</span>
            <span className="text-sm text-muted-foreground">Ctrl++</span>
          </DropdownMenuLabel>
          <DropdownMenuLabel className="flex font-normal w-full justify-between">
            <span className="flex-grow">Zoom Out</span>
            <span className="text-sm text-muted-foreground">Ctrl+-</span>
          </DropdownMenuLabel>
          <DropdownMenuLabel className="flex font-normal w-full justify-between">
            <span className="flex-grow">Actual Size</span>
            <span className="text-sm text-muted-foreground">Ctrl+0</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
