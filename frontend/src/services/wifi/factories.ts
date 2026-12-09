import { createQueryKeys } from "@lukemorales/query-key-factory";

import { connectWifi, getWifiNetworks, getWifiStatus } from "./api";

export const queries = createQueryKeys("wifi", {
  status: () => {
    return {
      queryKey: ["status"],
      queryFn: getWifiStatus,
    };
  },
  networks: () => {
    return {
      queryKey: ["networks"],
      queryFn: getWifiNetworks,
    };
  },
});

export const mutations = {
  connect: connectWifi,
};
