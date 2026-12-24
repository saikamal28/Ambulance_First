import 'package:flutter/material.dart';
import '../data/providers_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class ProviderDirectoryScreen extends StatefulWidget {
  const ProviderDirectoryScreen({super.key});

  @override
  State<ProviderDirectoryScreen> createState() => _ProviderDirectoryScreenState();
}

class _ProviderDirectoryScreenState extends State<ProviderDirectoryScreen> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final selectedCat = state.selectedProviderCategory;

    final providers = kAllProviders.where((p) {
      if (!p.verified) return false;
      if (selectedCat != ProviderCategory.all && p.category != selectedCat) {
        return false;
      }
      if (_search.trim().isNotEmpty) {
        final q = _search.toLowerCase().trim();
        return p.name.toLowerCase().contains(q) ||
            (p.professionalRole ?? '').toLowerCase().contains(q) ||
            p.area.toLowerCase().contains(q) ||
            p.tagline.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Verified Care Directory',
          subtitle: '${providers.length} verified clinicians & centres',
          onBack: state.goBack,
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                104 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    onChanged: (v) => setState(() => _search = v),
                    decoration: const InputDecoration(
                      hintText: 'Search doctor, nurse, physiotherapist or area...',
                      prefixIcon: Icon(Icons.search, size: 18),
                    ),
                  ),
                  const SizedBox(height: 10),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final cat in kProviderCategories) ...[
                          ChoiceChip(
                            label: Text(cat.label, style: const TextStyle(fontSize: 12)),
                            selected: selectedCat == cat.id,
                            onSelected: (_) => state.setSelectedProviderCategory(cat.id),
                          ),
                          const SizedBox(width: 6),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (providers.isEmpty)
                    const EmptyStateCard(
                      title: 'No matching providers',
                      description: 'Try selecting All Providers or clearing your search query.',
                      icon: Icons.person_search_outlined,
                    )
                  else
                    for (final p in providers) ...[
                      _buildProviderCard(state, p),
                      const SizedBox(height: 12),
                    ],
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildProviderCard(AppState state, CareProvider p) {
    final bool isOrg = p.providerType == ProviderType.organization;
    return InkWell(
      onTap: () {
        state.setSelectedProviderId(p.id);
        state.navigateTo(AppScreen.providerDetail);
      },
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 48,
                  height: 48,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: isOrg ? AppColors.rehabPillYellow : AppColors.primaryTealLight,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: isOrg
                      ? const Icon(Icons.apartment_outlined,
                          color: AppColors.rehabAmber, size: 22)
                      : Text(
                          p.initials,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              p.name,
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(Icons.verified, size: 15, color: AppColors.primaryTeal),
                        ],
                      ),
                      Text(
                        p.professionalRole ?? p.qualificationOrType,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: AppColors.infoBlue,
                        ),
                      ),
                      Text(
                        p.rating == null ? '${p.area}, ${p.city}' : '${p.area}, ${p.city} • ${p.rating} ★',
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              p.tagline,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12.5, color: AppColors.secondaryText),
            ),
            const Divider(height: 18, color: AppColors.cardBorder),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  p.homeVisits ? 'Home visits available' : 'Centre consultation',
                  style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                ),
                const Text(
                  'View Profile ›',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryTeal,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
