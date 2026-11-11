import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function CopyrightModal() {
  return (
    <Dialog>
      <DialogTrigger className="text-sm hover:text-primary">
      Copyright © 2024 Tabinet. All Rights Reserved.
      </DialogTrigger>
      <DialogContent className="max-w-[800px] max-h-[600px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold mb-4">Copyright Notice</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <p>Copyright © 2024 Tabinet. All Rights Reserved.</p>
          <p>
            This software is the confidential and proprietary information of
            Tabinet. You shall not disclose such confidential information and
            shall use it only in accordance with the terms of the license agreement
            you entered into with Tabinet.
          </p>
          <p>
            Unauthorized copying, transfer, or use of this software, via any medium,
            is strictly prohibited without the explicit permission of the copyright holder.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
