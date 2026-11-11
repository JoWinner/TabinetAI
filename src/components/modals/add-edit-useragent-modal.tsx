import { useState, useEffect } from 'react';
import Modal from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";

interface AddEditUserAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (deviceType: string, name: string, userAgent: string) => void | Promise<void>;
  editingAgent?: { deviceType: string; agent: { name: string; useragent: string } } | null;
}

export function AddEditUserAgentModal({ isOpen, onClose, onSave, editingAgent }: AddEditUserAgentModalProps) {
  const [deviceType, setDeviceType] = useState('');
  const [name, setName] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    if (editingAgent) {
      setDeviceType(editingAgent.deviceType);
      setName(editingAgent.agent.name);
      setUserAgent(editingAgent.agent.useragent);
    } else {
      setDeviceType('');
      setName('');
      setUserAgent('');
    }
  }, [editingAgent, isOpen]);

  const handleSave = async () => {
    try {
      if (!deviceType || !name.trim() || !userAgent.trim()) {
        throw new Error("All fields are required");
      }
      if (name.trim().length > 100 || userAgent.trim().length > 600 || /[\r\n]/.test(userAgent)) throw new Error('Use a short name and a single-line user agent of up to 600 characters');
      await onSave(deviceType, name.trim(), userAgent.trim());
      onClose();
      toast({
        variant: "default",
        description: "User agent saved",
      });
    } catch (err) {
      toast({
        variant: "destructive",
        description: err instanceof Error ? err.message : "Failed to save custom user agent",

      });
    }
  };


  return (
    <Modal open={isOpen} onClose={onClose}>
      <div className="w-[700px] space-y-4 py-2 pb-4">
        <h2 className="text-lg font-semibold">{editingAgent ? 'Edit' : 'Add'} User Agent</h2>
        <p className="text-sm text-gray-500">Enter the details for your custom user agent</p>
        
        <Select value={deviceType} onValueChange={setDeviceType} disabled={!!editingAgent}>
          <SelectTrigger className="w-full" aria-label="Device type">
            <SelectValue placeholder="Select Device Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="smartphone">Smartphone</SelectItem>
            <SelectItem value="tablet">Tablet</SelectItem>
            <SelectItem value="laptop">Laptop</SelectItem>
            <SelectItem value="desktop">Desktop</SelectItem>
          </SelectContent>
        </Select>
        
        <Input
          placeholder="Firefox (Android)"
          aria-label="Browser identity name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          placeholder="Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0.1"
          aria-label="User agent string"
          value={userAgent}
          onChange={(e) => setUserAgent(e.target.value)}
        />
        <div className="flex justify-end space-x-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave}>{editingAgent ? 'Update' : 'Save'}</Button>
        </div>
      </div>
    </Modal>
  );
}
