import { type ReactNode } from 'react';

type IconProps = {
  readonly size: number;
  readonly children: ReactNode;
};

function StrokeIcon({ size, children }: IconProps): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function SignOutIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l-5-5 5-5" />
      <path d="M5 12h11" />
    </StrokeIcon>
  );
}

export function LoaderIcon(): ReactNode {
  return (
    <StrokeIcon size={24}>
      <path d="M12 3a9 9 0 1 0 9 9" />
    </StrokeIcon>
  );
}

export function CalendarIcon(): ReactNode {
  return (
    <StrokeIcon size={20}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </StrokeIcon>
  );
}

export function BoltIcon(): ReactNode {
  return (
    <StrokeIcon size={20}>
      <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />
    </StrokeIcon>
  );
}

export function ResetIcon(): ReactNode {
  return (
    <StrokeIcon size={20}>
      <path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5" />
      <path d="M4 4v4.5h4.5" />
    </StrokeIcon>
  );
}

export function CloseIcon(): ReactNode {
  return (
    <StrokeIcon size={20}>
      <path d="M6 6l12 12M18 6L6 18" />
    </StrokeIcon>
  );
}

export function PencilIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </StrokeIcon>
  );
}

export function EllipsisIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </StrokeIcon>
  );
}

export function PlusIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M12 5v14M5 12h14" />
    </StrokeIcon>
  );
}

export function TrashIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
      <path d="M9 7V4h6v3" />
    </StrokeIcon>
  );
}

export function UnlinkIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 0 1 4 8" />
      <path d="M8 12h4" />
      <path d="M2 2l20 20" />
    </StrokeIcon>
  );
}

export function FolderIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
    </StrokeIcon>
  );
}

export function WalletIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <rect x="3" y="6" width="18" height="14" rx="2" />
      <path d="M16 13h2M3 10h18M6 6V4h11v2" />
    </StrokeIcon>
  );
}

export function ReceiptIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </StrokeIcon>
  );
}

export function PieIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <path d="M12 3a9 9 0 1 0 9 9h-9z" />
      <path d="M15 3.5a9 9 0 0 1 5.5 5.5H15z" />
    </StrokeIcon>
  );
}

export function RisingLineIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </StrokeIcon>
  );
}

export function FallingLineIcon({ size }: { readonly size: 14 | 16 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <path d="m3 7 6 6 4-4 8 8" />
      <path d="M15 17h6v-6" />
    </StrokeIcon>
  );
}

export function SparkleIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M10 4l1.8 4.7L16.5 10.5l-4.7 1.8L10 17l-1.8-4.7L3.5 10.5l4.7-1.8z" />
      <path d="M18 15v5M15.5 17.5h5" />
    </StrokeIcon>
  );
}

export function GripIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <circle cx="9" cy="6" r="1" />
      <circle cx="15" cy="6" r="1" />
      <circle cx="9" cy="12" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="9" cy="18" r="1" />
      <circle cx="15" cy="18" r="1" />
    </StrokeIcon>
  );
}

export function HelpIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.3" />
      <path d="M12 17h.01" />
    </StrokeIcon>
  );
}

export function ArchiveBoxIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" />
    </StrokeIcon>
  );
}

export function AnchorIcon(): ReactNode {
  return (
    <StrokeIcon size={14}>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v14M8 11h8M4 13a8 8 0 0 0 16 0" />
    </StrokeIcon>
  );
}

export function ChevronIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M9 6l6 6-6 6" />
    </StrokeIcon>
  );
}

export function ArrowUpIcon(): ReactNode {
  return (
    <StrokeIcon size={14}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </StrokeIcon>
  );
}

export function ArrowDownIcon(): ReactNode {
  return (
    <StrokeIcon size={14}>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </StrokeIcon>
  );
}

export function SearchIcon({ size }: { readonly size: 16 | 18 }): ReactNode {
  return (
    <StrokeIcon size={size}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </StrokeIcon>
  );
}

export function SquarePenIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5" />
      <path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" />
    </StrokeIcon>
  );
}

export function StatementIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </StrokeIcon>
  );
}

export function BarsLineIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M6 20v-6M12 20v-8M18 20v-7" />
      <path d="M4 5l5 4 6-5 5 4" />
    </StrokeIcon>
  );
}

export function ScaleIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M12 4v16M8 20h8M5 7h14" />
      <path d="M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z" />
    </StrokeIcon>
  );
}

export function AxisLineIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M4 4v16h16" />
      <path d="M8 9l4 5 3-5 5 4" />
    </StrokeIcon>
  );
}

export function BudgetIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </StrokeIcon>
  );
}

export function ChatIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z" />
    </StrokeIcon>
  );
}

export function EnvelopeIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </StrokeIcon>
  );
}

export function GearIcon(): ReactNode {
  return (
    <StrokeIcon size={18}>
      <path d="M10 5.3L10.5 2.6L13.5 2.6L14 5.3L15.3 5.8L17.6 4.3L19.7 6.4L18.2 8.7L18.7 10L21.4 10.5L21.4 13.5L18.7 14L18.2 15.3L19.7 17.6L17.6 19.7L15.3 18.2L14 18.7L13.5 21.4L10.5 21.4L10 18.7L8.7 18.2L6.4 19.7L4.3 17.6L5.8 15.3L5.3 14L2.6 13.5L2.6 10.5L5.3 10L5.8 8.7L4.3 6.4L6.4 4.3L8.7 5.8z" />
      <circle cx="12" cy="12" r="3" />
    </StrokeIcon>
  );
}

export function MenuIcon(): ReactNode {
  return (
    <StrokeIcon size={20}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </StrokeIcon>
  );
}

export function GlobeIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z" />
    </StrokeIcon>
  );
}

export function CheckIcon(): ReactNode {
  return (
    <StrokeIcon size={16}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </StrokeIcon>
  );
}

export function GoogleMark(): ReactNode {
  return (
    <svg width={18} height={18} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      <path
        className="fill-google-red"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        className="fill-google-blue"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        className="fill-google-yellow"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        className="fill-google-green"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GitHubMark(): ReactNode {
  return (
    <svg width={20} height={20} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}
