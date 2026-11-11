"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function AdBlockToggleButton() {
  const [isOn, setIsOn] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    // Initialize ad blocker state
    // adBlocker.enable();
    setIsOn(false);
  }, []);

  const toggleState = () => {
    const newState = !isOn;
    setIsOn(newState);

    // if (newState) {
    //   adBlocker.enable();
    // } else {
    //   adBlocker.disable();
    // }

    toast({
      title: newState ? "Adblocker on" : "Adblocker off",
      description: newState ? "Blocking ads for you!" : "Forcing ads on you!",
    });
  };

  return (
    <Button
      onClick={toggleState}
      variant="outline"
      size="icon"
      className={`
         h-10 w-10 rounded-full p-0 transition-all duration-300 ease-in-out
        ${isOn ? " border-0 " : " border-0 "}
      `}
    >
      {isOn ? (
        <ShieldCheck className="h-8 w-8 text-green-500" />
      ) : (
        <ShieldAlert className="h-8 w-8 text-red-500" />
      )}
      <span className="sr-only">{isOn ? "Deactivate" : "Activate"}</span>
    </Button>
  );
}
