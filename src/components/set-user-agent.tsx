import { useState, useEffect } from "react";
import {
  getCustomUserAgents,
  saveCustomUserAgents,
  setUserAgent,
} from "@/data/IPCMessages";

import {
  Laptop,
  Monitor,
  MonitorSmartphone,
  RefreshCcwDot,
  Smartphone,
  Tablet,
  Flame,
  Compass,
  ChromeIcon,
  Plus,
  Trash,
  EditIcon,
} from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { AddEditUserAgentModal } from "@/components/modals/add-edit-useragent-modal";
import { AlertModal } from "@/components/modals/alert-modal";
import { Button } from "@/components/ui/button";

type IconComponent = React.ComponentType<React.SVGProps<SVGSVGElement>>;

type UserAgent = {
  name: string;
  useragent: string;
  browserIcon?: IconComponent;
};

type DeviceType = {
  deviceIcon: IconComponent;
  agents: UserAgent[];
};

const defaultUserAgents: Record<string, DeviceType> = {
  smartphone: {
    deviceIcon: Smartphone,
    agents: [
      {
        name: "Chrome (Android)",
        useragent:
          "Mozilla/5.0 (Linux; Android 14; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.69 Mobile Safari/537.36",
        browserIcon: ChromeIcon,
      },
      {
        name: "Firefox (Android)",
        useragent:
          "Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0.1",
        browserIcon: Flame,
      },
      {
        name: "Safari (iOS)",
        useragent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1",
        browserIcon: Compass,
      },
      {
        name: "Firefox (iOS)",
        useragent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/131.0 Mobile/15E148 Safari/605.1.15",
        browserIcon: Flame,
      },
      {
        name: "Chrome (iOS)",
        useragent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0.6668.69 Mobile/15E148 Safari/604.1",
        browserIcon: ChromeIcon,
      },
    ],
  },
  tablet: {
    deviceIcon: Tablet,
    agents: [
      {
        name: "Chrome (iPad)",
        useragent:
          "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0.6668.69 Mobile/15E148 Safari/604.1",
        browserIcon: ChromeIcon,
      },
      {
        name: "Firefox (iPad)",
        useragent:
          "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/131.0 Mobile/15E148 Safari/605.1.15",
        browserIcon: Flame,
      },
      {
        name: "Safari (iPad)",
        useragent:
          "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1",
        browserIcon: Compass,
      },
    ],
  },
  laptop: {
    deviceIcon: Laptop,
    agents: [
      {
        name: "Chrome (Windows)",
        useragent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.71 Safari/537.36",
        browserIcon: ChromeIcon,
      },
      {
        name: "Firefox (Windows)",
        useragent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0.1",
        browserIcon: Flame,
      },
      {
        name: "Safari (macOS)",
        useragent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15",
        browserIcon: Compass,
      },
      {
        name: "Firefox (macOS)",
        useragent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:130.0) Gecko/20100101 Firefox/130.0.1",
        browserIcon: Flame,
      },
      {
        name: "Chrome (macOS)",
        useragent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.71 Safari/537.36",
        browserIcon: ChromeIcon,
      },
    ],
  },
  desktop: {
    deviceIcon: Monitor,
    agents: [
      {
        name: "Chrome (Windows)",
        useragent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.71 Safari/537.36",
        browserIcon: ChromeIcon,
      },
      {
        name: "Firefox (Windows)",
        useragent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0.1",
        browserIcon: Flame,
      },
      {
        name: "Chrome (Linux)",
        useragent:
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.6668.71 Safari/537.36",
        browserIcon: ChromeIcon,
      },
      {
        name: "Firefox (Linux)",
        useragent:
          "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0.1",
        browserIcon: Flame,
      },
    ],
  },
};

interface SetUserAgentProps {
  webContentsId: number;
  onUpdateUserAgent: (userAgent: string) => void;
  onRefresh: () => void;
  currentUserAgent?: string;
  disabled?: boolean;
}

