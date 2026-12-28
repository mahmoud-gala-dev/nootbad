import React from 'react'

const S = ({ children, size = 20, fill = 'none', stroke = 'currentColor', sw = 1.8, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke}
       strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    {children}
  </svg>
)

export const NotepadIcon = (p) => (
  <S {...p}><path d="M6 3.5h9.5L19 7v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V5a1.5 1.5 0 0 1 1-1.5Z"/><path d="M15 3.5V7h3.5"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4"/></S>
)
export const ScreenIcon = (p) => (
  <S {...p}><rect x="2.5" y="4" width="19" height="12.5" rx="2"/><path d="M9 20h6M12 16.5V20"/><circle cx="12" cy="10.2" r="2.6"/></S>
)
export const MicIcon = (p) => (
  <S {...p}><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M8.5 21h7"/></S>
)
export const ImageIcon = (p) => (
  <S {...p}><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.7" cy="9.6" r="1.6"/><path d="M3.6 17.5 8.9 12l3.4 3.3 2.6-2.4 5.5 5"/></S>
)
export const LinkIcon = (p) => (
  <S {...p}><path d="M10.2 13.8a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1.3 1.3"/><path d="M13.8 10.2a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1.3-1.3"/></S>
)
export const SettingsIcon = (p) => (
  <S {...p}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></S>
)
export const TelegramIcon = (p) => (
  <S {...p}><path d="M21 4.2 2.9 11.1c-.9.3-.9 1.5.1 1.7l4.4 1.1 1.7 5.2c.2.7 1.1.9 1.6.3l2.4-2.6 4.3 3.1c.6.4 1.4.1 1.6-.6L21.9 5.2c.2-.8-.5-1.4-1.2-1Z"/><path d="M7.4 13.9 18.6 6.3l-7.1 7.9"/></S>
)
export const CloseIcon = (p) => (<S {...p} sw={2}><path d="M5 5l14 14M19 5L5 19"/></S>)
export const MinIcon = (p) => (<S {...p} sw={2}><path d="M5 12h14"/></S>)
export const MaxIcon = (p) => (<S {...p} sw={1.6}><rect x="5" y="5" width="14" height="14" rx="1.5"/></S>)
export const RestoreIcon = (p) => (<S {...p} sw={1.6}><rect x="4" y="8" width="12" height="12" rx="1.5"/><path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4H19a1.5 1.5 0 0 1 1.5 1.5V15a1.5 1.5 0 0 1-1.5 1.5h-2.5"/></S>)
export const PlusIcon = (p) => (<S {...p} sw={2}><path d="M12 5v14M5 12h14"/></S>)
export const TrashIcon = (p) => (<S {...p}><path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 12.2A1.6 1.6 0 0 0 8.9 20.8h6.2a1.6 1.6 0 0 0 1.6-1.6L17.5 7"/><path d="M10 11v6M14 11v6"/></S>)
export const SearchIcon = (p) => (<S {...p}><circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.5 15.5 20 20"/></S>)
export const PinIcon = (p) => (<S {...p}><path d="M9 4h6l-.8 5.2 3 3.3H6.8l3-3.3L9 4Z"/><path d="M12 12.5V20"/></S>)
export const DownloadIcon = (p) => (<S {...p}><path d="M12 4v10.5M7.8 10.8 12 15l4.2-4.2"/><path d="M4.5 18.5h15"/></S>)
export const PlayIcon = (p) => (<S {...p}><path d="M8 5.5 18.5 12 8 18.5v-13Z"/></S>)
export const StopIcon = (p) => (<S {...p} fill="currentColor" stroke="none"><rect x="6" y="6" width="12" height="12" rx="2.5"/></S>)
export const PauseIcon = (p) => (<S {...p} fill="currentColor" stroke="none"><rect x="7" y="5.5" width="3.6" height="13" rx="1.3"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.3"/></S>)
export const SunIcon = (p) => (<S {...p}><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/></S>)
export const MoonIcon = (p) => (<S {...p}><path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></S>)
export const CopyIcon = (p) => (<S {...p}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6.5A1.5 1.5 0 0 0 13.5 5h-7A1.5 1.5 0 0 0 5 6.5v7A1.5 1.5 0 0 0 6.5 15H9"/></S>)
export const ExternalIcon = (p) => (<S {...p}><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18.5 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19V7.5A1.5 1.5 0 0 1 5.5 6H10"/></S>)
export const UploadIcon = (p) => (<S {...p}><path d="M12 16V5.5M7.8 9.7 12 5.5l4.2 4.2"/><path d="M4.5 18.5h15"/></S>)
export const TagIcon = (p) => (<S {...p}><path d="M11.6 3.5H20a.5.5 0 0 1 .5.5v8.4a1 1 0 0 1-.3.7l-7.6 7.6a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1 0-1.4l7.1-7.1a1 1 0 0 1 .7-.3Z"/><circle cx="16.3" cy="7.7" r="1.4"/></S>)
export const FilmIcon = (p) => (<S {...p}><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 5v14M16 5v14M3 12h18"/></S>)
export const GridIcon = (p) => (<S {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></S>)
export const CheckIcon = (p) => (<S {...p} sw={2.2}><path d="M5 12.5 9.5 17 19 6.5"/></S>)
export const ClockIcon = (p) => (<S {...p}><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></S>)

export const LockGlyph = (p) => (
  <S {...p}><rect x="4.5" y="10.5" width="15" height="10" rx="2.4"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.3"/></S>
)
export const BackupIcon = (p) => (
  <S {...p}><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/></S>
)

export const PenIcon = (p) => (
  <S {...p}><path d="M4 20l1-4.2L15.4 5.4a2 2 0 0 1 2.8 0l1.4 1.4a2 2 0 0 1 0 2.8L9.2 19 5 20Z"/><path d="M14 7l3 3"/></S>
)

export const SparkIcon = (p) => (
  <S {...p}><path d="M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9Z"/><path d="M18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z"/></S>
)
export const VoiceTextIcon = (p) => (
  <S {...p}><path d="M3 12h2M8 7v10M12 4.5v15M16 8v8M20 11v2" /><path d="M4.5 20.5h15"/></S>
)

export const RefreshIcon = (p) => (
  <S {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5.5V11h-5.5"/></S>
)
export const ArrowUpIcon = (p) => (
  <S {...p}><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></S>
)
export const ArrowDownIcon = (p) => (
  <S {...p}><path d="M12 5v14"/><path d="M6 13l6 6 6-6"/></S>
)

export const WrenchIcon = (p) => (
  <S {...p}><path d="M14.7 6.3a3.7 3.7 0 0 0 5 5l-8.4 8.4a2.4 2.4 0 0 1-3.4 0l-1.6-1.6a2.4 2.4 0 0 1 0-3.4Z"/><path d="M6.5 6.5 4 4"/></S>
)
export const DiffIcon = (p) => (
  <S {...p}><path d="M7 4v12"/><path d="M4 7h6"/><path d="M15 20v-6"/><path d="M12 17h6"/><path d="M7 20h4"/><path d="M13 4h6"/></S>
)
export const CalcIcon = (p) => (
  <S {...p}><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/></S>
)
