import 'booking.dart';

class ContactInfo {
  final String id;
  final String label;
  final String phone;
  final String phoneTel;
  final bool verified;
  final String verificationNotice;
  final String description;

  const ContactInfo({
    required this.id,
    required this.label,
    required this.phone,
    required this.phoneTel,
    required this.verified,
    required this.verificationNotice,
    required this.description,
  });
}

class TierGroupItems {
  final String group;
  final List<String> items;
  const TierGroupItems({required this.group, required this.items});
}

class AmbulanceTier {
  final CapabilityRequested id;
  final String name;
  final String shortLabel;
  final String headline;
  final String oftenRequestedFor;
  final List<String> keyChips;
  final List<TierGroupItems> onBoard;
  final List<String> notStandard;

  const AmbulanceTier({
    required this.id,
    required this.name,
    required this.shortLabel,
    required this.headline,
    required this.oftenRequestedFor,
    required this.keyChips,
    required this.onBoard,
    required this.notStandard,
  });
}

class TierCompareRow {
  final String feature;
  final String bls;
  final String als;
  final String icu;
  final String nicu;

  const TierCompareRow({
    required this.feature,
    required this.bls,
    required this.als,
    required this.icu,
    required this.nicu,
  });
}

enum FieldType {
  text,
  longtext,
  number,
  phone,
  email,
  date,
  datetime,
  select,
  multiselect,
  radio,
  chips,
  toggle,
  address,
  ageWithUnit,
}

class FieldCondition {
  final String field;
  final dynamic equals;
  final List<dynamic>? inList;
  final dynamic notEquals;

  const FieldCondition({
    required this.field,
    this.equals,
    this.inList,
    this.notEquals,
  });
}

bool evaluateCondition(FieldCondition? condition, Map<String, dynamic> formData) {
  if (condition == null) return true;
  final val = formData[condition.field];
  if (condition.equals != null) return val == condition.equals;
  if (condition.inList != null) return condition.inList!.contains(val);
  if (condition.notEquals != null) return val != condition.notEquals;
  return true;
}

class IntakeField {
  final String id;
  final String label;
  final FieldType type;
  final bool requiredField;
  final FieldCondition? requiredWhen;
  final FieldCondition? showWhen;
  final List<String>? options;
  final bool allowUnsure;
  final String? why;
  final bool optional;
  final String? placeholder;
  final String? unit;
  final String? helper;

  const IntakeField({
    required this.id,
    required this.label,
    required this.type,
    this.requiredField = false,
    this.requiredWhen,
    this.showWhen,
    this.options,
    this.allowUnsure = false,
    this.why,
    this.optional = false,
    this.placeholder,
    this.unit,
    this.helper,
  });
}

class StepDef {
  final String id;
  final String title;
  final List<IntakeField> fields;

  const StepDef({
    required this.id,
    required this.title,
    required this.fields,
  });
}

class ServiceSpec {
  final String label;
  final String icon;
  const ServiceSpec({required this.label, required this.icon});
}

class ServiceDef {
  final ServiceId id;
  final String kind; // 'transport' | 'care'
  final String title;
  final String description;
  final bool comingSoon;
  final String? badge;
  final String icon;
  final String summaryLong;
  final String whoItIsFor;
  final List<String> requiredOverview;
  final List<String> goodToKnow;
  final List<StepDef> steps;
  final List<String> confirmLater;
  final List<String> stages;
  final String? locationKicker;
  final String? statusBadge;
  final String? categoryBadge;
  final String? highlightPill;
  final List<ServiceSpec> specs;

  const ServiceDef({
    required this.id,
    required this.kind,
    required this.title,
    required this.description,
    this.comingSoon = false,
    this.badge,
    required this.icon,
    required this.summaryLong,
    required this.whoItIsFor,
    required this.requiredOverview,
    required this.goodToKnow,
    required this.steps,
    required this.confirmLater,
    required this.stages,
    this.locationKicker,
    this.statusBadge,
    this.categoryBadge,
    this.highlightPill,
    this.specs = const [],
  });
}

class HomeServiceCategoryDef {
  final String id;
  final String name;
  final String tagline;
  final String description;
  final String icon;
  final String responsibleRole;
  final String primaryProvider; // 'doctor' | 'nurse' | 'lab' | 'attendant' | 'dietitian' | 'equipment_delivery'
  final String providerLabel;
  final List<String> supportingRoles;
  final String? clinicalOversight;
  final String providerSelection; // 'customer_chooses_doctor' | 'direct_routing'
  final String deliveryType;
  final String turnaroundEstimate;
  final bool prescriptionRequired;
  final List<String> commonProcedures;
  final List<String> keyHighlights;
  final String suitableFor;

  const HomeServiceCategoryDef({
    required this.id,
    required this.name,
    required this.tagline,
    required this.description,
    required this.icon,
    required this.responsibleRole,
    required this.primaryProvider,
    required this.providerLabel,
    required this.supportingRoles,
    this.clinicalOversight,
    required this.providerSelection,
    required this.deliveryType,
    required this.turnaroundEstimate,
    required this.prescriptionRequired,
    required this.commonProcedures,
    required this.keyHighlights,
    required this.suitableFor,
  });
}

class HomeCareGroupDef {
  final String id;
  final String name;
  final String shortLabel;
  final String icon;
  final String description;
  final List<String> categoryIds;

  const HomeCareGroupDef({
    required this.id,
    required this.name,
    required this.shortLabel,
    required this.icon,
    required this.description,
    required this.categoryIds,
  });
}

class RehabCategoryDef {
  final String id;
  final String name;
  final String shortLabel;
  final String tagline;
  final String description;
  final String icon;
  final String focusAreaKey;
  final String deliveryMode; // 'both' | 'home_preferred' | 'centre_preferred'
  final String suitableFor;
  final List<String> typicalGoals;

  const RehabCategoryDef({
    required this.id,
    required this.name,
    required this.shortLabel,
    required this.tagline,
    required this.description,
    required this.icon,
    required this.focusAreaKey,
    required this.deliveryMode,
    required this.suitableFor,
    required this.typicalGoals,
  });
}

class AvailableDate {
  final String dateId;
  final String dayName;
  final String dateLabel;
  final String fullDateText;
  final int dayIndex;

  const AvailableDate({
    required this.dateId,
    required this.dayName,
    required this.dateLabel,
    required this.fullDateText,
    required this.dayIndex,
  });
}
