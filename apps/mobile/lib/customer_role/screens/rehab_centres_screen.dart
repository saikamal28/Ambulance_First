import 'package:flutter/material.dart';
import '../data/rehab_data.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class RehabCentresScreen extends StatefulWidget {
  const RehabCentresScreen({super.key});

  @override
  State<RehabCentresScreen> createState() => _RehabCentresScreenState();
}

class _RehabCentresScreenState extends State<RehabCentresScreen> {
  String _search = '';
  bool _homeVisitsOnly = false;
  String? _focusFilter;

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final selectedCatId = (state.serviceFormData['rehab_category'] ?? '').toString();

    final verifiedCentres = kRehabCenters.where((c) {
      if (!c.verified) return false;
      if (_homeVisitsOnly && !c.homeVisits) return false;
      if (selectedCatId.isNotEmpty && !c.rehabCategories.contains(selectedCatId)) {
        // still allow showing all if searching
        if (_search.trim().isEmpty && _focusFilter == null) return false;
      }
      if (_focusFilter != null && !c.focusAreas.contains(_focusFilter)) {
        return false;
      }
      if (_search.trim().isNotEmpty) {
        final q = _search.toLowerCase().trim();
        return c.name.toLowerCase().contains(q) ||
            c.area.toLowerCase().contains(q) ||
            c.tagline.toLowerCase().contains(q) ||
            c.focusAreas.any((f) => f.toLowerCase().contains(q));
      }
      return true;
    }).toList();

    final focusOptions = {'Stroke & Neuro', 'Orthopaedic', 'Cardiac', 'Paediatric', 'Pulmonary'};

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Rehabilitation Centres',
          subtitle: '${verifiedCentres.length} verified centres in ${state.selectedCity}',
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
                      hintText: 'Search centre name, area or focus area...',
                      prefixIcon: Icon(Icons.search, size: 18),
                    ),
                  ),
                  const SizedBox(height: 10),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        FilterChip(
                          label: const Text('Home visits available'),
                          selected: _homeVisitsOnly,
                          onSelected: (v) => setState(() => _homeVisitsOnly = v),
                        ),
                        const SizedBox(width: 8),
                        for (final f in focusOptions) ...[
                          ChoiceChip(
                            label: Text(f),
                            selected: _focusFilter == f,
                            onSelected: (v) => setState(() => _focusFilter = v ? f : null),
                          ),
                          const SizedBox(width: 6),
                        ],
                      ],
                    ),
                  ),
                  if (selectedCatId.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'Filtered by: ${state.serviceFormData["rehab_need"] ?? selectedCatId}',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryTeal,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: () {
                            state.updateServiceFormData('rehab_category', '');
                            state.updateServiceFormData('rehab_need', '');
                          },
                          child: const Text('Clear filter'),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 12),

                  if (verifiedCentres.isEmpty)
                    const EmptyStateCard(
                      title: 'No matching centres found',
                      description: 'Try clearing filters or searching another area.',
                      icon: Icons.apartment_outlined,
                    )
                  else
                    for (final c in verifiedCentres) ...[
                      _buildCentreCard(state, c),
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

  Widget _buildCentreCard(AppState state, RehabCenter c) {
    return InkWell(
      onTap: () {
        state.setSelectedRehabCenterId(c.id);
        state.navigateTo(AppScreen.rehabCentreDetail);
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
                  width: 50,
                  height: 50,
                  decoration: BoxDecoration(
                    color: AppColors.rehabPillYellow,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.rehabBorderYellow),
                  ),
                  child: const Icon(Icons.apartment_outlined,
                      color: AppColors.rehabAmber, size: 24),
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
                              c.name,
                              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                            ),
                          ),
                          const SizedBox(width: 5),
                          const Icon(Icons.verified, size: 15, color: AppColors.primaryTeal),
                        ],
                      ),
                      Text(
                        c.rating == null ? '${c.area}, ${c.city}' : '${c.area}, ${c.city} • ${c.rating} ★',
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        c.tagline,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12, color: AppColors.primaryDark),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final f in c.focusAreas)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.rehabLightYellow,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.rehabBorderYellow),
                    ),
                    child: Text(
                      f,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.rehabAmber,
                      ),
                    ),
                  ),
              ],
            ),
            const Divider(height: 18, color: AppColors.cardBorder),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  c.homeVisits ? 'In-clinic & Home visits' : 'In-clinic programmes',
                  style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                ),
                const Text(
                  'View Centre ›',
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
