import { useId } from "react";
import { Circle, ClipPath, Defs, Ellipse, G, Path, Svg } from "react-native-svg";

const GROUND = ["#D7F3E4", "#D6E8FF", "#FFE3D2", "#EDE4FF", "#FFF3C9", "#FFD9E6", "#D9F4F2", "#FFE8D6"];
const SKIN = ["#F8D2C0", "#E7B08A", "#C9844A", "#8D5524", "#F6C7A8", "#A86B45", "#6B3E26", "#FFE0CC"];
const HAIR = ["#4A3428", "#8D5A2B", "#E2B15C", "#2C2420", "#A3452C", "#6B4226", "#C47A3A", "#5C4A3A"];
const SHIRT = ["#F27D93", "#4C8DFF", "#3CB87A", "#F2C14D", "#FF7A59", "#7C6BF2", "#3DB8D6", "#E25B6A"];
const CAP = ["#F2C14D", "#4C8DFF", "#FF7A59", "#3CB87A", "#F27D93", "#7C6BF2"];

function hash(seed: string) {
  let value = 0;
  for (let i = 0; i < seed.length; i += 1) value = (value * 33 + seed.charCodeAt(i)) >>> 0;
  return value;
}

function pick<T>(items: T[], seed: number, shift: number) {
  return items[(seed >>> shift) % items.length];
}

/** Hair that sits behind the head, so the face stays a skin color. */
function HairBack({ style, color }: { style: number; color: string }) {
  if (style === 1 || style === 7) {
    return (
      <Path
        d="M16 40c0-18 8-28 24-28s24 10 24 28c1 16-2 28-6 34-1-14-6-18-18-18s-17 4-18 18c-4-6-6-18-6-34z"
        fill={color}
      />
    );
  }
  if (style === 3) {
    return (
      <Path
        d="M14 42c1-22 10-32 26-32s25 10 26 32l4 36h-12l-2-28c-2-6-8-8-16-8s-14 2-16 8l-2 28H12z"
        fill={color}
      />
    );
  }
  if (style === 5) {
    return (
      <G>
        <Path d="M22 36c1-16 8-24 18-24s17 8 18 24c-4-8-10-12-18-12s-14 4-18 12z" fill={color} />
        <Ellipse cx="63" cy="48" rx="8" ry="18" fill={color} />
        <Circle cx="58" cy="30" r="5" fill={color} />
      </G>
    );
  }
  return <Path d="M22 36c1-16 8-24 18-24s17 8 18 24c-3-8-9-12-18-12s-15 4-18 12z" fill={color} />;
}

/** Fringe only. The bottom edge stays above the eyes. */
function Bangs({ style, color }: { style: number; color: string }) {
  if (style === 6) return null;
  if (style === 4) {
    return (
      <G>
        <Circle cx="27" cy="20" r="7" fill={color} />
        <Circle cx="40" cy="15" r="8" fill={color} />
        <Circle cx="53" cy="20" r="7" fill={color} />
      </G>
    );
  }
  if (style === 2) {
    return (
      <G>
        <Circle cx="40" cy="13" r="7" fill={color} />
        <Path d="M25 27c2-10 8-14 15-14s13 4 15 14c-7-4-23-4-30 0z" fill={color} />
      </G>
    );
  }
  if (style === 5 || style === 7) {
    return <Path d="M24 28c8-14 22-16 34-6-12-2-24 0-34 6z" fill={color} />;
  }
  return <Path d="M25 27c2-12 8-16 15-16s13 4 15 16c-7-5-23-5-30 0z" fill={color} />;
}

function Cap({ color }: { color: string }) {
  return (
    <G>
      <Path d="M24 29c1-14 8-18 16-18s15 4 16 18" fill={color} />
      <Path d="M18 30h44" stroke={color} strokeWidth="5.5" strokeLinecap="round" />
      <Path d="M32 16h10" stroke="rgba(255,255,255,0.7)" strokeWidth="2.2" strokeLinecap="round" />
    </G>
  );
}

/** Flat colorful portrait. Hair never covers the face. */
export function DoodleAvatar({ name, size = 72 }: { name: string; size?: number; selected?: boolean; ring?: string }) {
  const seed = hash(name.trim() || "family");
  const style = seed % 8;
  const skin = pick(SKIN, seed, 4);
  const hair = pick(HAIR, seed, 9);
  const shirt = pick(SHIRT, seed, 14);
  const ground = pick(GROUND, seed, 19);
  const cap = pick(CAP, seed, 23);
  const glasses = style === 7 || (seed >>> 27) % 4 === 0;
  const clipId = `av${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 80 80">
      <Defs>
        <ClipPath id={clipId}>
          <Circle cx="40" cy="40" r="40" />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${clipId})`}>
        <Circle cx="40" cy="40" r="40" fill={ground} />
        <HairBack style={style} color={hair} />
        <Path d="M33 50h14v14c-2 3-12 3-14 0z" fill={skin} />
        <Path d="M6 72c8-18 18-24 34-24s26 6 34 24v16H6z" fill={shirt} />
        <Ellipse cx="40" cy="40" rx="16" ry="18" fill={skin} />
        <Circle cx="23.5" cy="42" r="3.3" fill={skin} />
        <Circle cx="56.5" cy="42" r="3.3" fill={skin} />
        <Bangs style={style} color={hair} />
        {style === 6 ? <Cap color={cap} /> : null}
        <Ellipse cx="29" cy="45" rx="3.1" ry="1.8" fill="#FF8B8B" opacity={0.55} />
        <Ellipse cx="51" cy="45" rx="3.1" ry="1.8" fill="#FF8B8B" opacity={0.55} />
        <Ellipse cx="33" cy="39" rx="3.5" ry="3.9" fill="#FFFFFF" />
        <Ellipse cx="47" cy="39" rx="3.5" ry="3.9" fill="#FFFFFF" />
        <Ellipse cx="33.4" cy="39.4" rx="1.85" ry="2.15" fill="#3A2A22" />
        <Ellipse cx="47.4" cy="39.4" rx="1.85" ry="2.15" fill="#3A2A22" />
        <Circle cx="34.1" cy="38.5" r="0.7" fill="#FFFFFF" />
        <Circle cx="48.1" cy="38.5" r="0.7" fill="#FFFFFF" />
        <Path d="M28.6 33.4c2.2-1.4 4.6-1.3 6.4.2" stroke={hair} strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <Path d="M45 33.6c1.8-1.5 4.2-1.6 6.4 0" stroke={hair} strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <Path d="M32.5 48c2.4 3.2 12.6 3.2 15 0" fill="#F3A3A8" />
        <Path d="M32.8 47.6c2.6 2.6 11.8 2.6 14.4 0" stroke="#8A4A42" strokeWidth="1.15" fill="none" strokeLinecap="round" />
        {glasses ? (
          <G>
            <Circle cx="33" cy="39" r="6.1" fill="none" stroke="#3E4A5A" strokeWidth="1.35" />
            <Circle cx="47" cy="39" r="6.1" fill="none" stroke="#3E4A5A" strokeWidth="1.35" />
            <Path d="M39.1 39h1.8" stroke="#3E4A5A" strokeWidth="1.35" />
          </G>
        ) : null}
      </G>
    </Svg>
  );
}
