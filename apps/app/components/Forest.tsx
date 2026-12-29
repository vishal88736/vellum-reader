import { Platform, Image, Text, View, Pressable } from "react-native";
import { BookOpenIcon, ArrowRightIcon, UploadIcon } from "./Icons";
import { fontFamilies } from "@akshara/tokens";

export const cream = "#fefaf1";
const sheets = {
  details: [require("../assets/ui/details.png"),1122,1402],
  forest: [require("../assets/ui/forest.png"), 1672, 941],
  stories: [require("../assets/ui/stories.png"), 887, 1774],
  shelf: [require("../assets/ui/shelf.png"), 1774, 887],
} as const;
type Region = readonly [number, number, number, number];
// Source rectangles in the supplied artwork. All controls are rendered separately.
export function Art({
  sheet,
  rect,
  width,
  height,
  label,
}: {
  sheet: keyof typeof sheets;
  rect: Region;
  width: number;
  height?: number;
  label?: string;
}) {
  const [source, w, h] = sheets[sheet],
    [x, y, rw, rh] = rect;
  const sx = width / rw,
    sy = (height ?? rh * sx) / rh;
  return (
    <View
      pointerEvents="none"
      accessible={!!label}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ overflow: "hidden", width, height: rh * sy }}
    >
      <Image
        accessible={false}
        source={source}
        resizeMode="stretch"
        fadeDuration={0}
        style={{ position: "absolute", width: w * sx, height: h * sy, left: -x * sx, top: -y * sy }}
      />
    </View>
  );
}
export const featureArt = [
  [55, 551, 209, 92],
  [334, 551, 209, 92],
  [622, 551, 209, 92],
  [55, 727, 209, 94],
  [334, 727, 219, 98],
  [620, 727, 209, 94],
] as const;
export const storyArt = [
  [26, 1308, 271, 146],
  [315, 1308, 257, 146],
  [590, 1308, 272, 146],
] as const;
export function Logo({ width }: { width: number }) {
  return <Art sheet="forest" rect={[80, 14, 254, 68]} width={width} label="Akshara" />;
}
type BannerProps = { width: number; start: () => void; explore: () => void; upload?: () => void };
function Actions({ width, start, explore, upload, library = false }: BannerProps & { library?: boolean }) {
  const size = Math.min(16, width / (library ? 20 : 22));
  const green = library ? "#006624" : "#244b1a";
  return (
    <View style={{ flexDirection: "row", width, gap: width * 0.035 }}>
      {["Start Reading", upload ? "Upload PDF" : "Explore Books"].map((title, i) => (
        <Pressable
          key={title}
          accessibilityRole="button"
          accessibilityLabel={title}
          onPress={i ? (upload ?? explore) : start}
          style={({ pressed }) => ({
            flex: 1,
            height: Math.min(46, Math.max(38, width * 0.112)),
            borderRadius: 99,
            backgroundColor: i ? "#fffaf0" : green,
            borderWidth: Math.max(1, width / 350),
            borderColor: green,
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            gap: size * 0.4,
            opacity: pressed ? 0.78 : 1,
          })}
        >
          {i === 1 &&
            !library &&
            (upload ? (
              <UploadIcon color={green} size={size * 1.18} />
            ) : (
              <BookOpenIcon color={green} size={size * 1.28} />
            ))}
          <Text style={{ fontSize: size, fontWeight: "600", color: i ? green : "white" }}>{title}</Text>
          {i === 0 && <ArrowRightIcon size={size * 1.15} color="white" />}
        </Pressable>
      ))}
    </View>
  );
}
export function ForestHero(props: BannerProps) {
  const { width } = props,
    s = width / 1672;
  const desktop = width >= 720;
  return (
    <View style={{ alignItems: "center", backgroundColor: cream }}>
      {desktop ? (
        <>
          <View style={{ position: "absolute", left: 0 }}>
            <Art sheet="forest" rect={[0, 98, 510, 409]} width={510 * s} />
          </View>
          <View style={{ position: "absolute", right: 0 }}>
            <Art sheet="forest" rect={[1185, 98, 487, 409]} width={487 * s} />
          </View>
          <View style={{ height: 409 * s, alignItems: "center", paddingTop: Math.max(s * 57, s * 318 - 197) }}>
            <Art sheet="forest" rect={[511, 155, 675, 183]} width={Math.min(455, 675 * s)} label="Akshara" />
            <Tagline size={Math.min(27, 44 * s)} />
            <View style={{ position: "absolute", top: s * 318 }}>
              <Actions {...props} width={Math.min(420, Math.max(302, 620 * s))} />
            </View>
          </View>
        </>
      ) : (
        <>
          <View style={{ paddingTop: 20, alignItems: "center", gap: 10 }}>
            <Art sheet="forest" rect={[511, 155, 675, 183]} width={Math.min(width * 0.7, 304)} label="Akshara" />
            <Tagline size={Math.min(width * 0.052, 23)} />
            <Actions {...props} width={Math.min(width * 0.91, 392)} />
          </View>
          <View style={{ width, height: 210 * s, flexDirection: "row", justifyContent: "space-between" }}>
            <Art sheet="forest" rect={[0, 297, 509, 210]} width={509 * s} />
            <Art sheet="forest" rect={[1155, 297, 517, 210]} width={517 * s} />
          </View>
        </>
      )}
      <Art sheet="forest" rect={[0, 507, 1672, 434]} width={width} />
    </View>
  );
}
function Tagline({ size }: { size: number }) {
  return (
    <Text
      style={{
        color: "#391b0d",
        fontFamily: Platform.select({
          ios: fontFamilies.serif.native,
          android: "serif",
          default: fontFamilies.serif.web,
        }),
        fontSize: size,
        lineHeight: size * 1.35,
      }}
    >
      Where every page feels like home.
    </Text>
  );
}
export function ShelfHero(props: BannerProps) {
  const { width } = props,
    s = width / 1332;
  if (width < 700)
    return (
      <View style={{ alignItems: "center", gap: 6, paddingBottom: 12, borderBottomWidth: 1, borderColor: "#dbd4bf" }}>
        <Logo width={155} />
        <Tagline size={17} />
        <Art sheet="shelf" rect={[1470, 99, 230, 89]} width={210} />
        <Actions {...props} library width={Math.min(width, 360)} />
      </View>
    );
  return (
    <View style={{ flexDirection: "row", overflow: "hidden", borderRadius: 22 }}>
      <Art sheet="shelf" rect={[38, 89, 111, 252]} width={111 * s} />
      <View style={{ alignItems: "center", backgroundColor: "#fdf9ed" }}>
        <Art
          sheet="shelf"
          rect={[149, 89, 452, 163]}
          width={452 * s}
          label="Akshara — Where every page feels like home."
        />
        <Actions {...props} library width={445 * s} />
      </View>
      <Art sheet="shelf" rect={[601, 89, 769, 252]} width={769 * s} />
    </View>
  );
}

const spots={
  empty:[54,23,266,158],
  search:[431,36,227,139],
  marks:[820,20,205,163],
  comic:[384,364,124,112],
  headphones:[32,366,106,103]
} as const;
export function Spot({name,width}:{name:keyof typeof spots;width:number}){
  return <Art sheet="details" rect={spots[name]} width={width}/>;
}
