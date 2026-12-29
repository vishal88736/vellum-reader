import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { colors } from "@akshara/tokens";
import { CloseIcon } from "../Icons";
import { sansFont } from "../StorybookArt";

/** Local demonstration of R(t) = exp(-t/S) from the sample paper. */
export function RetentionDemo({ night, close }: { night: boolean; close: () => void }) {
  const [day, setDay] = useState(2);
  const [stability, setStability] = useState(4);
  const accent = night ? "#a6dba4" : colors.forest;
  const ink = night ? colors.nightInk : colors.ink;
  const retention = (d: number) => Math.round(100 * Math.exp(-d / stability));
  return (
    <View
      style={{
        borderRadius: 15,
        padding: 16,
        gap: 14,
        borderWidth: 1,
        borderColor: accent,
        backgroundColor: night ? colors.nightSurface : colors.surface,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: accent, fontSize: 18, fontFamily: sansFont, fontWeight: "700" }}>Memory over time</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close simulation" onPress={close} hitSlop={10}>
          <CloseIcon color={ink} />
        </Pressable>
      </View>
      <Text style={{ color: ink }}>
        Change memory stability (S), then select a day to see how much the model predicts you’ll remember.
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {[2, 4, 8].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityState={{ selected: n === stability }}
            onPress={() => setStability(n)}
            style={{
              flex: 1,
              backgroundColor: n === stability ? colors.forest : colors.sageWash,
              borderRadius: 20,
              paddingVertical: 10,
            }}
          >
            <Text style={{ textAlign: "center", color: n === stability ? "white" : colors.forest, fontWeight: "600" }}>
              {n} days
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", height: 140, gap: 6 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={`Day ${i}, ${retention(i)}%`}
            accessibilityState={{ selected: i === day }}
            onPress={() => setDay(i)}
            style={{ flex: 1, justifyContent: "flex-end", gap: 6 }}
          >
            <View
              style={{ height: retention(i), backgroundColor: i === day ? colors.gold : accent, borderRadius: 5 }}
            />
            <Text style={{ textAlign: "center", color: ink }}>{i}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ textAlign: "center", color: ink, fontWeight: "700" }}>
        Day {day} · {retention(day)}% retained
      </Text>
    </View>
  );
}
