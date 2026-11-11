import { CopyrightModal } from "./modals/copyright-modal";

import { GithubIcon, MailIcon } from "lucide-react";
import { openUrl } from "@/data/IPCMessages";
import { Button } from "@/components/ui/button";

export function Footer() {
  return (
    <footer className="flex flex-row items-stretch justify-center text-muted-foreground py-8 px-8">
      <div className="w-full text-sm">
        <h2 className="flex items-center gap-1">
          <MailIcon className="h-5 w-5 text-white" />
          Contact
        </h2>
        <p>hello@tabinetbrowser.com</p>
      </div>

      <div className="flex flex-col items-center justify-center gap-1 w-full">
        <div className="flex flex-row gap-2">
          <CopyrightModal />
          <span>•</span>v{import.meta.env.VITE_APP_VERSION}
        </div>
        <div className="flex flex-row gap-2">
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openUrl("https://www.tabinetbrowser.com/terms-of-service");
          }}
        >
         Terms of Service
          </a>
          <span>•</span>
          <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openUrl("https://www.tabinetbrowser.com/privacy");
          }}
        >
          Privacy
          </a>
        </div>
      </div>

      <div className="flex text-white w-full justify-end content-center">
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openUrl("https://github.com/JoWinner/tabinetbrowser");
          }}
        >
          <Button variant="ghost" size="icon">
            <GithubIcon className="h-5 w-5" />
          </Button>
        </a>
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openUrl("https://x.com/jowinner_");
          }}
        >
          <Button variant="ghost" size="icon">
            <img src="images/x_logo.svg" alt="X Logo" className="h-6 w-6" />
          </Button>
        </a>
      </div>
    </footer>
  );
}
