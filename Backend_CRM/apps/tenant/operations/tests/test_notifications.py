"""Testy e-maili o spotkaniach i leadach oraz pliku .ics."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core import mail
from django.utils import timezone
from django_tenants.test.cases import TenantTestCase

from apps.tenant.crm.models import Appointment, Client
from apps.tenant.operations.notifications.appointments import (
    DISPLAY_TZ,
    notify_appointment,
    send_due_reminders,
)
from apps.tenant.crm.calendar_ics import appointment_title, build_ics
from apps.tenant.operations.models import Notification
from apps.tenant.operations.notifications.notify import notify_staff

User = get_user_model()


class NotificationsTestCase(TenantTestCase):
    def setUp(self):
        self.agent = User.objects.create_user(
            username="agent",
            email="agent@biuro.pl",
            password="x",
            first_name="Anna",
            personal_email="anna@prywatny.pl",
        )
        self.admin = User.objects.create_user(
            username="admin",
            email="admin@biuro.pl",
            password="x",
            role="admin",
            personal_email="admin@prywatny.pl",
        )
        self.client_row = Client.objects.create(first_name="Jan", last_name="Kowalski")

    def make_appointment(self, minutes_from_now=30, **kw):
        start = timezone.now() + timedelta(minutes=minutes_from_now)
        fields = dict(
            agent=self.agent,
            client=self.client_row,
            start_time=start,
            end_time=start + timedelta(hours=1),
            meeting_type="meeting",
            status="scheduled",
        )
        fields.update(kw)
        return Appointment.objects.create(**fields)


class IcsTests(NotificationsTestCase):
    def test_title_from_template(self):
        appt = self.make_appointment()
        self.assertEqual(appointment_title(appt), "Spotkanie z Jan Kowalski")

    def test_ics_has_reminder_an_hour_before(self):
        ics = build_ics(self.make_appointment())
        self.assertIn("BEGIN:VEVENT", ics)
        self.assertIn("SUMMARY:Spotkanie z Jan Kowalski", ics)
        self.assertIn("TRIGGER:-PT60M", ics)
        self.assertTrue(ics.endswith("\r\n"))


    def test_ics_escapes_special_characters(self):
        ics = build_ics(self.make_appointment(), description="a;b,c\nd")
        self.assertIn("DESCRIPTION:a\\;b\\,c\\nd", ics)


class AppointmentEmailTests(NotificationsTestCase):
    def test_created_sends_email_with_ics_to_personal_address(self):
        notify_appointment(self.make_appointment(), "created", actor=self.admin)
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ["anna@prywatny.pl"])
        self.assertEqual(msg.attachments[0][0], "spotkanie.ics")
        # admin dodał spotkanie agentowi, więc agent dostaje też wpis w dzwonku
        self.assertEqual(Notification.objects.filter(user=self.agent).count(), 1)

    def test_own_appointment_skips_bell_but_still_emails(self):
        notify_appointment(self.make_appointment(), "created", actor=self.agent)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(Notification.objects.filter(user=self.agent).count(), 0)

    def test_opt_out_blocks_email_but_not_bell(self):
        self.agent.email_notify_appointments = False
        self.agent.save()
        notify_appointment(self.make_appointment(), "created", actor=self.admin)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(Notification.objects.filter(user=self.agent).count(), 1)

    def test_no_personal_email_means_no_mail(self):
        self.agent.personal_email = ""
        self.agent.save()
        notify_appointment(self.make_appointment(), "created", actor=self.admin)
        self.assertEqual(len(mail.outbox), 0)


class ReminderTests(NotificationsTestCase):
    def test_reminder_sent_once_inside_window(self):
        appt = self.make_appointment(minutes_from_now=30)
        self.assertEqual(send_due_reminders(), 1)
        self.assertEqual(send_due_reminders(), 0)
        appt.refresh_from_db()
        self.assertIsNotNone(appt.reminder_sent_at)
        self.assertEqual(len(mail.outbox), 1)

    def test_reminder_text_uses_real_minutes_and_polish_time(self):
        appt = self.make_appointment(minutes_from_now=30)
        send_due_reminders()
        note = Notification.objects.get(user=self.agent)
        self.assertIn("min", note.title)
        self.assertNotIn("60", note.title)
        expected = appt.start_time.astimezone(DISPLAY_TZ).strftime("%H:%M")
        self.assertIn(expected, note.message)

    def test_far_past_and_cancelled_are_skipped(self):
        self.make_appointment(minutes_from_now=180)
        self.make_appointment(minutes_from_now=-30)
        cancelled = self.make_appointment(minutes_from_now=20)
        cancelled.status = "cancelled"
        cancelled.save()
        self.assertEqual(send_due_reminders(), 0)
        self.assertEqual(len(mail.outbox), 0)


class LeadEmailTests(NotificationsTestCase):
    def test_staff_get_email_unless_opted_out(self):
        self.admin.email_notify_leads = True
        self.admin.save()
        notify_staff(
            title="Nowy lead",
            message="Jan - oferta",
            type="lead",
            extra_user=self.agent,
            email_kind="leads",
            email_subject="Nowe zapytanie",
        )
        self.assertEqual(
            sorted(m.to[0] for m in mail.outbox),
            ["admin@prywatny.pl", "anna@prywatny.pl"],
        )
        mail.outbox.clear()
        self.agent.email_notify_leads = False
        self.agent.save()
        notify_staff(
            title="Nowy lead",
            message="Jan - oferta",
            type="lead",
            extra_user=self.agent,
            email_kind="leads",
        )
        self.assertEqual([m.to[0] for m in mail.outbox], ["admin@prywatny.pl"])


class ClientFixture(NotificationsTestCase):
    """Wspólne dane do testów: klient z e-mailem, agent z telefonem i oferta z lokalizacją."""

    def setUp(self):
        super().setUp()
        from django.contrib.gis.geos import Point

        from apps.tenant.properties.models import Property, PropertyLocation

        self.client_row.email = "jan@klient.pl"
        self.client_row.save()
        self.agent.phone = "600 100 200"
        self.agent.save()
        self.prop = Property.objects.create(
            owner=self.client_row,
            agent=self.agent,
            property_type="flat",
            transaction_type="sale",
            status="active",
            title="Jasne 3 pokoje na Bojarach",
            description="x",
            area="62.5",
            price="650000",
            price_pln_calculated="650000",
        )
        PropertyLocation.objects.create(
            property=self.prop,
            city="Białystok",
            street="Lipowa",
            building_number="12",
            coordinates=Point(23.15, 53.13),
        )

    def viewing(self, **kw):
        return self.make_appointment(
            meeting_type="viewing", property=self.prop, **kw
        )


class ClientEmailTests(ClientFixture):
    def test_html_mail_has_offer_link_agent_and_no_login_address(self):
        from apps.tenant.operations.notifications.client_mail import send_client_email

        appt = self.viewing()
        self.assertTrue(
            send_client_email(appt, "created", "https://biuro.example.pl")
        )
        msg = mail.outbox[0]
        self.assertEqual(msg.to, ["jan@klient.pl"])
        html = msg.alternatives[0][0]
        link = f"https://biuro.example.pl/oferty/jasne-3-pokoje-na-bojarach-{self.prop.pk}"
        self.assertIn(link, html)
        self.assertIn(link, msg.body)
        self.assertIn("650 000 PLN", html)
        self.assertIn("Lipowa 12, Białystok", html)
        self.assertIn("600 100 200", html)
        self.assertEqual(
            msg.subject.split(",")[0], "Oględziny nieruchomości: Jasne 3 pokoje na Bojarach"
        )
        self.assertNotIn("agent@biuro.pl", html + msg.body)
        self.assertEqual(msg.attachments[0][0], "spotkanie.ics")
        appt.refresh_from_db()
        self.assertIsNotNone(appt.client_notified_at)

    def test_no_client_email_means_nothing_sent(self):
        from apps.tenant.operations.notifications.client_mail import send_client_email

        self.client_row.email = ""
        self.client_row.save()
        appt = self.viewing()
        self.assertFalse(send_client_email(appt, "created", "https://x.pl"))
        self.assertEqual(len(mail.outbox), 0)
        appt.refresh_from_db()
        self.assertIsNone(appt.client_notified_at)

    def test_html_is_escaped(self):
        from apps.tenant.operations.notifications.client_mail import render

        self.prop.title = "<script>alert(1)</script>"
        self.prop.save()
        _, _, html = render(self.viewing(), "created", "https://x.pl")
        self.assertNotIn("<script>", html)


class AcquisitionTests(NotificationsTestCase):
    def serializer(self, **data):
        from apps.tenant.crm.pipeline_serializers import AppointmentSerializer

        start = timezone.now() + timedelta(days=1)
        base = {
            "start_time": start.isoformat(),
            "end_time": (start + timedelta(hours=1)).isoformat(),
            "meeting_type": "acquisition",
            "status": "scheduled",
        }
        base.update(data)
        return AppointmentSerializer(data=base)

    def test_acquisition_needs_contact_but_not_client(self):
        self.assertFalse(self.serializer().is_valid())
        ok = self.serializer(contact_name="Pani Maria", address="Lipowa 1, Białystok")
        self.assertTrue(ok.is_valid(), ok.errors)

    def test_required_data_depends_on_meeting_type(self):
        # oględziny: klient i nieruchomość
        v = self.serializer(meeting_type="viewing", contact_name="X")
        self.assertFalse(v.is_valid())
        self.assertIn("client", v.errors)
        v = self.serializer(meeting_type="viewing", client=self.client_row.pk)
        self.assertFalse(v.is_valid())
        self.assertIn("property", v.errors)
        # spotkanie: klient, osoba spoza bazy albo inny agent
        self.assertFalse(self.serializer(meeting_type="meeting").is_valid())
        for extra in (
            {"contact_name": "Ktoś spoza bazy"},
            {"client": self.client_row.pk},
            {"attendees": [self.admin.pk]},
        ):
            ok = self.serializer(meeting_type="meeting", **extra)
            self.assertTrue(ok.is_valid(), (extra, ok.errors))
        # telefon: klient albo dane kontaktowe, z linkiem do ogłoszenia
        self.assertFalse(self.serializer(meeting_type="call").is_valid())
        call = self.serializer(
            meeting_type="call",
            contact_name="Pan Jan",
            contact_phone="500",
            external_offer_url="https://otodom.pl/a",
        )
        self.assertTrue(call.is_valid(), call.errors)
        # inne: wystarczy opis
        self.assertFalse(self.serializer(meeting_type="other").is_valid())
        self.assertTrue(
            self.serializer(meeting_type="other", description="Szkolenie").is_valid()
        )

    def test_acquisition_without_client_notifies_agent_and_builds_ics(self):
        appt = Appointment.objects.create(
            agent=self.agent,
            client=None,
            start_time=timezone.now() + timedelta(minutes=30),
            end_time=timezone.now() + timedelta(minutes=90),
            meeting_type="acquisition",
            status="scheduled",
            address="Lipowa 1, Białystok",
            contact_name="Maria Nowak",
            contact_phone="500 600 700",
            external_offer_url="https://otodom.pl/oferta/123",
        )
        self.assertEqual(
            appointment_title(appt),
            "Spotkanie pozyskowe: Lipowa 1\\, Białystok z Maria Nowak".replace("\\,", ","),
        )
        notify_appointment(appt, "created", actor=self.admin)
        body = mail.outbox[0].body
        self.assertIn("Maria Nowak", body)
        self.assertIn("500 600 700", body)
        self.assertIn("https://otodom.pl/oferta/123", body)
        self.assertIn("LOCATION:Lipowa 1\\, Białystok", mail.outbox[0].attachments[0][1])

    def test_serializer_handles_missing_client(self):
        from apps.tenant.crm.pipeline_serializers import AppointmentSerializer

        appt = self.make_appointment(
            meeting_type="acquisition", client=None, contact_name="Maria Nowak"
        )
        data = AppointmentSerializer(appt).data
        self.assertIsNone(data["client"])
        self.assertEqual(data["client_name"], "Maria Nowak")

    def test_client_email_never_sent_for_acquisition(self):
        from apps.tenant.operations.notifications.client_mail import send_client_email

        self.client_row.email = "jan@klient.pl"
        self.client_row.save()
        appt = self.make_appointment(meeting_type="acquisition")
        self.assertFalse(send_client_email(appt, "created", "https://x.pl"))


class LeadScheduleTests(ClientFixture):
    """Umawianie spotkania z okna leada (POST /api/crm/leads/<id>/schedule/)."""

    def setUp(self):
        super().setUp()
        from rest_framework.test import APIClient

        from apps.tenant.crm.models import Lead

        self.lead = Lead.objects.create(
            property=self.prop,
            name="Ewa Zielińska",
            email="ewa@kupujaca.pl",
            phone="501 502 503",
            message="Czy można obejrzeć w weekend?",
            status="new",
        )
        self.api = APIClient(HTTP_HOST=self.domain.domain)
        self.api.force_authenticate(self.admin)

    def body(self, **kw):
        start = timezone.now() + timedelta(days=1)
        data = {
            "start_time": start.isoformat(),
            "end_time": (start + timedelta(hours=1)).isoformat(),
            "meeting_type": "viewing",
        }
        data.update(kw)
        return data

    def test_creates_client_and_viewing_and_emails_lead_author(self):
        r = self.api.post(
            f"/api/crm/leads/{self.lead.pk}/schedule/",
            self.body(notify_client=True),
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, "converted")
        client = self.lead.client
        self.assertEqual((client.first_name, client.last_name), ("Ewa", "Zielińska"))
        appt = r.data["appointment"]
        self.assertEqual(appt["property"], self.prop.pk)
        self.assertEqual(appt["client"], client.pk)
        self.assertTrue(appt["client_email_sent"])
        self.assertEqual(
            [m.to for m in mail.outbox if m.to == ["ewa@kupujaca.pl"]],
            [["ewa@kupujaca.pl"]],
        )

    def test_second_meeting_reuses_the_same_client(self):
        url = f"/api/crm/leads/{self.lead.pk}/schedule/"
        self.api.post(url, self.body(), format="json")
        self.api.post(url, self.body(meeting_type="meeting"), format="json")
        self.lead.refresh_from_db()
        self.assertEqual(Client.objects.filter(email="ewa@kupujaca.pl").count(), 1)
        self.assertEqual(Appointment.objects.filter(client=self.lead.client).count(), 2)

    def test_no_email_sent_unless_requested(self):
        before = len(mail.outbox)
        self.api.post(
            f"/api/crm/leads/{self.lead.pk}/schedule/", self.body(), format="json"
        )
        self.assertFalse([m for m in mail.outbox[before:] if m.to == ["ewa@kupujaca.pl"]])

    def test_lost_lead_and_bad_input_are_rejected_without_side_effects(self):
        url = f"/api/crm/leads/{self.lead.pk}/schedule/"
        bad = self.api.post(url, {"start_time": "x"}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.status, "new")  # rollback: bez klienta
        self.assertIsNone(self.lead.client)
        self.lead.status = "lost"
        self.lead.save()
        self.assertEqual(self.api.post(url, self.body(), format="json").status_code, 400)


class AttendeeTests(NotificationsTestCase):
    def setUp(self):
        super().setUp()
        from rest_framework.test import APIClient

        self.colleague = User.objects.create_user(
            username="kolega",
            email="kolega@biuro.pl",
            password="x",
            first_name="Piotr",
            personal_email="piotr@prywatny.pl",
        )
        self.stranger = User.objects.create_user(
            username="obcy", email="obcy@biuro.pl", password="x"
        )
        self.domain_host = self.domain.domain
        self.APIClient = APIClient

    def api_as(self, user):
        api = self.APIClient(HTTP_HOST=self.domain_host)
        api.force_authenticate(user)
        return api

    def payload(self, **kw):
        start = timezone.now() + timedelta(days=1)
        data = {
            "start_time": start.isoformat(),
            "end_time": (start + timedelta(hours=1)).isoformat(),
            "meeting_type": "meeting",
            "status": "scheduled",
            "description": "Omówienie ofert",
            "attendees": [self.colleague.pk],
        }
        data.update(kw)
        return data

    def test_invited_agent_gets_invitation_and_sees_the_meeting(self):
        r = self.api_as(self.agent).post(
            "/api/crm/appointments/", self.payload(), format="json"
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["attendee_names"], ["Piotr"])
        self.assertEqual(r.data["client_name"], "Piotr")
        invite = Notification.objects.get(user=self.colleague)
        self.assertIn("Zaproszono", invite.title)
        mails = [m for m in mail.outbox if m.to == ["piotr@prywatny.pl"]]
        self.assertEqual(len(mails), 1)
        self.assertIn("Omówienie ofert", mails[0].body)
        self.assertIn("DESCRIPTION:", mails[0].attachments[0][1])
        # widoczność: zaproszony widzi spotkanie, a obcy agent nie
        listed = self.api_as(self.colleague).get("/api/crm/appointments/")
        self.assertEqual(listed.data["count"], 1)
        self.assertEqual(self.api_as(self.stranger).get("/api/crm/appointments/").data["count"], 0)
        appt_id = r.data["id"]
        self.assertEqual(
            self.api_as(self.colleague).get(f"/api/crm/appointments/{appt_id}/").status_code, 200
        )
        self.assertEqual(
            self.api_as(self.stranger).get(f"/api/crm/appointments/{appt_id}/").status_code, 404
        )

    def test_invited_agent_cannot_edit_or_delete(self):
        appt_id = self.api_as(self.agent).post(
            "/api/crm/appointments/", self.payload(), format="json"
        ).data["id"]
        other = self.api_as(self.colleague)
        self.assertEqual(
            other.patch(f"/api/crm/appointments/{appt_id}/", {"description": "x"}, format="json").status_code,
            404,
        )
        self.assertEqual(other.delete(f"/api/crm/appointments/{appt_id}/").status_code, 404)

    def test_agent_added_later_is_invited_and_reminded(self):
        api = self.api_as(self.agent)
        appt_id = api.post(
            "/api/crm/appointments/",
            self.payload(attendees=[], contact_name="Klient spoza bazy"),
            format="json",
        ).data["id"]
        self.assertEqual(Notification.objects.filter(user=self.colleague).count(), 0)
        api.patch(
            f"/api/crm/appointments/{appt_id}/",
            {"attendees": [self.colleague.pk]},
            format="json",
        )
        self.assertEqual(Notification.objects.filter(user=self.colleague).count(), 1)
        # przypomnienie godzinę wcześniej idzie też do zaproszonego
        Appointment.objects.filter(pk=appt_id).update(
            start_time=timezone.now() + timedelta(minutes=30),
            end_time=timezone.now() + timedelta(minutes=90),
        )
        before = Notification.objects.filter(user=self.colleague).count()
        send_due_reminders()
        self.assertEqual(Notification.objects.filter(user=self.colleague).count(), before + 1)
