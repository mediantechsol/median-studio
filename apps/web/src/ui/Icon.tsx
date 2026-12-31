import type { ReactElement } from "react";
/** Line icons, drawn on a 24px grid at 1.75 stroke. No emoji anywhere in the UI. */
export type IconName =
  | "projects"
  | "layers"
  | "settings"
  | "plus"
  | "upload"
  | "check"
  | "alert"
  | "back"
  | "forward"
  | "film"
  | "mic"
  | "image"
  | "play"
  | "trash"
  | "close"
  | "file"
  | "clock"
  | "spark";

const PATHS: Record<IconName, string> = {
  projects: "M4 7a2 2 0 0 1 2-2h3l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z",
  layers: "M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
  settings: "M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M8 14v6",
  plus: "M12 5v14M5 12h14",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  check: "M4 12.5 9.5 18 20 6.5",
  alert: "M12 8v5m0 3.5v.5M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z",
  back: "M15 5l-7 7 7 7",
  forward: "M9 5l7 7-7 7",
  film: "M4 5h16v14H4zM4 9h3M4 15h3M17 9h3M17 15h3M9 5v14M15 5v14",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v3",
  image: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5",
  play: "M8 5.5v13l11-6.5-11-6.5Z",
  trash: "M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12M11 11v4M13 11v4",
  close: "M6 6l12 12M18 6 6 18",
  file: "M6 3h7l5 5v13H6zM13 3v5h5",
  clock: "M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm0 4v4l3 2",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8",
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
