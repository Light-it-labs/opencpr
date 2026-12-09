import { isAxiosError } from "axios";

import { wifiHelperApi } from "@/config/api";
import { WIFI_ERROR_CODES, wifiErrorSchema, wifiNetworksSchema, wifiStatusSchema } from "./schemas";
import type { WifiConnect, WifiErrorCode } from "./types";

/** Listing triggers a fresh scan, which takes the helper several seconds. */
const NETWORKS_TIMEOUT_MS = 20_000;
/** Joining waits for DHCP and the connectivity check before answering. */
const CONNECT_TIMEOUT_MS = 60_000;

export const getWifiStatus = async () => {
  const { data } = await wifiHelperApi.get<unknown>("/wifi/status");

  return wifiStatusSchema.parse(data);
};

export const getWifiNetworks = async () => {
  const { data } = await wifiHelperApi.get<unknown>("/wifi/networks", {
    timeout: NETWORKS_TIMEOUT_MS,
  });

  return wifiNetworksSchema.parse(data).networks;
};

export const connectWifi = async (payload: WifiConnect) => {
  await wifiHelperApi.post("/wifi/connect", payload, { timeout: CONNECT_TIMEOUT_MS });
};

export const getWifiErrorCode = (error: unknown): WifiErrorCode => {
  const body = isAxiosError(error) ? wifiErrorSchema.safeParse(error.response?.data) : null;

  return body?.success ? body.data.error : WIFI_ERROR_CODES.FAILED;
};
