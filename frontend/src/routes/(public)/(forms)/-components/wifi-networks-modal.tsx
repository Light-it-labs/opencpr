import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button, Icons } from "@/components/ui";
import {
  getWifiErrorCode,
  useConnectWifi,
  useWifiNetworks,
  useWifiStatus,
  type WifiNetwork,
} from "@/services/wifi";
import { WifiConnectForm } from "./wifi-connect-form";
import { WifiSignalBars } from "./wifi-signal-bars";

type WifiNetworksModalProps = {
  onClose: () => void;
};

export const WifiNetworksModal = ({ onClose }: WifiNetworksModalProps) => {
  const { t } = useTranslation();
  const [selectedNetwork, setSelectedNetwork] = useState<WifiNetwork | null>(null);

  const status = useWifiStatus();
  const networks = useWifiNetworks();
  const connectOpen = useConnectWifi({
    onSuccess: (_, { ssid }) => {
      toast.success(t("setup.wifi.connected", { ssid }));
      onClose();
    },
  });

  const refresh = () => {
    setSelectedNetwork(null);
    connectOpen.reset();
    void status.refetch();
    void networks.refetch();
  };

  const selectNetwork = (network: WifiNetwork) => {
    if (network.secure) {
      setSelectedNetwork(network);

      return;
    }

    connectOpen.mutate({ ssid: network.ssid, password: null });
  };

  return (
    <div
      aria-labelledby="wifi-networks-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-background text-foreground"
      role="dialog"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-6 px-10 py-12">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-3xl font-bold" id="wifi-networks-title">
            {t("setup.wifi.networksTitle")}
          </h2>

          <div className="flex gap-3">
            <Button isLoading={networks.isFetching} onClick={refresh} size="xl" variant="outline">
              {networks.isFetching ? null : <Icons.RefreshCw />}
              {t("setup.wifi.refresh")}
            </Button>
            <Button onClick={onClose} size="xl" variant="outline">
              <Icons.X />
              {t("setup.wifi.close")}
            </Button>
          </div>
        </div>

        {connectOpen.isError ? (
          <p className="text-base text-destructive" role="alert">
            {t(`setup.wifi.errors.${getWifiErrorCode(connectOpen.error)}`)}
          </p>
        ) : null}

        {networks.isPending ? (
          <p className="text-lg text-muted-foreground">{t("setup.wifi.scanning")}</p>
        ) : null}

        {networks.isError ? (
          <p className="text-lg text-destructive">{t("setup.wifi.scanError")}</p>
        ) : null}

        {networks.data?.length === 0 ? (
          <p className="text-lg text-muted-foreground">{t("setup.wifi.empty")}</p>
        ) : null}

        {networks.data?.length ? (
          <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
            {networks.data.map((network) => {
              const isConnecting =
                connectOpen.isPending && connectOpen.variables.ssid === network.ssid;

              return (
                <li key={network.ssid}>
                  <Button
                    aria-current={network.inUse}
                    className="min-h-18 w-full justify-between gap-5 px-7 aria-[current=true]:border-2 aria-[current=true]:border-primary"
                    disabled={connectOpen.isPending ? !isConnecting : false}
                    isLoading={isConnecting}
                    onClick={() => {
                      selectNetwork(network);
                    }}
                    size="xl"
                    variant="outline"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-4">
                      <WifiSignalBars signal={network.signal} />
                      <span className="truncate">{network.ssid}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-4 text-muted-foreground">
                      {network.inUse ? (
                        <span className="flex items-center gap-1.5 text-lg text-primary">
                          <Icons.Check />
                          {t("setup.wifi.inUse")}
                        </span>
                      ) : null}
                      {network.secure ? <Icons.Lock /> : null}
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {selectedNetwork ? (
        <WifiConnectForm
          key={selectedNetwork.ssid}
          network={selectedNetwork}
          onCancel={() => {
            setSelectedNetwork(null);
          }}
          onConnected={onClose}
        />
      ) : null}
    </div>
  );
};
