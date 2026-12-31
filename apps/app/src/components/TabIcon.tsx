import { StyleSheet, View } from "react-native";

import { colors } from "@/theme";

export type TabIconName = "home" | "search" | "publish" | "activity" | "profile";

interface TabIconProps {
  name: TabIconName;
  color: string;
  size?: number;
  focused?: boolean;
}

const BASE_SIZE = 24;
const CUTOUT = colors.surface;

export function TabIcon({ name, color, size = BASE_SIZE, focused = false }: TabIconProps) {
  const scale = size / BASE_SIZE;
  return (
    <View
      style={[styles.canvas, { width: size, height: size }]}
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.artboard, { transform: [{ scale }] }]}>
        {name === "home" ? <HomeGlyph color={color} focused={focused} /> : null}
        {name === "search" ? <SearchGlyph color={color} focused={focused} /> : null}
        {name === "publish" ? <PublishGlyph color={color} focused={focused} /> : null}
        {name === "activity" ? <ActivityGlyph color={color} focused={focused} /> : null}
        {name === "profile" ? <ProfileGlyph color={color} focused={focused} /> : null}
      </View>
    </View>
  );
}

function HomeGlyph({ color, focused }: { color: string; focused: boolean }) {
  return (
    <>
      <View
        style={[
          styles.homeBody,
          focused
            ? { backgroundColor: color }
            : { borderColor: color, borderLeftWidth: 2, borderRightWidth: 2, borderBottomWidth: 2 },
        ]}
      />
      <View style={[styles.homeRoof, { borderBottomColor: color }]} />
      <View style={[styles.homeDoor, { backgroundColor: CUTOUT }]} />
    </>
  );
}

function SearchGlyph({ color, focused }: { color: string; focused: boolean }) {
  return (
    <>
      <View
        style={[styles.searchLens, { borderColor: color }, focused && { backgroundColor: color }]}
      />
      <View style={[styles.searchHandle, { backgroundColor: color }]} />
    </>
  );
}

function PublishGlyph({ color, focused }: { color: string; focused: boolean }) {
  const markColor = focused ? CUTOUT : color;
  return (
    <>
      <View
        style={[styles.publishFrame, { borderColor: color }, focused && { backgroundColor: color }]}
      />
      <View style={[styles.publishBarH, { backgroundColor: markColor }]} />
      <View style={[styles.publishBarV, { backgroundColor: markColor }]} />
    </>
  );
}

function ActivityGlyph({ color, focused }: { color: string; focused: boolean }) {
  const handColor = focused ? CUTOUT : color;
  return (
    <>
      <View
        style={[styles.clockFace, { borderColor: color }, focused && { backgroundColor: color }]}
      />
      <View style={[styles.clockMinute, { backgroundColor: handColor }]} />
      <View style={[styles.clockHour, { backgroundColor: handColor }]} />
    </>
  );
}

function ProfileGlyph({ color, focused }: { color: string; focused: boolean }) {
  return (
    <>
      <View
        style={[
          styles.profileHead,
          focused ? { backgroundColor: color } : { borderColor: color, borderWidth: 2 },
        ]}
      />
      <View
        style={[
          styles.profileBody,
          focused ? { backgroundColor: color } : { borderColor: color, borderWidth: 2 },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  canvas: {
    alignItems: "center",
    justifyContent: "center",
  },
  artboard: {
    width: BASE_SIZE,
    height: BASE_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  homeBody: {
    position: "absolute",
    top: 11,
    left: 4,
    width: 16,
    height: 10,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  homeRoof: {
    position: "absolute",
    top: 2,
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderBottomWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  homeDoor: {
    position: "absolute",
    bottom: 0,
    left: 10,
    width: 4,
    height: 6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  searchLens: {
    position: "absolute",
    top: 3,
    left: 3,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2.4,
  },
  searchHandle: {
    position: "absolute",
    top: 15.4,
    left: 15.6,
    width: 2.6,
    height: 7,
    borderRadius: 2,
    transform: [{ rotate: "-45deg" }],
  },
  publishFrame: {
    position: "absolute",
    top: 3,
    left: 3,
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 2.2,
  },
  publishBarH: {
    position: "absolute",
    top: 10.9,
    left: 7,
    width: 10,
    height: 2.2,
    borderRadius: 2,
  },
  publishBarV: {
    position: "absolute",
    top: 7,
    left: 10.9,
    width: 2.2,
    height: 10,
    borderRadius: 2,
  },
  clockFace: {
    position: "absolute",
    top: 3,
    left: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2.2,
  },
  clockMinute: {
    position: "absolute",
    top: 11,
    left: 13,
    width: 5,
    height: 2.2,
    borderRadius: 2,
  },
  clockHour: {
    position: "absolute",
    top: 7,
    left: 10.9,
    width: 2.2,
    height: 6,
    borderRadius: 2,
  },
  profileHead: {
    position: "absolute",
    top: 3,
    left: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  profileBody: {
    position: "absolute",
    top: 13,
    left: 4,
    width: 16,
    height: 8.5,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
});
