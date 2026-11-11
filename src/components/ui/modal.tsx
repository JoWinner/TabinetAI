import { Fragment } from "react";

import { X } from "lucide-react";
import { Dialog, Transition } from "@headlessui/react";

import IconButton from "@/components/ui/icon-button";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}

const Modal: React.FC<ModalProps> = ({ open, onClose, children, title = 'Tabinet' }) => {
  return (
    <Transition show={open} appear as={Fragment}>
      <Dialog as="div" className="tabinet-modal relative z-50" onClose={onClose}>
        <Dialog.Title className="sr-only">{title}</Dialog.Title>
        <div className="fixed inset-0 bg-black bg-opacity-50" />

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-out duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="tabinet-modal-panel w-full max-w-fit overflow-auto text-left align-middle">
                <div className="relative flex w-full items-center overflow-auto px-6 pb-6 pt-12">
                  <div className="absolute right-4 top-4">
                    <IconButton
                      onClick={onClose}
                      label="Close window"
                      icon={<X size={15} className="text-red-500" />}
                    />
                  </div>
                  {children}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
};

export default Modal;
