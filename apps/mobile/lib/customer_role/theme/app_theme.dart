import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'app_colors.dart';

class AppTheme {
  static ThemeData buildTheme({bool highContrast = false}) {
    final Color primary = highContrast ? const Color(0xFF095957) : AppColors.primaryTeal;
    final Color bg = highContrast ? Colors.white : AppColors.backgroundLight;
    final Color border = highContrast ? AppColors.primaryDark : AppColors.cardBorder;
    final Color subText = highContrast ? AppColors.primaryDark : AppColors.secondaryText;

    final baseTextTheme = TextTheme(
      headlineMedium: const TextStyle(
        fontSize: 24,
        fontWeight: FontWeight.w800,
        color: AppColors.primaryDark,
        letterSpacing: -0.4,
      ),
      titleLarge: const TextStyle(
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: AppColors.primaryDark,
        letterSpacing: -0.3,
      ),
      titleMedium: const TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w700,
        color: AppColors.primaryDark,
      ),
      bodyLarge: const TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w500,
        color: AppColors.primaryDark,
      ),
      bodyMedium: TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        color: subText,
      ),
      bodySmall: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: subText,
      ),
    );

    final figtreeTextTheme = GoogleFonts.figtreeTextTheme(baseTextTheme).apply(
      fontFamilyFallback: const [
        'Noto Sans',
        'Noto Sans Devanagari',
        'Noto Sans Telugu',
        'Noto Sans Kannada',
        'SF Pro Text',
        'Roboto',
        'sans-serif',
      ],
    );

    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: bg,
      colorScheme: ColorScheme.fromSeed(
        seedColor: primary,
        primary: primary,
        secondary: AppColors.ambulanceCrimson,
        surface: Colors.white,
        onSurface: AppColors.primaryDark,
      ),
      textTheme: figtreeTextTheme,
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surfaceSlate,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: primary, width: 1.5),
        ),
      ),
      dividerColor: border,
    );
  }
}
