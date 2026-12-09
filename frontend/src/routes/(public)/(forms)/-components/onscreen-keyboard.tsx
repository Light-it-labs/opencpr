import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, type ButtonProps } from "@/components/ui";

const PAGE = {
  LETTERS: "letters",
  NUMBERS: "numbers",
  SYMBOLS: "symbols",
} as const;

type Page = (typeof PAGE)[keyof typeof PAGE];

const SHIFT = {
  OFF: "off",
  ONCE: "once",
  LOCK: "lock",
} as const;

type Shift = (typeof SHIFT)[keyof typeof SHIFT];

const DOUBLE_TAP_MS = 400;

const KEY_WIDTH = {
  SINGLE: "flex-1",
  BOTTOM_SYMBOL: "flex-[1.4]",
  SIDE: "flex-[1.5]",
  PAGE_SWITCH: "flex-[2.5]",
  SPACE: "flex-[7.5]",
} as const;

type KeyWidth = (typeof KEY_WIDTH)[keyof typeof KEY_WIDTH];

const INDENT_WIDTH = {
  HALF: "flex-[0.5]",
  SIDE: "flex-[1.5]",
} as const;

type IndentWidth = (typeof INDENT_WIDTH)[keyof typeof INDENT_WIDTH];

type PageLayout = {
  top: string;
  middle: string;
  middleIndent: IndentWidth | null;
  bottom: string;
  bottomWidth: KeyWidth;
};

const PAGE_LAYOUT: Record<Page, PageLayout> = {
  [PAGE.LETTERS]: {
    top: "qwertyuiop",
    middle: "asdfghjkl",
    middleIndent: INDENT_WIDTH.HALF,
    bottom: "zxcvbnm",
    bottomWidth: KEY_WIDTH.SINGLE,
  },
  [PAGE.NUMBERS]: {
    top: "1234567890",
    middle: '-/:;()$&@"',
    middleIndent: null,
    bottom: ".,?!'",
    bottomWidth: KEY_WIDTH.BOTTOM_SYMBOL,
  },
  [PAGE.SYMBOLS]: {
    top: "[]{}#%^*+=",
    middle: "_\\|~<>`",
    middleIndent: INDENT_WIDTH.SIDE,
    bottom: ".,?!'",
    bottomWidth: KEY_WIDTH.BOTTOM_SYMBOL,
  },
};

type KeyProps = {
  isFunction?: boolean;
  width?: KeyWidth;
} & Omit<ButtonProps, "className" | "size" | "variant">;

const Key = ({ isFunction = false, width = KEY_WIDTH.SINGLE, ...props }: KeyProps) => {
  return (
    <Button
      className={`h-full min-w-0 rounded-xl px-0 py-0 shadow-sm active:bg-accent aria-pressed:bg-foreground aria-pressed:text-primary-foreground ${isFunction ? "bg-muted" : "bg-card"} ${width}`}
      size="2xl"
      variant="ghost"
      {...props}
    />
  );
};

const Indent = ({ width }: { width: IndentWidth }) => {
  return <span className={width} aria-hidden />;
};

type OnscreenKeyboardProps = {
  disabled?: boolean;
  onBackspace: () => void;
  onType: (character: string) => void;
};

export const OnscreenKeyboard = ({ disabled, onBackspace, onType }: OnscreenKeyboardProps) => {
  const { t } = useTranslation();
  const [page, setPage] = useState<Page>(PAGE.LETTERS);
  const [shift, setShift] = useState<Shift>(SHIFT.OFF);
  const lastShiftTap = useRef(0);

  const { bottom, bottomWidth, middle, middleIndent, top } = PAGE_LAYOUT[page];
  const isUpper = shift !== SHIFT.OFF && page === PAGE.LETTERS;

  const type = (character: string) => {
    onType(isUpper ? character.toUpperCase() : character);
    if (shift === SHIFT.ONCE) {
      setShift(SHIFT.OFF);
    }
  };

  const pressShift = () => {
    const now = Date.now();
    const isDoubleTap = now - lastShiftTap.current < DOUBLE_TAP_MS;
    lastShiftTap.current = now;
    if (shift === SHIFT.OFF) {
      setShift(SHIFT.ONCE);
    } else if (shift === SHIFT.ONCE && isDoubleTap) {
      setShift(SHIFT.LOCK);
    } else {
      setShift(SHIFT.OFF);
    }
  };

  const characterKeys = (characters: string, width: KeyWidth = KEY_WIDTH.SINGLE) => {
    return [...characters].map((character) => {
      return (
        <Key
          disabled={disabled}
          key={character}
          onClick={() => {
            type(character);
          }}
          width={width}
        >
          {isUpper ? character.toUpperCase() : character}
        </Key>
      );
    });
  };

  return (
    <div
      aria-label={t("setup.wifi.keyboard.label")}
      className="flex size-full flex-col gap-3"
      onPointerDown={(event) => {
        event.preventDefault();
      }}
      role="group"
    >
      <div className="flex flex-1 gap-3">{characterKeys(top)}</div>

      <div className="flex flex-1 gap-3">
        {middleIndent ? <Indent width={middleIndent} /> : null}
        {characterKeys(middle)}
        {middleIndent ? <Indent width={middleIndent} /> : null}
      </div>

      <div className="flex flex-1 gap-3">
        {page === PAGE.LETTERS ? (
          <Key
            aria-label={t("setup.wifi.keyboard.shift")}
            aria-pressed={shift !== SHIFT.OFF}
            disabled={disabled}
            onClick={pressShift}
            width={KEY_WIDTH.SIDE}
            isFunction
          >
            {shift === SHIFT.LOCK ? "⇪" : "⇧"}
          </Key>
        ) : (
          <Key
            disabled={disabled}
            onClick={() => {
              setPage(page === PAGE.NUMBERS ? PAGE.SYMBOLS : PAGE.NUMBERS);
            }}
            width={KEY_WIDTH.SIDE}
            isFunction
          >
            {page === PAGE.NUMBERS
              ? t("setup.wifi.keyboard.symbols")
              : t("setup.wifi.keyboard.numbers")}
          </Key>
        )}
        {characterKeys(bottom, bottomWidth)}
        <Key
          aria-label={t("setup.wifi.keyboard.backspace")}
          disabled={disabled}
          onClick={onBackspace}
          width={KEY_WIDTH.SIDE}
          isFunction
        >
          ⌫
        </Key>
      </div>

      <div className="flex flex-1 gap-3">
        <Key
          disabled={disabled}
          onClick={() => {
            setPage(page === PAGE.LETTERS ? PAGE.NUMBERS : PAGE.LETTERS);
          }}
          width={KEY_WIDTH.PAGE_SWITCH}
          isFunction
        >
          {page === PAGE.LETTERS
            ? t("setup.wifi.keyboard.numbers")
            : t("setup.wifi.keyboard.letters")}
        </Key>
        <Key
          disabled={disabled}
          onClick={() => {
            type(" ");
          }}
          width={KEY_WIDTH.SPACE}
        >
          {t("setup.wifi.keyboard.space")}
        </Key>
      </div>
    </div>
  );
};
