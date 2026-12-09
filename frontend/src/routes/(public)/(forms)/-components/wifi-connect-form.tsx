import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";

import { Button, Icons, Input } from "@/components/ui";
import { getWifiErrorCode, useConnectWifi, type WifiNetwork } from "@/services/wifi";
import { SIZE } from "@/types/styles";
import { OnscreenKeyboard } from "./onscreen-keyboard";

const createConnectFormSchema = (secure: boolean) => {
  return z.object({
    password: secure ? z.string().min(1) : z.string(),
  });
};

type ConnectFormData = z.infer<ReturnType<typeof createConnectFormSchema>>;

type WifiConnectFormProps = {
  network: WifiNetwork;
  onCancel: () => void;
  onConnected: () => void;
};

export const WifiConnectForm = ({ network, onCancel, onConnected }: WifiConnectFormProps) => {
  const { t } = useTranslation();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const connect = useConnectWifi({
    onSuccess: () => {
      toast.success(t("setup.wifi.connected", { ssid: network.ssid }));
      onConnected();
    },
  });

  const {
    formState: { isValid },
    getValues,
    handleSubmit,
    register,
    setValue,
  } = useForm<ConnectFormData>({
    resolver: zodResolver(createConnectFormSchema(network.secure)),
    defaultValues: { password: "" },
    mode: "onChange",
  });

  const setPassword = (password: string) => {
    setValue("password", password, { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit = ({ password }: ConnectFormData) => {
    connect.mutate({ ssid: network.ssid, password: network.secure ? password : null });
  };

  const errorMessage = connect.isError ? (
    <p className="text-sm text-destructive" role="alert">
      {t(`setup.wifi.errors.${getWifiErrorCode(connect.error)}`)}
    </p>
  ) : null;

  const submitLabel = connect.isPending ? t("setup.wifi.connecting") : t("setup.wifi.connect");

  return (
    <div
      aria-labelledby="wifi-password-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-background text-foreground"
      role="dialog"
    >
      <form
        className="mx-auto flex h-1/2 w-full max-w-4xl flex-col justify-center gap-6 px-10"
        onSubmit={handleSubmit(onSubmit)}
      >
        <h2 className="text-3xl font-bold" id="wifi-password-title">
          {t("setup.wifi.passwordTitle", { ssid: network.ssid })}
        </h2>

        <div className="flex gap-3">
          <Input
            aria-label={t("setup.wifi.password")}
            autoCapitalize="off"
            autoComplete="off"
            className="text-2xl"
            containerClassName="flex-1"
            inputMode="none"
            placeholder={t("setup.wifi.password")}
            size={SIZE.X_LARGE}
            spellCheck={false}
            type={isPasswordVisible ? "text" : "password"}
            autoFocus
            {...register("password")}
          />
          <Button
            aria-pressed={isPasswordVisible}
            onClick={() => {
              setIsPasswordVisible(!isPasswordVisible);
            }}
            size="xl"
            variant="outline"
          >
            {isPasswordVisible ? <Icons.EyeOff /> : <Icons.Eye />}
            {isPasswordVisible ? t("setup.wifi.hidePassword") : t("setup.wifi.showPassword")}
          </Button>
        </div>

        {errorMessage}

        <div className="flex justify-end gap-3">
          <Button disabled={connect.isPending} onClick={onCancel} size="xl" variant="outline">
            {t("setup.wifi.cancel")}
          </Button>
          <Button disabled={!isValid} isLoading={connect.isPending} size="xl" type="submit">
            {submitLabel}
          </Button>
        </div>
      </form>

      <div className="h-1/2 w-full border-t border-border p-4">
        <OnscreenKeyboard
          disabled={connect.isPending}
          onBackspace={() => {
            setPassword(getValues("password").slice(0, -1));
          }}
          onType={(character) => {
            setPassword(getValues("password") + character);
          }}
        />
      </div>
    </div>
  );
};
