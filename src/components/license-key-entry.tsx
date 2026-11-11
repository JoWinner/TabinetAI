import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  AlertTriangle,
  ArrowUpRightFromSquareIcon,
  GithubIcon,
  RefreshCwIcon,
  SparklesIcon,
} from "lucide-react";

import { useLicenseKey } from "./license-key-provider";
import { Button } from "./ui/button";
import { openUrl, reloadApp } from "@/data/IPCMessages";

function LicenseKeyEntry() {
  const [errorMessage, setErrorMessage] = useState("");
  const errorMessageLabel = useRef<HTMLLabelElement>(null);
  const licenseKeyRef = useRef<HTMLInputElement>(null);

  const licenseKey = useLicenseKey();
  const navigate = useNavigate();

  const handleReload = async () => {
    await reloadApp();
  };

  const handleActivateLicenseKey = async (
    event: React.MouseEvent<HTMLButtonElement, MouseEvent>
  ) => {
    event.preventDefault();

    if (licenseKeyRef.current) {
      let licenseKeyValue = licenseKeyRef.current.value;

      licenseKeyValue = licenseKeyValue.replace(/\s/g, "");

      if (licenseKeyValue === "") {
        setErrorMessage("License key cannot be empty!");
        return;
      }

      try {
        const response = await licenseKey.handleActivateLicenseKey(
          licenseKeyValue
        );

        if (response.error) {
          setErrorMessage(response.errorMessage);
          return;
        } else {
          navigate("/app");
        }
      } catch (error: unknown) {
        if (error instanceof Error) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage("An unexpected error occurred");
        }
      }
    }
  };
  return (
    <div
      className="leading-normal tracking-normal text-indigo-400  bg-cover bg-fixed"
      style={{ backgroundImage: "url('images/header.png')" }}
    >
      <div className="h-full">
        {/* <!--Nav--> */}
        <div className="w-full container mx-auto">
          <div className="w-full flex items-center justify-between">
            <h1 className="flex items-center text-indigo-100 no-underline hover:no-underline font-bold text-2xl lg:text-4xl">
              Tab
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-fuchsia-400 via-pink-500 to-purple-500">
                aside
              </span>
            </h1>

            <div className="flex text-white w-1/2 justify-end content-center">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  openUrl("https://github.com/JoWinner/tabinet-releases");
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
                  <img
                    src="images/x_logo.svg"
                    alt="X Logo"
                    className="h-6 w-6"
                  />
                </Button>
              </a>
            </div>
          </div>
        </div>

        {/* <!--Main--> */}
        <div className="container pt-4 mx-auto flex flex-wrap flex-col items-center">
          <h1 className="my-4 text-3xl md:text-5xl text-white opacity-75 font-bold leading-tight text-center md:text-left">
            A
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-fuchsia-400 via-pink-500 to-purple-500 mx-2">
              Tabinet
            </span>
            <div className="bg-clip-text">To Tab</div>
            <div className="bg-clip-text">
              All Tabs
              <span className="mx-2 bg-gradient-to-r from-gray-900 to-black bg-clip-text text-transparent">
                Aside
              </span>
            </div>
          </h1>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              openUrl(import.meta.env.VITE_LEMON_SQUEEZY_PRODUCT_URL);
            }}
            className="font-bold text-white text-lg px-2 underline"
          >
            <Button
              className="relative overflow-hidden group bg-gradient-to-r from-gray-900 to-black text-white font-bold py-3 px-6 rounded-lg shadow-lg transform transition-all duration-300 ease-in-out hover:scale-105 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-opacity-50"
              variant="secondary"
            >
              <span className="relative z-10 flex items-center justify-center">
                <SparklesIcon className="mr-2 h-5 w-5 transition-transform duration-300 group-hover:rotate-12" />
                <span className="text-lg">
                  NO SUBSCRIPTION! grab your License for 12Months
                </span>
              </span>
            </Button>
          </a>
        </div>

        <div className="relative flex flex-col justify-center overflow-hidden">
          <div className="flex flex-col items-center h-full w-1/2 mx-auto rounded-md">
            <form className="space-y-4 w-full px-8 pt-6 pb-8  ">
              <div className="mb-4">
                <label className="block text-zinc-300 pt-2 font-medium">
                  <span className="text-base ">
                    Please enter your license key
                  </span>
                </label>
                <input
                  ref={licenseKeyRef}
                  type="text"
                  placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                  className=" w-full h-10 bg-zinc-800 text-slate-200 focus:border-gray-500  outline-none appearance-none border rounded-lg p-3"
                />
              </div>
              <div className="flex flex-row items-center gap-x-4 ">
                {errorMessage !== "" && (
                  <>
                    <span
                      ref={errorMessageLabel}
                      className="text-lg text-orange-300 display-none flex flex-row items-center"
                    >
                      <AlertTriangle size={22} color="orange" /> {errorMessage}
                    </span>
                    <br />
                  </>
                )}
                <div className="flex flex-row flex-wrap items-center">
                  <h3 className="text-white text-lg">
                    Don't have License key?
                  </h3>

                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      openUrl(import.meta.env.VITE_LEMON_SQUEEZY_PRODUCT_URL);
                    }}
                    className="font-bold text-white text-lg px-2 underline"
                  >
                    <span className=" flex flex-row flex-wrap items-center">
                      Get here
                      <ArrowUpRightFromSquareIcon size={22} color="white" />
                    </span>
                  </a>
                </div>
              </div>

              <div className="flex flex-row gap-2 justify-center">
                <Button
                  className="bg-zinc-800 text-white text-md font-normal py-2 px-4 rounded-lg"
                  variant="secondary"
                  onClick={handleActivateLicenseKey}
                >
                  Activate license
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-white"
                  onClick={handleReload}
                >
                  <RefreshCwIcon className="w-7 h-7" />
                </Button>
              </div>
            </form>
          </div>
        </div>

        <div className="container mx-auto flex flex-wrap flex-col items-center">
          <div className="w-full xl:w-3/5 p-8 overflow-hidden">
            <img
              className="mx-auto w-full md:w-4/5 transform -rotate-6 transition hover:scale-105 duration-700 ease-in-out hover:rotate-6"
              src="images/tabs-screenshot.jpg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default LicenseKeyEntry;
