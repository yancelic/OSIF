---
version: 2.0
name: osif-sorbet-velvet
description: >-
  Soft, luminous mood-app and daily companion visual language built around five
  anchored hues: Frozen Water (#D0FEF5), Blush Pop (#FAB2EA), Night Bordeaux
  (#4A051C), Tropical Mint (#52FFB8), and Dark Raspberry (#830A48). Pillowy
  surfaces, organic radii, tinted velvet shadows, and soft rounded Quicksand +
  Nunito typography replace rigid editorial rules.

colors:
  frozen-water: "#D0FEF5"
  blush-pop: "#FAB2EA"
  night-bordeaux: "#4A051C"
  tropical-mint: "#52FFB8"
  dark-raspberry: "#830A48"

  light:
    primary: "#830A48"
    canvas: "#F4FDFB"
    canvasAlt: "#FDF4FB"
    surface: "#FFFFFF"
    surfaceSoft: "#E5FCF6"
    surfaceBlush: "#FCE7F7"
    surfaceMint: "#D0FEF5"
    surfaceAccent: "#830A48"
    ink: "#4A051C"
    muted: "#7C4B60"
    faint: "#9E7386"
    hairline: "rgba(74, 5, 28, 0.08)"
    borderSoft: "rgba(131, 10, 72, 0.14)"
    blush: "#FAB2EA"
    mint: "#52FFB8"
    onAccent: "#FFFFFF"
    onMint: "#4A051C"
    onBlush: "#4A051C"

  dark:
    primary: "#FAB2EA"
    canvas: "#26030F"
    canvasAlt: "#350516"
    surface: "#4A051C"
    surfaceSoft: "#5C0A28"
    surfaceBlush: "rgba(250, 178, 234, 0.16)"
    surfaceMint: "rgba(82, 255, 184, 0.16)"
    surfaceAccent: "#830A48"
    ink: "#F0FFFC"
    muted: "#E9B9DE"
    faint: "#B6809D"
    hairline: "rgba(208, 254, 245, 0.12)"
    borderSoft: "rgba(250, 178, 234, 0.22)"
    blush: "#FAB2EA"
    mint: "#52FFB8"
    onAccent: "#4A051C"
    onMint: "#4A051C"
    onBlush: "#4A051C"

typography:
  display-xl:
    fontFamily: "Quicksand_700Bold"
    fontSize: 36px
    lineHeight: 42px
    letterSpacing: -0.6px
  display-lg:
    fontFamily: "Quicksand_600SemiBold"
    fontSize: 28px
    lineHeight: 34px
    letterSpacing: -0.4px
  title:
    fontFamily: "Quicksand_600SemiBold"
    fontSize: 20px
    lineHeight: 26px
    letterSpacing: -0.2px
  body:
    fontFamily: "Nunito_400Regular"
    fontSize: 15px
    lineHeight: 23px
  caption:
    fontFamily: "Nunito_500Medium"
    fontSize: 13px
    lineHeight: 19px
  section-label:
    fontFamily: "Nunito_600SemiBold"
    fontSize: 13px
    lineHeight: 18px
    letterSpacing: 0.1px

spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 22px
  xl: 30px
  xxl: 48px

radius:
  xs: 10px
  sm: 14px
  md: 18px
  lg: 22px
  xl: 28px
  pill: 999px

components:
  heroCard:
    background: "#830A48"
    radius: 28px
    padding: 20px
    accentFill: "#52FFB8"
  cloudCard:
    radius: 22px
    padding: 15px
    borderWidth: 1px
  floatingDock:
    radius: 28px
    padding: 6px
    activeTabPillRadius: 22px
  pillInput:
    radius: 18px
    paddingHorizontal: 16px
    paddingVertical: 13px
  primaryButton:
    radius: 999px
    paddingVertical: 16px
---

# OSIF — "Sorbet & Velvet" Design System

## Design Philosophy
OSIF transforms birthday and gift tracking from a rigid utility checklist into a warm, soothing, mood-app / daily-companion experience. Every screen balances airy pastel serenity with velvety berry richness so opening the app feels calm, celebratory, and unmistakable.

## Ambient Pastel Backdrop (`SoftAura`)
Screens open beneath a gentle atmospheric top glow built from oversized translucent orbs of **Frozen Water (`#D0FEF5`)**, **Blush Pop (`#FAB2EA`)**, and **Tropical Mint (`#52FFB8`)** in Light ("Mint & Blush") mode, and velvety **Dark Raspberry (`#830A48`)**, **Blush Pop**, and **Tropical Mint** whispers in Dark ("Night Bordeaux") mode.

## One Memorable Focal Point
The Dashboard features one bold velvety **Dark Raspberry (`#830A48`)** spotlight card showcasing gift readiness with a **Tropical Mint (`#52FFB8`)** pill progress track, celebratory percentage badge, and an interactive frosted "Next up" preview row. Surrounding cards remain quiet, luminous, and pillowy.

## Urgency Color Coding & Mood Squircles
Countdown badges and status indicators use consistent semantic softness:
- **Today / Ready (`0` days or gift ready):** **Tropical Mint (`#52FFB8`)** fill with **Night Bordeaux (`#4A051C`)** ink.
- **Imminent (`1–7` days) / Searching:** Soft **Blush Pop** tint (`#FCE7F7` light / translucent `#FAB2EA` dark) with **Dark Raspberry (`#830A48`)** or **Blush Pop (`#FAB2EA`)** ink.
- **Upcoming (`>7` days):** **Frozen Water (`#D0FEF5`)** tint with **Night Bordeaux (`#4A051C`)** or **Frozen Water** ink.

## Tinted Shadows, Zero Grey Mud
Cards avoid muddy grey drop shadows and harsh corners. Light cards cast whisper-soft **Night Bordeaux (`#4A051C`)** shadows (`opacity: 0.07`, `radius: 16`); dark cards lift with subtle luminous hairlines and deep plum shadows.

## Typography & Copy Rules
- **Display & Names:** `Quicksand` (`600` / `700`) gives soft, rounded warmth to names, dates, and countdown numerals.
- **UI & Body:** `Nunito` (`400` / `500` / `600` / `700` / `500 italic`) keeps controls pillowy, friendly, and effortless to scan.
- **Android Static Font Rule:** Never attach React Native `fontWeight` styles alongside static `@expo-google-fonts` family tokens; choose the matching weight token (`fonts.sansSemi`, `fonts.sansBold`, `fonts.displayBold`) directly.
- **Friendly Sentence Case:** Avoid ALL-CAPS eyebrows and raw numbered prefixes (`01 / 02`) on non-sequential lists; use gentle sentence-case labels paired with soft mood dots or count pills.

## Floating Capsule Bottom Dock
Navigation rests in a detached floating capsule (`borderRadius: 28`) containing Feather icons paired with compact labels and a pillowy active pill highlight (`#FCE7F7` light / `surfaceMint` dark).

## Contrast Guardrails
- `#4A051C` (Night Bordeaux) is paired on `#D0FEF5` (Frozen Water), `#FAB2EA` (Blush Pop), `#52FFB8` (Tropical Mint), `#F4FDFB`, and `#FFFFFF` for AA/AAA legibility.
- `#FFFFFF` and `#F0FFFC` are paired on `#830A48` (Dark Raspberry) and `#4A051C` (Night Bordeaux).
