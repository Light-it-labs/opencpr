import type { z } from "zod";

import type {
  WIFI_ERROR_CODES,
  wifiConnectSchema,
  wifiNetworkSchema,
  wifiStatusSchema,
} from "./schemas";

export type WifiStatus = z.infer<typeof wifiStatusSchema>;
export type WifiNetwork = z.infer<typeof wifiNetworkSchema>;
export type WifiConnect = z.infer<typeof wifiConnectSchema>;
export type WifiErrorCode = (typeof WIFI_ERROR_CODES)[keyof typeof WIFI_ERROR_CODES];
