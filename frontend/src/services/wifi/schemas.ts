import { z } from "zod";

export const WIFI_CONNECTIVITY = {
  FULL: "full",
  PORTAL: "portal",
  LIMITED: "limited",
  NONE: "none",
  UNKNOWN: "unknown",
} as const;

export const WIFI_ERROR_CODES = {
  WRONG_PASSWORD: "wrong_password",
  NOT_FOUND: "not_found",
  NO_DEVICE: "no_device",
  FAILED: "failed",
} as const;

export const wifiStatusSchema = z.object({
  device: z.string().nullable(),
  ssid: z.string().nullable(),
  connectivity: z.enum(Object.values(WIFI_CONNECTIVITY)),
});

export const wifiNetworkSchema = z.object({
  ssid: z.string(),
  signal: z.number().min(0).max(100),
  secure: z.boolean(),
  inUse: z.boolean(),
});

export const wifiNetworksSchema = z.object({
  networks: z.array(wifiNetworkSchema),
});

export const wifiConnectSchema = z.object({
  ssid: z.string().min(1),
  password: z.string().nullable(),
});

export const wifiErrorSchema = z.object({
  error: z.enum(Object.values(WIFI_ERROR_CODES)),
  message: z.string(),
});
