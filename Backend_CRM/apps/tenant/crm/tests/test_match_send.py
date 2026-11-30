"""Testy wysyłania zaznaczonych dopasowanych ofert klientowi e-mailem."""

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.core import mail
from django_tenants.test.cases import TenantTestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from apps.tenant.crm.client_views import MatchSendView
from apps.tenant.crm.models import Client, ClientPropertyMatch
from apps.tenant.properties.models import Property, PropertyLocation


class MatchFixture(TenantTestCase):
    """Wspólne dane: klient z e-mailem i dwa dopasowania."""

    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user(
            username="admin", email="admin@biuro.pl", password="x", role="admin"
        )
        self.other_agent = User.objects.create_user(
            username="agent", email="agent@biuro.pl", password="x"
        )
        owner = Client.objects.create(first_name="Ola", last_name="W", agent=self.admin)
        self.buyer = Client.objects.create(
            first_name="Jan", last_name="K", email="jan@test.pl", is_buyer=True, agent=self.admin
        )
        self.matches = []
        for city in ("Białystok", "Warszawa"):
            prop = Property.objects.create(
                owner=owner, agent=self.admin, property_type="flat", transaction_type="sale",
                status="active", title=f"Mieszkanie {city}", description="d", area=50,
                price=500_000, price_pln_calculated=500_000,
            )
            PropertyLocation.objects.create(
                property=prop, city=city, coordinates=Point(21.0, 52.0, srid=4326)
            )
            self.matches.append(
                ClientPropertyMatch.objects.create(client=self.buyer, property=prop, match_score=80)
            )



class MatchSendTests(MatchFixture):
    def _post(self, user, data):
        request = APIRequestFactory().post("/", data, format="json")
        force_authenticate(request, user=user)
        return MatchSendView.as_view()(request)

    def test_sends_selected_offers_and_marks_them_notified(self):
        res = self._post(self.admin, {"match_ids": [m.id for m in self.matches], "message": "Zerknij"})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["jan@test.pl"])
        self.assertIn("Mieszkanie Białystok", mail.outbox[0].body)
        self.assertIn("Zerknij", mail.outbox[0].body)
        for m in self.matches:
            row = ClientPropertyMatch.objects.get(pk=m.pk)
            self.assertTrue(row.is_notified)
            self.assertIsNotNone(row.emailed_at)
            self.assertIsNone(row.pdf_at)

    def test_email_embeds_main_photo(self):
        from io import BytesIO
        from unittest import mock

        from PIL import Image

        buf = BytesIO()
        Image.new("RGB", (1200, 800), "#336699").save(buf, "JPEG")
        with mock.patch(
            "apps.tenant.operations.notifications.matches_mail.property_photo",
            return_value=buf.getvalue(),
        ):
            res = self._post(self.admin, {"match_ids": [self.matches[0].id]})
        self.assertEqual(res.status_code, 200)
        message = mail.outbox[0]
        html = message.alternatives[0][0]
        self.assertIn(f"cid:offer{self.matches[0].property_id}", html)
        tree = message.message()
        related = [p for p in tree.iter_parts() if p.get_content_type() == "multipart/related"]
        self.assertEqual(len(related), 1)
        image = [p for p in related[0].iter_parts() if p.get_content_type() == "image/jpeg"]
        self.assertEqual(len(image), 1)
        self.assertEqual(image[0]["Content-ID"], f"<offer{self.matches[0].property_id}>")
        # inline, a nie zwykły załącznik, bo klienci poczty inaczej nie pokażą zdjęcia w treści
        self.assertTrue(image[0]["Content-Disposition"].startswith("inline"))

    def test_requires_selection(self):
        self.assertEqual(self._post(self.admin, {"match_ids": []}).status_code, 400)

    def test_client_without_email_is_rejected(self):
        self.buyer.email = ""
        self.buyer.save(update_fields=["email"])
        res = self._post(self.admin, {"match_ids": [self.matches[0].id]})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(len(mail.outbox), 0)

    def test_foreign_agent_cannot_send(self):
        res = self._post(self.other_agent, {"match_ids": [self.matches[0].id]})
        self.assertEqual(res.status_code, 403)
        self.assertEqual(len(mail.outbox), 0)


class MatchPdfTests(MatchFixture):
    def _get(self, user, ids):
        from apps.tenant.crm.client_views import MatchPdfView

        request = APIRequestFactory().get("/", {"ids": ids})
        force_authenticate(request, user=user)
        return MatchPdfView.as_view()(request)

    def test_returns_pdf_for_selected_offers(self):
        res = self._get(self.admin, ",".join(str(m.id) for m in self.matches))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertTrue(res.content.startswith(b"%PDF"))
        marked = ClientPropertyMatch.objects.get(pk=self.matches[0].pk)
        self.assertIsNotNone(marked.pdf_at)
        self.assertTrue(marked.is_notified)

    def test_pdf_requires_selection(self):
        self.assertEqual(self._get(self.admin, "").status_code, 400)


class PdfNamingTests(TenantTestCase):
    def test_initials_and_filename(self):
        from datetime import date

        from apps.tenant.operations.valuation.pdf import initials, pdf_filename

        self.assertEqual(initials("Łukasz", "Żółć"), "LZ")
        self.assertEqual(initials("", ""), "XX")
        client = Client(first_name="Jan", last_name="Kowalski")
        self.assertEqual(pdf_filename("oferty", client, date(2026, 11, 30)), "oferty_JK_2026-11-30.pdf")
