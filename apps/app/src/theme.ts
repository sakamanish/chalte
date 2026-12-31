export const colors = {
  background: "#FFF9F3",
  surface: "#FFFFFF",
  surfaceMuted: "#FFF4EA",
  ink: "#172B4D",
  inkSoft: "#33486B",
  muted: "#5A6B85",
  border: "#E8EDF2",
  borderStrong: "#C3CEDC",
  primary: "#FF6B35",
  primaryPressed: "#E2571F",
  primarySoft: "#FFEDE4",
  // Darker orange for text and icons on light surfaces (4.96:1 on #FFF9F3).
  primaryText: "#C2410C",
  onPrimary: "#172B4D",
  accent: "#172B4D",
  accentSoft: "#E8EDF2",
  error: "#B3261E",
  errorSoft: "#FBEAE8",
  success: "#16A085",
  successText: "#0B6B5C",
  successSoft: "#E3F5F1",
  warning: "#8A5A12",
  warningSoft: "#FCF2DE",
  white: "#FFFFFF",
  overlay: "rgba(23, 43, 77, 0.06)",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};

export const shadows = {
  card: {
    shadowColor: "#172B4D",
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  button: {
    shadowColor: "#FF6B35",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
};

export const typography = {
  eyebrow: {
    fontSize: 12,
    fontWeight: "700" as const,
    letterSpacing: 1.6,
    color: colors.primaryText,
    textTransform: "uppercase" as const,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800" as const,
    color: colors.ink,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 23,
    color: colors.inkSoft,
  },
  label: {
    fontSize: 13,
    fontWeight: "700" as const,
    color: colors.ink,
    letterSpacing: 0.2,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
  },
};
