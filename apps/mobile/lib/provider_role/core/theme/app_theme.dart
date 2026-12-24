import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../domain/models.dart';

abstract final class AppColors {
  static const canvas = Color(0xFFE0DAD8);
  static const app = Color(0xFFF3F0EC);
  static const card = Color(0xFFFFFFFF);
  static const sunken = Color(0xFFEAE5DF);
  static const ink = Color(0xFF1C1B1A);
  static const muted = Color(0xFF6F6A64);
  static const line = Color(0xFFE4DED7);
  static const amber = Color(0xFFFDB927);
  static const amberHero = Color(0xFFFFC857);
  static const taupe = Color(0xFFD3C7BA);
  static const brown = Color(0xFF744538);
  static const olive = Color(0xFF8DA52F);
  static const oliveInk = Color(0xFF4A6416);
  static const stone = Color(0xFF7A7260);
  static const brick = Color(0xFFB3402F);
  static const brickTint = Color(0xFFF7D9D3);
  static const oliveTint = Color(0xFFE6EDCB);
  static const amberTint = Color(0xFFFFF1CC);

  static Color serviceFill(ServiceGroup group) => switch (group) {
        ServiceGroup.doctor => const Color(0xFFF5D0C9),
        ServiceGroup.nurse => const Color(0xFFDDD6FA),
        ServiceGroup.lab => const Color(0xFFE7E1D0),
        ServiceGroup.attendant => const Color(0xFFD9E3BE),
        ServiceGroup.dietitian => const Color(0xFFFBE7A8),
        ServiceGroup.equipment => const Color(0xFFD6E4EA),
        ServiceGroup.rehabilitation => taupe,
        ServiceGroup.operations => sunken,
      };

  static Color serviceInk(ServiceGroup group) => switch (group) {
        ServiceGroup.doctor => const Color(0xFFA23B55),
        ServiceGroup.nurse => const Color(0xFF5B3FB0),
        ServiceGroup.lab => const Color(0xFF6B5A2B),
        ServiceGroup.attendant => oliveInk,
        ServiceGroup.dietitian => const Color(0xFF7A5800),
        ServiceGroup.equipment => const Color(0xFF2F5568),
        ServiceGroup.rehabilitation => const Color(0xFF4B3F33),
        ServiceGroup.operations => ink,
      };
}

ThemeData buildAppTheme() {
  final textTheme = GoogleFonts.plusJakartaSansTextTheme().apply(
    bodyColor: AppColors.ink,
    displayColor: AppColors.ink,
  );
  return ThemeData(
    useMaterial3: true,
    scaffoldBackgroundColor: AppColors.app,
    colorScheme: const ColorScheme.light(
      primary: AppColors.amber,
      onPrimary: AppColors.ink,
      secondary: AppColors.olive,
      onSecondary: Colors.white,
      surface: AppColors.card,
      onSurface: AppColors.ink,
      error: AppColors.brick,
      onError: Colors.white,
    ),
    textTheme: textTheme.copyWith(
      displayLarge: textTheme.displayLarge?.copyWith(
        fontSize: 56,
        height: 60 / 56,
        fontWeight: FontWeight.w700,
        letterSpacing: -1.5,
      ),
      headlineLarge: textTheme.headlineLarge?.copyWith(
        fontSize: 30,
        height: 36 / 30,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.7,
      ),
      headlineMedium: textTheme.headlineMedium?.copyWith(
        fontSize: 22,
        height: 28 / 22,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.35,
      ),
      titleLarge: textTheme.titleLarge?.copyWith(
        fontSize: 18,
        height: 24 / 18,
        fontWeight: FontWeight.w600,
      ),
      bodyLarge: textTheme.bodyLarge?.copyWith(
        fontSize: 15,
        height: 22 / 15,
        fontWeight: FontWeight.w400,
      ),
      labelLarge: textTheme.labelLarge?.copyWith(
        fontSize: 14,
        height: 20 / 14,
        fontWeight: FontWeight.w600,
      ),
      bodySmall: textTheme.bodySmall?.copyWith(
        fontSize: 13,
        height: 18 / 13,
        fontWeight: FontWeight.w400,
      ),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.app,
      foregroundColor: AppColors.ink,
      elevation: 0,
      centerTitle: true,
    ),
    dividerColor: AppColors.line,
    splashFactory: NoSplash.splashFactory,
    highlightColor: Colors.transparent,
    visualDensity: VisualDensity.standard,
  );
}
