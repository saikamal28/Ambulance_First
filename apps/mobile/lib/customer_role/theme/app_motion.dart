import 'package:flutter/material.dart';

/// Design System Section 7 — Motion & Easing Tokens
class AppMotion {
  AppMotion._();

  // Durations matching React --dur-* tokens
  static const Duration durPress = Duration(milliseconds: 120);
  static const Duration durFast = Duration(milliseconds: 180);
  static const Duration durBase = Duration(milliseconds: 240);
  static const Duration durSheet = Duration(milliseconds: 380);

  // Curves matching React --ease-out, --ease-in-out, --ease-drawer
  static const Curve easeOut = Cubic(0.23, 1.0, 0.32, 1.0);
  static const Curve easeInOut = Cubic(0.77, 0.0, 0.175, 1.0);
  static const Curve easeDrawer = Cubic(0.32, 0.72, 0.0, 1.0);

  /// Respects user's Reduce Motion preference across every animation.
  static Duration resolve(Duration duration, {required bool reduceMotion}) {
    return reduceMotion ? Duration.zero : duration;
  }
}
