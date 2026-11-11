import { Navbar } from "@/components/Navbar";
import { BoardProvider } from "@/contexts/board-context";
import ModalProvider from "@/providers/modal-provider";
import TabinetWindow from "@/components/tabinet-window";
import { MasterProvider } from "./master/context";
import MasterDock from "./master/MasterDock";
import { ExpandedTabsProvider } from "@/contexts/expanded-tabs-context";

export default function App() {
  return <ExpandedTabsProvider><MasterProvider><BoardProvider>
    <Navbar />
    <ModalProvider />
    <main className="tabinet-app"><TabinetWindow /></main>
    <MasterDock />
  </BoardProvider></MasterProvider></ExpandedTabsProvider>;
}
