import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { UseMutationProps, UseQueryProps } from "../types";
import { mutations, queries } from "./factories";

export const useWifiStatus = (props?: UseQueryProps<typeof queries.status>) => {
  return useQuery({
    ...queries.status(),
    retry: false,
    ...props,
  });
};

export const useWifiNetworks = (props?: UseQueryProps<typeof queries.networks>) => {
  return useQuery({
    ...queries.networks(),
    retry: false,
    ...props,
  });
};

export const useConnectWifi = (props?: UseMutationProps<typeof mutations.connect>) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: mutations.connect,
    ...props,
    onSettled: async (...args) => {
      await queryClient.invalidateQueries({ queryKey: queries._def });
      await props?.onSettled?.(...args);
    },
  });
};
