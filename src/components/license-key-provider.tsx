import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";

import { getLicenseKey, setLicenseKey } from "@/data/IPCMessages";

import {
  LemonAPIResponse,
  LemonAPIResponseValidateKey,
} from "@/types/lemonSqueezy";

const LicenseKeyContext = createContext({} as LicenseKeyProviderValue);

// eslint-disable-next-line react-refresh/only-export-components
export function useLicenseKey() {
  return useContext<LicenseKeyProviderValue>(LicenseKeyContext);
}

export interface LicenseKeyProviderProps {
  children: string | JSX.Element | JSX.Element[] | React.ReactNode;
}

export interface apiMessage {
  success: boolean;
  error: boolean;
  errorMessage: string;
}

export interface LicenseKeyProviderValue {
  checkIfLicenseKeyIsActivated: () => Promise<apiMessage>;
  handleActivateLicenseKey: (licenseKey: string) => Promise<apiMessage>;
  isOnline: boolean;
}

export const LicenseKeyProvider = ({ children }: LicenseKeyProviderProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const { toast } = useToast();
  const toastRef = useRef<{ id: string; dismiss: () => void } | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOnline) {
      console.log("no internet");
      if (!toastRef.current) {
        const {id, dismiss} = toast({
          title: "No Internet Connection!",
          description: "Please check your internet connection. Or press Ctrl+R to reload.",
          variant: "destructive",
          duration: Infinity,
        });
        toastRef.current = {id, dismiss};
      }
    } else if (toastRef.current) {
      toastRef.current.dismiss();
      toastRef.current = null;
    }
  }, [isOnline, toast]);

  const checkIfLicenseKeyIsActivated =
    useCallback(async (): Promise<apiMessage> => {
      if (!isOnline) {
        return {
          error: true,
          success: false,
          errorMessage: "No internet connection.",
        };
      }

      const licenseKey = await getLicenseKey();

      if (!licenseKey) {
        return {
          error: true,
          success: false,
          errorMessage: "No license key found.",
        };
      }

      // console.log("License key: " + licenseKey);

      try {
        const response = await fetch(
          import.meta.env.VITE_LEMON_SQUEEZY_VALIDATE_URL,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ license_key: licenseKey }),
          }
        );

        const data: LemonAPIResponseValidateKey = await response.json();
        setLoading(false);

        if (data.error) {
          console.log(data.error);
          return {
            error: true,
            success: false,
            errorMessage: data.error,
          };
        }

        // console.log(data);

        if (data.valid && data.license_key.status !== "inactive") {
          setLicenseKey(data.license_key.key);
          return {
            error: false,
            success: true,
            errorMessage: "",
          };
        } else {
          return {
            error: true,
            success: false,
            errorMessage:
              "License key is no longer valid or has been deactivated.",
          };
        }
      } catch (error) {
        return {
          error: true,
          success: false,
          errorMessage:
            error instanceof Error
              ? error.message
              : "An unexpected error occurred",
        };
      }
    }, [isOnline]);

  const handleActivateLicenseKey = async (
    licenseKey: string
  ): Promise<apiMessage> => {
    if (!isOnline) {
      return {
        error: true,
        success: false,
        errorMessage: "No internet connection.",
      };
    }

    if (licenseKey === "") {
      return {
        error: true,
        success: false,
        errorMessage: "Please enter a valid license key.",
      };
    }

    try {
      const response = await fetch(
        import.meta.env.VITE_LEMON_SQUEEZY_ACTIVATE_URL,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            license_key: licenseKey,
            instance_name: import.meta.env
              .VITE_LEMON_SQUEEZY_PRODUCT_INSTANCE_NAME,
          }),
        }
      );
      const data: LemonAPIResponse = await response.json();

      if (data.error) {
        setLicenseKey("");
        return {
          error: true,
          success: false,
          errorMessage: data.error,
        };
      }

      // console.log(data);

      setLicenseKey(data.license_key.key);

      if (data.activated) {
        return {
          error: false,
          success: true,
          errorMessage: "",
        };
      } else {
        return {
          error: true,
          success: false,
          errorMessage: "Failed to activate license key.",
        };
      }
    } catch (error) {
      return {
        error: true,
        success: false,
        errorMessage:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred",
      };
    }
  };

  useEffect(() => {
    // console.log("Provider checking if license key is activated...");

    const call = async () => {
      const response = await checkIfLicenseKeyIsActivated();

      if (response.error) {
        console.log(response.errorMessage);
        navigate("/");
      } else {
        navigate("/app");
      }
    };
    if (isOnline && location.pathname === '/license') {
      call();
    }
  }, [checkIfLicenseKeyIsActivated, navigate, isOnline, location.pathname]);

  const value = {
    checkIfLicenseKeyIsActivated,
    handleActivateLicenseKey,
    isOnline,
  };

  return (
    <>
      <LicenseKeyContext.Provider value={value}>
        {children}
      </LicenseKeyContext.Provider>
    </>
  );
};
