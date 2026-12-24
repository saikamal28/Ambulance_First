import 'dart:convert';

import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/auth/af_session.dart';
import 'package:ambulance_first_unified/customer_role/data/catalogue_loader.dart';
import 'package:ambulance_first_unified/customer_role/data/providers_data.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('verified doctors with visit hours fill the Home Services doctor list, even for a guest', () async {
    final day = getNext7Days()[1];
    AfApi.baseUrl = 'https://api.test/';
    AfSession.accessToken = null;
    AfApi.client = MockClient((req) async {
      if (req.url.path == '/api/v1/public/home-clinicians') {
        return http.Response(jsonEncode({'clinicians': [{
          'id': '5b0c8f4e-8f61-4d0a-9a7a-111111111111', 'name': 'Dr. Nainisha Rao', 'type': 'doctor',
          'specialization': 'General medicine', 'city': 'Hyderabad', 'providerId': 'ambulance-first-fleet',
          'slots': {day.dateId: ['09:00 AM', '10:00 AM']},
        }]}), 200, headers: {'content-type': 'application/json'});
      }
      return http.Response('{"detail":"Sign in"}', 401, headers: {'content-type': 'application/json'});
    });
    addTearDown(() {
      AfApi.client = http.Client();
      AfApi.baseUrl = '';
    });
    await loadCareCatalogue();
    final docs = kVerifiedHomeDoctors;
    expect(docs.map((d) => d.name), ['Dr. Nainisha Rao']);
    expect(docs.single.homeServiceCategories, contains('doctor-home-visit'));
    expect(getDoctorSlotsForDate(docs.single, day.dayIndex, dateId: day.dateId), ['09:00 AM', '10:00 AM']);
    expect(getDoctorSlotsForDate(docs.single, 0, dateId: getNext7Days()[0].dateId), isEmpty);
  });
}
