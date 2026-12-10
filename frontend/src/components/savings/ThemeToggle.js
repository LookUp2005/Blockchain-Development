"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "savings-theme";
const THEMES = ["system", "light", "dark"];
const listeners = new Set();

function readTheme() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return THEMES.includes(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function subscribe(listener) {
  listeners.add(listener);
  // Keep other open tabs in sync
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function setTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage blocked (private mode etc.): the choice just won't persist
  }
  listeners.forEach((listener) => listener());
}

// "system" | "light" | "dark". The server always renders "system",
// which already matches the OS theme through CSS, so there is no flash.
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system");
  return [theme, setTheme];
}

// Small line icons (24px grid, drawn with currentColor)
function Icon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const MonitorIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M8 20h8M12 16v4" />
  </Icon>
);

const SunIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </Icon>
);

const MoonIcon = () => (
  <Icon>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </Icon>
);

const OPTIONS = [
  { value: "system", label: "System theme", Icon: MonitorIcon },
  { value: "light", label: "Light theme", Icon: SunIcon },
  { value: "dark", label: "Dark theme", Icon: MoonIcon },
];

export default function ThemeToggle({ theme, onChange }) {
  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="inline-flex rounded-full bg-gray-200/70 p-0.5 dark:bg-gray-800"
    >
      {OPTIONS.map(({ value, label, Icon: OptionIcon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => onChange(value)}
            className={`rounded-full p-1.5 transition ${
              active
                ? "bg-white text-gray-900 shadow-sm dark:bg-gray-600 dark:text-white"
                : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
            }`}
          >
            <OptionIcon />
          </button>
        );
      })}
    </div>
  );
}
