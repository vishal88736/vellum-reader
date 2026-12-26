import Svg, { Circle, Line, Path, Polyline, Rect } from "react-native-svg";

interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function LibraryIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 19.5V5a1.5 1.5 0 0 1 1.5-1.5H9v16H5.5A1.5 1.5 0 0 0 4 21" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M9 3.5h5v16H9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="m14.8 4.8 4.1 14.3 2.4-.7-4.1-14.3-2.4.7Z" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function BookOpenIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v17h7.5a2.5 2.5 0 0 1 2.5 2V5.5Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

export function HeadphonesIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 15v-3a8 8 0 1 1 16 0v3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Rect x={3} y={14} width={4.5} height={6.5} rx={2} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={16.5} y={14} width={4.5} height={6.5} rx={2} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function BookmarkIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v17l-6-4-6 4V4Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

export function UploadIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 15V4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline points="7.5,8.5 12,4 16.5,8.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M4 15.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ArrowLeftIcon({ size = 20, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={19} y1={12} x2={5} y2={12} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline points="11,6 5,12 11,18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function EyeIcon({ size = 18, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function CloseIcon({ size = 18, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={6} y1={6} x2={18} y2={18} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1={18} y1={6} x2={6} y2={18} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ExpandIcon({ size = 16, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="15,4 20,4 20,9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="9,20 4,20 4,15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1={20} y1={4} x2={14} y2={10} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1={4} y1={20} x2={10} y2={14} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function PanelLeftIcon({ size = 18, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={4} width={18} height={16} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
      <Line x1={9} y1={4} x2={9} y2={20} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function SparkleIcon({ size = 16, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3c.5 4.6 3.9 8.5 9 9-5.1.5-8.5 4.4-9 9-.5-4.6-3.9-8.5-9-9 5.1-.5 8.5-4.4 9-9Z" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </Svg>
  );
}

export function GlobeIcon({ size = 16, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      <Line x1={3.5} y1={12} x2={20.5} y2={12} stroke={color} strokeWidth={strokeWidth} />
      <Path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function PlayIcon({ size = 18, color = "#FFFDF9" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7 5.5v13l11-6.5L7 5.5Z" fill={color} />
    </Svg>
  );
}

export function PauseIcon({ size = 18, color = "#FFFDF9" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={6.5} y={5} width={4} height={14} rx={1.2} fill={color} />
      <Rect x={13.5} y={5} width={4} height={14} rx={1.2} fill={color} />
    </Svg>
  );
}

export function SearchIcon({ size = 19, color = "#1A1916", strokeWidth = 1.9 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={6.8} stroke={color} strokeWidth={strokeWidth} />
      <Line x1={16.2} y1={16.2} x2={20.5} y2={20.5} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function PlusIcon({ size = 16, color = "#1D4D4F", strokeWidth = 2.1 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={12} y1={5} x2={12} y2={19} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1={5} y1={12} x2={19} y2={12} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ChevronRightIcon({ size = 16, color = "#6B665E", strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="9,6 15,12 9,18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ChevronDownIcon({ size = 14, color = "#1A1916", strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="6,9.5 12,15.5 18,9.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ArrowRightIcon({ size = 15, color = "#FFFDF9", strokeWidth = 2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={5} y1={12} x2={19} y2={12} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline points="13,6 19,12 13,18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function MoreHorizontalIcon({ size = 18, color = "#1A1916" }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={6} cy={12} r={1.6} fill={color} />
      <Circle cx={12} cy={12} r={1.6} fill={color} />
      <Circle cx={18} cy={12} r={1.6} fill={color} />
    </Svg>
  );
}

export function ComicPanelsIcon({ size = 19, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={4} width={7.5} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={13} y={4} width={7.5} height={16} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={3.5} y={13} width={7.5} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function QuoteIcon({ size = 18, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7.5 11.5C6.1 11.5 5 10.4 5 9c0-2.6 2.1-4.8 4.8-5l.4 1.8C8.6 6.2 7.8 7 7.6 8h1.1c1.1 0 2 .9 2 2v1.5c0 1.4-1.1 2.5-2.5 2.5H7.5zM16.5 11.5c-1.4 0-2.5-1.1-2.5-2.5 0-2.6 2.1-4.8 4.8-5l.4 1.8c-1.6.4-2.4 1.2-2.6 2.2h1.1c1.1 0 2 .9 2 2v1.5c0 1.4-1.1 2.5-2.5 2.5h-.7z" fill={color} opacity={strokeWidth > 1.9 ? 1 : 0.9} transform="translate(0 3)" />
    </Svg>
  );
}

export function CalendarIcon({ size = 19, color = "#1A1916", strokeWidth = 1.8 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={5} width={17} height={15.5} rx={3} stroke={color} strokeWidth={strokeWidth} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} stroke={color} strokeWidth={strokeWidth} />
      <Line x1={8.5} y1={3} x2={8.5} y2={6.8} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1={15.5} y1={3} x2={15.5} y2={6.8} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}
