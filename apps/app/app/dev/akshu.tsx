import { useState } from "react";
import { AKSHU_STATES, AkshuMascot, type AkshuState } from "@akshara/akshu";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import Slider from "@react-native-community/slider";
import { Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";

const SIZE_CHECKS = [32, 64, 128, 200] as const;
const SPEAKING_PRESETS = [0, 0.35, 0.68, 1] as const;

const STATE_DESCRIPTIONS: Record<AkshuState, string> = {
  idle: "Friendly wave + 2 gold sparkles",
  reading: "Gold round glasses + terracotta mini-book",
  thinking: "Slight tilt + hand on chin + अ / ? bubble",
  shocked: "Airborne jump + concentric eyes + comic burst",
  speaking: "Headphones + 3 acoustic wave arcs",
  celebrating: "Mid-air jump + ^ ^ eyes + star + confetti",
};

const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export default function AkshuDebugScreen() {
  const [selectedState, setSelectedState] = useState<AkshuState>("speaking");
  const [speakingLevel, setSpeakingLevel] = useState<number>(0.72);
  const [animated, setAnimated] = useState<boolean>(true);
  const [nightBackdrop, setNightBackdrop] = useState<boolean>(false);

  const stageBg = nightBackdrop ? colors.nightSurface : colors.surface;
  const stageBorder = nightBackdrop ? "#3A3832" : colors.ink;
  const stageText = nightBackdrop ? colors.nightInk : colors.ink;
  const stageSub = nightBackdrop ? "#A8A295" : colors.mutedInk;

  return (
    <ScrollView
      className="flex-1 bg-parchment"
      contentContainerStyle={{ padding: 20, paddingBottom: 48, alignItems: "center" }}
    >
      <View className="w-full max-w-4xl gap-6">
        {/* Header */}
        <View className="gap-1">
          <Text
            className="text-terracotta uppercase"
            style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.1 }}
          >
            /dev/akshu · QA Workbench
          </Text>
          <Text
            className="text-ink"
            style={{ fontFamily: serifFont, fontSize: 30, fontWeight: "700", lineHeight: 36 }}
          >
            Akshu Mascot v2.0
          </Text>
          <Text
            className="text-mutedInk"
            style={{
              fontFamily: serifFont,
              fontSize: 16,
              lineHeight: Math.round(16 * lineHeights.indic),
            }}
          >
            Inspect all 6 expression states, scrub speakingLevel (0–1), and verify outline legibility
            at 32px, 64px, 128px, and 200px.
          </Text>
        </View>

        {/* Controls Card */}
        <View
          className="rounded-2xl bg-cardBg p-5 gap-4"
          style={{ borderWidth: 1, borderColor: "#DFD6C5" }}
        >
          <View className="flex-row flex-wrap items-center justify-between gap-4">
            <View className="flex-row items-center gap-3">
              <Text
                className="text-ink"
                style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700" }}
              >
                Animated
              </Text>
              <Switch
                value={animated}
                onValueChange={setAnimated}
                trackColor={{ false: "#C8C0B2", true: colors.teal }}
                thumbColor={colors.surface}
                accessibilityLabel="Toggle Akshu animations"
              />
            </View>

            <View className="flex-row items-center gap-3">
              <Text
                className="text-ink"
                style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700" }}
              >
                Reader Night Stage
              </Text>
              <Switch
                value={nightBackdrop}
                onValueChange={setNightBackdrop}
                trackColor={{ false: "#C8C0B2", true: colors.tealDark }}
                thumbColor={colors.surface}
                accessibilityLabel="Toggle reader night backdrop"
              />
            </View>
          </View>

          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <Text
                className="text-ink"
                style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700" }}
              >
                speakingLevel
              </Text>
              <Text
                className="text-teal"
                style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700" }}
              >
                {speakingLevel.toFixed(2)}
              </Text>
            </View>

            <Slider
              minimumValue={0}
              maximumValue={1}
              step={0.01}
              value={speakingLevel}
              onValueChange={setSpeakingLevel}
              minimumTrackTintColor={colors.terracotta}
              maximumTrackTintColor="#CFC6B5"
              thumbTintColor={colors.teal}
              accessibilityLabel="Speaking level slider"
              style={{ width: "100%", height: 36 }}
            />

            <View className="flex-row flex-wrap gap-2">
              {SPEAKING_PRESETS.map((preset) => {
                const active = Math.abs(speakingLevel - preset) < 0.015;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setSpeakingLevel(preset)}
                    className="rounded-full px-3 py-1"
                    style={{
                      backgroundColor: active ? colors.teal : colors.surface,
                      borderWidth: 1,
                      borderColor: active ? colors.teal : "#CFC6B5",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 12,
                        fontWeight: "600",
                        color: active ? colors.surface : colors.ink,
                      }}
                    >
                      {preset.toFixed(2)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* All 6 States Grid */}
        <View className="gap-3">
          <Text
            className="text-ink"
            style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", letterSpacing: 0.9 }}
          >
            ALL 6 v2.0 STATES (TAP TO SELECT FOR SIZE CHECK)
          </Text>

          <View className="flex-row flex-wrap gap-3">
            {AKSHU_STATES.map((state) => {
              const isSelected = state === selectedState;
              return (
                <Pressable
                  key={state}
                  onPress={() => setSelectedState(state)}
                  className="rounded-2xl p-4 items-center gap-2"
                  style={{
                    backgroundColor: stageBg,
                    borderWidth: isSelected ? 2.5 : 1.5,
                    borderColor: isSelected ? colors.terracotta : stageBorder,
                    flexBasis: "31%",
                    flexGrow: 1,
                    minWidth: 220,
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Select ${state} state`}
                >
                  <AkshuMascot
                    state={state}
                    size={120}
                    animated={animated}
                    speakingLevel={speakingLevel}
                  />
                  <View className="items-center gap-0.5">
                    <View className="flex-row items-center gap-2">
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 13,
                          fontWeight: "700",
                          color: stageText,
                        }}
                      >
                        {state}
                      </Text>
                      {isSelected && (
                        <View className="rounded-full bg-terracotta px-2 py-0.5">
                          <Text
                            className="text-surface"
                            style={{ fontFamily: sansFont, fontSize: 9, fontWeight: "700" }}
                          >
                            ACTIVE
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 11,
                        color: stageSub,
                        textAlign: "center",
                      }}
                    >
                      {STATE_DESCRIPTIONS[state]}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Size Checks: 32, 64, 128, 200 */}
        <View className="gap-3">
          <Text
            className="text-ink"
            style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", letterSpacing: 0.9 }}
          >
            SIZE CHECKS — {selectedState.toUpperCase()} ({SIZE_CHECKS.map((s) => `${s}px`).join(" · ")})
          </Text>

          <View
            className="rounded-2xl p-6 flex-row flex-wrap items-end justify-around gap-6"
            style={{
              backgroundColor: stageBg,
              borderWidth: 1.5,
              borderColor: stageBorder,
            }}
          >
            {SIZE_CHECKS.map((sz) => (
              <View key={sz} className="items-center gap-3">
                <View
                  className="items-center justify-center rounded-xl"
                  style={{
                    padding: 6,
                    borderWidth: 1,
                    borderStyle: "dashed",
                    borderColor: nightBackdrop ? "#4B483F" : "#C9C0B0",
                  }}
                >
                  <AkshuMascot
                    state={selectedState}
                    size={sz}
                    animated={animated}
                    speakingLevel={speakingLevel}
                  />
                </View>
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 12,
                    fontWeight: "700",
                    color: stageText,
                  }}
                >
                  {sz}px
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Palette sanity strip */}
        <View className="gap-3">
          <Text
            className="text-ink"
            style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", letterSpacing: 0.9 }}
          >
            LOCKED EDITORIAL TOKENS (@akshara/tokens)
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {(Object.entries(colors) as Array<[string, string]>).map(([name, hex]) => (
              <View
                key={name}
                className="flex-row items-center gap-2 rounded-xl bg-surface px-2.5 py-2"
                style={{ borderWidth: 1, borderColor: "#DFD6C5" }}
              >
                <View
                  className="rounded-md"
                  style={{
                    width: 20,
                    height: 20,
                    backgroundColor: hex,
                    borderWidth: 1,
                    borderColor: "rgba(26,25,22,0.22)",
                  }}
                />
                <View>
                  <Text
                    className="text-ink"
                    style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700" }}
                  >
                    {name}
                  </Text>
                  <Text className="text-mutedInk" style={{ fontFamily: sansFont, fontSize: 10 }}>
                    {hex}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