export function SetUserAgent({
  webContentsId,
  onUpdateUserAgent,
  onRefresh,
  currentUserAgent = '',
  disabled = false,
}: SetUserAgentProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<{
    deviceType: string;
    agent: UserAgent;
  } | null>(null);
  const [deletingAgent, setDeletingAgent] = useState<{
    deviceType: string;
    agent: UserAgent;
  } | null>(null);

  const [customUserAgents, setCustomUserAgents] = useState<
    Record<string, UserAgent[]>
  >({});

  useEffect(() => {
    const loadCustomUserAgents = async () => {
      const stored = await getCustomUserAgents();
      setCustomUserAgents(stored);
    };
    void loadCustomUserAgents();
    return window.master.onWorkspace(() => { void loadCustomUserAgents(); }, 'browser');
  }, []);

  const handleSaveCustomUserAgent = async (
    deviceType: string,
    name: string,
    userAgent: string
  ) => {
    const newCustomUserAgents = {
      ...customUserAgents,
      [deviceType]: [
        ...(customUserAgents[deviceType] || []),
        { name, useragent: userAgent },
      ],
    };
    setCustomUserAgents(newCustomUserAgents);
    await saveCustomUserAgents(newCustomUserAgents);
  };

  const combinedUserAgents: Record<string, DeviceType> = Object.entries(
    defaultUserAgents
  ).reduce((acc, [deviceType, { deviceIcon, agents }]) => {
    acc[deviceType] = {
      deviceIcon,
      agents: [...agents, ...(customUserAgents[deviceType] || [])],
    };
    return acc;
  }, {} as Record<string, DeviceType>);

  const handleEditCustomUserAgent = async (
    deviceType: string,
    name: string,
    userAgent: string
  ) => {
    if (editingAgent) {
      const newCustomUserAgents = { ...customUserAgents };
      const agentIndex = newCustomUserAgents[deviceType].findIndex(
        (a) => a.name === editingAgent.agent.name
      );
      if (agentIndex !== -1) {
        newCustomUserAgents[deviceType][agentIndex] = {
          name,
          useragent: userAgent,
        };
        setCustomUserAgents(newCustomUserAgents);
        await saveCustomUserAgents(newCustomUserAgents);
      }
    }
    setIsEditModalOpen(false);
    setEditingAgent(null);
  };

  const handleDeleteCustomUserAgent = async () => {
    if (deletingAgent) {
      const { deviceType, agent } = deletingAgent;
      const newCustomUserAgents = { ...customUserAgents };
      newCustomUserAgents[deviceType] = newCustomUserAgents[deviceType].filter(
        (a) => a.name !== agent.name
      );
      setCustomUserAgents(newCustomUserAgents);
      await saveCustomUserAgents(newCustomUserAgents);
    }
    setIsDeleteModalOpen(false);
    setDeletingAgent(null);
  };

  return (
    <>
      <AddEditUserAgentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveCustomUserAgent}
      />

      <AddEditUserAgentModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingAgent(null);
        }}
        onSave={handleEditCustomUserAgent}
        editingAgent={editingAgent}
      />

      <AlertModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingAgent(null);
        }}
        onConfirm={handleDeleteCustomUserAgent}
        loading={false}
        alertTitle="Delete User Agent"
        alertDescription="Are you sure you want to delete this user agent? This action cannot be undone."
      />
      <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
        <DropdownMenuTrigger asChild>
          <button disabled={disabled} className="browser-identity-button" aria-label="Browser identity and user agents" title="Browser identity">
            <MonitorSmartphone
              className="w-5 h-5 cursor-pointer"
              strokeWidth={1.75}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="w-56 h-[430px] overflow-y-scroll"
          align="end"
          forceMount
        >
          <DropdownMenuLabel className="flex justify-between items-center">
            Browser identity
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add browser identity"
              title="Add browser identity"
              className="text-gray-700 dark:text-gray-300 bg-white hover:bg-gray-200 dark:bg-[#0b1111]/50 hover:dark:bg-[#0b1111] transition duration-500 ease-in-out border border-gray-300 dark:border-0 "
              onClick={() => {
                setIsModalOpen(true);
                setIsDropdownOpen(false);
              }}
            >
              <Plus />
            </Button>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {Object.entries(combinedUserAgents).map(
            ([deviceType, { deviceIcon: DeviceIcon, agents }]) => (
              <DropdownMenuGroup key={deviceType}>
                <DropdownMenuLabel className="font-semibold capitalize flex text-muted-foreground items-center">
                  {deviceType}
                  {DeviceIcon && <DeviceIcon className="w-5 h-5 mr-2" />}
                </DropdownMenuLabel>

                {agents.map((item, index) => (
                  <DropdownMenuItem asChild key={`${deviceType}-${index}`}>
                    <div
                      className={`w-full  justify-start ${
                        currentUserAgent === item.useragent
                          ? "bg-blue-500"
                          : ""
                      }`}
                      onClick={() => {
                        setUserAgent(item.useragent, webContentsId);
                        onUpdateUserAgent(item.useragent);
                        onRefresh();
                      }}
                    >
                      <div className="flex items-center justify-between w-full group">
                        <div className="flex items-center">
                          {item.browserIcon && (
                            <item.browserIcon className="w-4 h-4 mr-1" />
                          )}
                          {item.name}
                        </div>
                        {!defaultUserAgents[deviceType].agents.some(
                          (a) => a.name === item.name
                        ) && (
                          <div className="hidden group-hover:flex items-center h-4">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit browser identity ${item.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsDropdownOpen(false);
                                setEditingAgent({ deviceType, agent: item });
                                setIsEditModalOpen(true);
                              }}
                              className="h-4"
                            >
                              <EditIcon className="hidden  text-gray-700 dark:text-gray-300 group-hover:flex bg-white hover:bg-gray-200 dark:bg-[#0b1111]/50 hover:dark:bg-[#0b1111] p-1 rounded-md  transition duration-500 ease-in-out border border-gray-300 dark:border-0" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete browser identity ${item.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsDropdownOpen(false);
                                setDeletingAgent({ deviceType, agent: item });
                                setIsDeleteModalOpen(true);
                              }}
                              className="h-4"
                            >
                              <Trash className="hidden text-gray-700 dark:text-gray-300  group-hover:flex bg-white hover:bg-gray-200 dark:bg-[#0b1111]/50 hover:dark:bg-[#0b1111] p-1 rounded-md  transition duration-500 ease-in-out border border-gray-300 dark:border-0" />
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </DropdownMenuGroup>
            )
          )}
          <DropdownMenuItem asChild>
            <p
              className="w-full justify-between"
              onClick={() => {
                const defaultUserAgent = "";
                setUserAgent(defaultUserAgent, webContentsId);
                onUpdateUserAgent(defaultUserAgent);
                onRefresh();
              }}
            >
              Reset <RefreshCcwDot className="text-red-500 w-4 h-4" />
            </p>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
