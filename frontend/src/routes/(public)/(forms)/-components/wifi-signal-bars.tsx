import { useTranslation } from "react-i18next";

const BAR_HEIGHTS = ["h-1.75", "h-3", "h-4.5", "h-6"] as const;
const SIGNAL_PER_BAR = 25;

type WifiSignalBarsProps = {
  signal: number;
};

export const WifiSignalBars = ({ signal }: WifiSignalBarsProps) => {
  const { t } = useTranslation();
  const level = Math.min(BAR_HEIGHTS.length, 1 + Math.floor(signal / SIGNAL_PER_BAR));

  return (
    <span
      aria-label={t("setup.wifi.signal", { signal })}
      className="flex h-6 shrink-0 items-end gap-0.5"
      role="img"
    >
      {BAR_HEIGHTS.map((height, index) => {
        return (
          <span
            className={`w-1.5 rounded-sm bg-current ${height} ${index < level ? "" : "opacity-25"}`}
            key={height}
          />
        );
      })}
    </span>
  );
};
