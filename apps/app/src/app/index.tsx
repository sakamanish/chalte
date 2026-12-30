import { Screen } from "@chalte/ui";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  return (
    <Screen style={styles.screen} testID="home-screen">
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <View style={[styles.content, isWide && styles.contentWide]}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>CHALTE</Text>
          </View>
          <Text style={[styles.title, isWide && styles.titleWide]}>Chalte</Text>
          <Text style={styles.subtitle}>
            Intercity carpooling across India. The app foundation is ready: Expo Router, shared
            packages and web support.
          </Text>
        </View>
      </SafeAreaView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: "#F5F7F6",
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    maxWidth: 720,
    width: "100%",
    alignSelf: "center",
  },
  contentWide: {
    paddingHorizontal: 48,
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#1F6F5C",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 16,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  title: {
    color: "#10231E",
    fontSize: 40,
    fontWeight: "800",
    marginBottom: 12,
  },
  titleWide: {
    fontSize: 56,
  },
  subtitle: {
    color: "#3D4F49",
    fontSize: 17,
    lineHeight: 26,
    maxWidth: 520,
  },
});
