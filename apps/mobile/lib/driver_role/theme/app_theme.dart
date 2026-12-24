import 'package:flutter/material.dart';

class AppColors {
  // Brand Primary & Accent
  static const Color navy = Color(0xFF123D32);
  static const Color green = Color(0xFF16834A);
  static const Color greenLight = Color(0xFFE7F5E9);
  static const Color greenBorder = Color(0xFFD4EBC9);
  
  // Neutral Canvas & Surfaces
  static const Color background = Color(0xFFF5F7F6);
  static const Color surface = Color(0xFFF8FAF9);
  static const Color cardWhite = Colors.white;
  static const Color cardBorder = Color(0xFFE5ECE8);
  
  // Typography & Subtitles
  static const Color textPrimary = Color(0xFF123D32);
  static const Color textMuted = Color(0xFF5B6B80);
  static const Color textSubtle = Color(0xFF8A9BA8);
  static const Color divider = Color(0xFFE2EBF4);
  
  // Status Colors
  static const Color emergencyRed = Color(0xFFD92D20);
  static const Color redLight = Color(0xFFFDECEA);
  static const Color warningAmber = Color(0xFFF59E0B);
  static const Color amberLight = Color(0xFFFFFBEB);
}

class AppTheme {
  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: AppColors.background,
      fontFamily: 'Roboto',
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.green,
        primary: AppColors.navy,
        secondary: AppColors.green,
        surface: AppColors.surface,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: AppColors.navy,
        elevation: 0,
        centerTitle: false,
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.green,
          foregroundColor: Colors.white,
          elevation: 2,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
          ),
          textStyle: const TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
      cardTheme: CardThemeData(
        color: AppColors.cardWhite,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(22),
          side: const BorderSide(color: AppColors.cardBorder, width: 1),
        ),
      ),
    );
  }
}
