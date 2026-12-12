"""Email delivery: log mode and SMTP mode with a fake smtplib client (no network)."""

import logging
import smtplib
from email.message import EmailMessage
from typing import Any

import pytest

from app.services import email_service
from app.services.email_service import EmailDeliveryError, send_email

PDF = ("INV-0001.pdf", b"%PDF-1.4 fake", "application/pdf")


class FakeSMTP:
    instances: list["FakeSMTP"] = []
    fail_on_send = False
    offers_starttls = True

    def __init__(self, host: str, port: int, timeout: float | None = None) -> None:
        self.host = host
        self.port = port
        self.timeout = timeout
        self.started_tls = False
        self.logged_in: tuple[str, str] | None = None
        self.sent: list[EmailMessage] = []
        type(self).instances.append(self)

    def __enter__(self) -> "FakeSMTP":
        return self

    def __exit__(self, *exc: Any) -> None:
        return None

    def ehlo(self) -> None:
        return None

    def has_extn(self, name: str) -> bool:
        return name.lower() == "starttls" and type(self).offers_starttls

    def starttls(self) -> None:
        self.started_tls = True

    def login(self, user: str, password: str) -> None:
        self.logged_in = (user, password)

    def send_message(self, message: EmailMessage) -> None:
        if type(self).fail_on_send:
            raise smtplib.SMTPException("boom")
        self.sent.append(message)


class FakeSMTPSSL(FakeSMTP):
    instances: list[FakeSMTP] = []


@pytest.fixture
def fake_smtp(monkeypatch: pytest.MonkeyPatch) -> type[FakeSMTP]:
    FakeSMTP.instances = []
    FakeSMTPSSL.instances = []
    FakeSMTP.fail_on_send = False
    FakeSMTP.offers_starttls = True
    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(email_service.smtplib, "SMTP_SSL", FakeSMTPSSL)
    monkeypatch.setattr(email_service.settings, "SMTP_HOST", "smtp.test")
    monkeypatch.setattr(email_service.settings, "SMTP_PORT", 587)
    monkeypatch.setattr(email_service.settings, "SMTP_USER", "mailer")
    monkeypatch.setattr(email_service.settings, "SMTP_PASSWORD", "secret")
    return FakeSMTP


def test_empty_smtp_host_logs_instead_of_sending(
    caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(email_service.settings, "SMTP_HOST", "")

    def _fail(*args: Any, **kwargs: Any) -> None:
        raise AssertionError("SMTP must not be used when SMTP_HOST is empty")

    monkeypatch.setattr(email_service.smtplib, "SMTP", _fail)
    with caplog.at_level(logging.INFO, logger="app.services.email_service"):
        send_email("client@example.com", "Invoice INV-0001", "Hello", [PDF])
    text = caplog.text
    assert "client@example.com" in text
    assert "Invoice INV-0001" in text
    assert f"{len(PDF[1])} bytes" in text


def test_smtp_mode_sends_message_with_attachment(fake_smtp: type[FakeSMTP]) -> None:
    send_email("client@example.com", "Invoice INV-0001", "Hello there", [PDF])
    assert len(fake_smtp.instances) == 1
    smtp = fake_smtp.instances[0]
    assert (smtp.host, smtp.port) == ("smtp.test", 587)
    assert smtp.started_tls is True
    assert smtp.logged_in == ("mailer", "secret")
    assert len(smtp.sent) == 1
    message = smtp.sent[0]
    assert message["To"] == "client@example.com"
    assert message["Subject"] == "Invoice INV-0001"
    attachments = list(message.iter_attachments())
    assert len(attachments) == 1
    assert attachments[0].get_filename() == "INV-0001.pdf"
    assert attachments[0].get_content_type() == "application/pdf"
    assert attachments[0].get_content() == PDF[1]


def test_no_starttls_without_credentials_still_sends(
    fake_smtp: type[FakeSMTP], monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_smtp.offers_starttls = False
    monkeypatch.setattr(email_service.settings, "SMTP_PORT", 25)
    monkeypatch.setattr(email_service.settings, "SMTP_USER", "")
    send_email("client@example.com", "Hi", "Body")
    smtp = fake_smtp.instances[0]
    assert smtp.started_tls is False
    assert smtp.logged_in is None
    assert len(smtp.sent) == 1


def test_no_starttls_with_credentials_refuses_to_login(fake_smtp: type[FakeSMTP]) -> None:
    fake_smtp.offers_starttls = False
    with pytest.raises(EmailDeliveryError):
        send_email("client@example.com", "Hi", "Body")
    smtp = fake_smtp.instances[0]
    assert smtp.logged_in is None
    assert smtp.sent == []


def test_port_465_uses_implicit_ssl(
    fake_smtp: type[FakeSMTP], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(email_service.settings, "SMTP_PORT", 465)
    send_email("client@example.com", "Hi", "Body", [PDF])
    assert fake_smtp.instances == []
    assert len(FakeSMTPSSL.instances) == 1
    ssl = FakeSMTPSSL.instances[0]
    assert ssl.started_tls is False
    assert ssl.logged_in == ("mailer", "secret")
    assert len(ssl.sent) == 1


def test_smtp_failure_raises_email_delivery_error(fake_smtp: type[FakeSMTP]) -> None:
    fake_smtp.fail_on_send = True
    with pytest.raises(EmailDeliveryError) as exc:
        send_email("client@example.com", "Hi", "Body", [PDF])
    assert exc.value.status_code == 502


def test_header_injection_is_rejected(fake_smtp: type[FakeSMTP]) -> None:
    with pytest.raises(EmailDeliveryError):
        send_email("client@example.com", "Hi\r\nBcc: evil@example.com", "Body")
    assert all(not smtp.sent for smtp in fake_smtp.instances)
