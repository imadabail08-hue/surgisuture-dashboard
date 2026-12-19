import type { ReactNode } from "react";

function icon(shape: ReactNode) {
  return function Icon({ size = 16 }: { size?: number }) {
    return (
      <svg aria-hidden="true" focusable="false" className="ui-icon" width={size} height={size}
        viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
        strokeLinecap="round" strokeLinejoin="round">
        {shape}
      </svg>
    );
  };
}

export const SettingsIcon = icon(<>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.86 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>);

export const WorkflowIcon = icon(<>
    <rect x="3" y="3" width="6" height="6" rx="1.5" />
    <rect x="15" y="3" width="6" height="6" rx="1.5" />
    <rect x="9" y="15" width="6" height="6" rx="1.5" />
    <path d="M6 9v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9" />
    <path d="M12 13v2" />
  </>);

export const EyeIcon = icon(<>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </>);

export const PulseIcon = icon(<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />);

export const CameraIcon = icon(<>
    <path d="M23 7l-7 5 7 5V7z" />
    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
  </>);

export const DecisionIcon = icon(<>
    <path d="M9 11l3 3L22 4" />
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </>);

export const ShieldIcon = icon(<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />);

export const FilePdfIcon = icon(<>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </>);

export const GraduationCapIcon = icon(<path d="m2 9 10-5 10 5-10 5Z M6 11v5q6 5 12 0v-5 M22 9v7" />);

export const AlertTriangleIcon = icon(<path d="m11 3-9 16q-.6 1.5 1.5 1.5h17q2 0 1.2-1.5l-9-16q-.8-1.4-1.7 0Z M12 8v5m0 3v.5" />);

export const SearchZoomIcon = icon(<path d="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z M15.5 15.5 21 21" />);

export const VolumeOnIcon = icon(<path d="M3 9h4l5-4v14l-5-4H3Z M16 8q4 4 0 8m3-11q7 7 0 14" />);

export const VolumeOffIcon = icon(<path d="M3 9h4l5-4v14l-5-4H3Z M16 9l5 6m0-6-5 6" />);

export const CloseIcon = icon(<path d="m6 6 12 12M18 6 6 18" />);

export const PlayIcon = icon(<path d="m7 4 13 8-13 8Z" />);

export const PauseIcon = icon(<path d="M8 5v14M16 5v14" />);

export const StopOctagonIcon = icon(<path d="m8 2 8 0 6 6v8l-6 6H8l-6-6V8Z M9 9h6v6H9Z" />);

export const RefreshIcon = icon(<path d="M20 9a8 8 0 1 0 0 7M20 3v6h-6" />);

export const CheckCircleIcon = icon(<path d="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z m-15 0 3.5 3.5 6.5-7" />);

export const SlidersIcon = icon(<path d="M4 6h5m5 0h6M4 12h10m5 0h1M4 18h2m5 0h9M10 3v6m5 0v6m-8 0v6" />);

export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);

export const MinusIcon = icon(<path d="M5 12h14" />);

export const ChevronRightIcon = icon(<path d="m9 5 7 7-7 7" />);

export const DownloadIcon = icon(<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />);

export const LinkIcon = icon(<path d="M14 3h7v7m0-7L10 14M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />);

export const ExpandIcon = icon(<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6" />);

export const CollapseIcon = icon(<path d="M9 3v6H3m12-6v6h6m0 6h-6v6m-6 0v-6H3" />);

export const CircleIcon = icon(<path d="M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z" />);

export const ArrowRightIcon = icon(<path d="M3 12h18m-7-7 7 7-7 7" />);

export const SwapIcon = icon(<path d="M3 8h17l-4-4M21 16H4l4 4" />);
