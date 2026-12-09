import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, Icons, Label } from "@/components/ui";
import {
  useWifiNetworks,
  useWifiStatus,
  WIFI_CONNECTIVITY,
  type WifiStatus,
} from "@/services/wifi";
import { WifiNetworksModal } from "./wifi-networks-modal";
import { WifiSignalBars } from "./wifi-signal-bars";

const useStatusMessage = ({ connectivity, ssid }: WifiStatus) => {
  const { t } = useTranslation();

  if (!ssid) {
    return t("setup.wifi.status.disconnected");
  }
  if (connectivity === WIFI_CONNECTIVITY.PORTAL) {
    return t("setup.wifi.status.portal");
  }
  if (connectivity === WIFI_CONNECTIVITY.UNKNOWN) {
    return t("setup.wifi.status.unknown");
  }

  return t("setup.wifi.status.noInternet");
};

const WifiStatusLine = ({ status }: { status: WifiStatus }) => {
  const message = useStatusMessage(status);

  return (
    <p className="flex items-center gap-2 text-base">
      <Icons.WifiOff />
      {message}
    </p>
  );
};

export const WifiSection = () => {
  const { t } = useTranslation();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const status = useWifiStatus();
  const hasDevice = !!status.data?.device;
  const networks = useWifiNetworks({ enabled: hasDevice });

  if (status.isPending) {
    return <p className="text-sm text-muted-foreground">{t("setup.wifi.checking")}</p>;
  }

  if (status.isError || !hasDevice) {
    return <p className="text-sm text-muted-foreground">{t("setup.wifi.unavailable")}</p>;
  }

  const { connectivity, ssid } = status.data;
  const isOnline = connectivity === WIFI_CONNECTIVITY.FULL;
  const currentNetwork = networks.data?.find((network) => {
    return network.ssid === ssid;
  });

  const openModal = () => {
    setIsModalOpen(true);
  };

  return (
    <section className="flex w-full flex-col gap-4">
      <Label>{t("setup.wifi.label")}</Label>

      {ssid ? (
        <div className="flex items-center justify-between gap-4">
          <span className="flex min-w-0 items-center gap-3 text-lg">
            {currentNetwork ? <WifiSignalBars signal={currentNetwork.signal} /> : null}
            <span className="truncate">{ssid}</span>
            {isOnline ? (
              <span className="flex shrink-0 items-center gap-1.5 text-base text-primary">
                <Icons.Check />
                {t("setup.wifi.inUse")}
              </span>
            ) : null}
          </span>
          <Button className="shrink-0" onClick={openModal} size="lg" variant="outline">
            {t("setup.wifi.change")}
          </Button>
        </div>
      ) : null}

      {isOnline ? null : <WifiStatusLine status={status.data} />}

      {ssid ? null : (
        <Button onClick={openModal} size="lg" variant="outline">
          <Icons.Wifi />
          {t("setup.wifi.choose")}
        </Button>
      )}

      {isModalOpen ? (
        <WifiNetworksModal
          onClose={() => {
            setIsModalOpen(false);
          }}
        />
      ) : null}
    </section>
  );
};
