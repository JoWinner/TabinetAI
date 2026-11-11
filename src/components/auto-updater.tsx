import { useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  onUpdateAvailable,
  onUpdateDownloaded,
  onUpdateError,
  postponeUpdate,
} from "@/data/IPCMessages";
import { UpdateInfo } from "@/types/auto-updater";

export function AutoUpdater() {
  const { toast } = useToast();
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    // Check for updates when component mounts
    checkForUpdates(); 
    // checkForUpdates().catch((error: Error) => {
      // console.error("Error checking for updates:", error);
    //   if (!error.message.includes('status code 404') && 
    // /    !error.message.includes('No published versions')) {
    //   console.error("Error checking for updates:", error);
    //   toast({
    //     title: "Update Check Failed",
    //     description: "An unexpected error occurred while checking for updates",
    //     variant: "destructive",
    //     duration: 5000,
    //   });
    // }
    // });

    // Set up update listeners
    onUpdateAvailable((info: UpdateInfo) => {
      // console.log("Update info received:", info);
      if (info && info.version) {
        setUpdateInfo(info);
        setShowUpdateDialog(true);
      }
    });

    onUpdateDownloaded(() => {
      // Automatically install when download completes
      installUpdate();
    });

    onUpdateError((error: string) => {
      setIsDownloading(false);
      toast({
        title: "Update Error",
        description: error || "An error occurred while updating",
        variant: "destructive",
        duration: 5000,
      });
    });

    // Check for updates periodically
    const interval = setInterval(() => {
      checkForUpdates().catch(console.error);
    }, 4 * 60 * 60 * 1000); // Check every 4 hours

    return () => clearInterval(interval);
  }, [toast]);

  const handleDownloadInstall = () => {
    setIsDownloading(true);
    setShowUpdateDialog(false);
    downloadUpdate().catch((error: Error) => {
      console.error("Error downloading update:", error);
      setIsDownloading(false);
      toast({
        title: "Download Error",
        description: "Failed to download the update",
        variant: "destructive",
        duration: 3000,
      });
    });

    toast({
      title: "Downloading Update",
      description: "The update will also be installed when ready",
      duration: 3000,
    });
  };

  const handlePostpone = () => {
    setShowUpdateDialog(false);
    postponeUpdate(24); // Postpone for 24 hours

    toast({
      title: "Update Postponed",
      description: "We'll remind you again in 24 hours",
      duration: 3000,
    });
  };

  return (
    <Dialog open={showUpdateDialog} onOpenChange={setShowUpdateDialog}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Update Available</DialogTitle>
          <DialogDescription>
            Version {updateInfo?.version} is now available. Would you like to
            download and install it now?
            {updateInfo?.releaseNotes && (
              <div className="mt-2 text-sm">
                <strong>What's New:</strong>
                <div
                  className="mt-1"
                  dangerouslySetInnerHTML={{ __html: updateInfo.releaseNotes }}
                />
              </div>
            )}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button onClick={handlePostpone} variant="secondary">
            Remind me later
          </Button>
          <Button onClick={handleDownloadInstall} disabled={isDownloading}>
            {isDownloading ? "Downloading..." : "Download now"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
