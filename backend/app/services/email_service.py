"""Outgoing email over SMTP; logs the message instead when ``SMTP_HOST`` is empty."""

import logging
import smtplib
from email.message import EmailMessage

from app.config import settings
from app.exceptions import AppException

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 20


class EmailDeliveryError(AppException):
    """The SMTP server could not deliver the message (502)."""

    def __init__(self, message: str = "Email could not be sent") -> None:
        super().__init__(message, "EMAIL_ERROR", 502)


def send_email(
    to: str,
    subject: str,
    body: str,
    attachments: list[tuple[str, bytes, str]] | None = None,
) -> None:
    """
    Send a plain-text email with optional attachments.

    When ``settings.SMTP_HOST`` is empty the email is not sent; the recipient,
    subject and attachment sizes are logged at INFO level instead.

    Args:
        to: Recipient address
        subject: Subject line
        body: Plain-text body
        attachments: ``(filename, content, mime_type)`` tuples,
            e.g. ``("INV-0001.pdf", b"...", "application/pdf")``

    Raises:
        EmailDeliveryError: SMTP connection, authentication or delivery failed
    """
    attachments = attachments or []
    if not settings.SMTP_HOST:
        sizes = ", ".join(f"{name} ({len(content)} bytes)" for name, content, _ in attachments)
        logger.info(
            "SMTP_HOST not set; email not sent. to=%s subject=%r attachments=[%s]",
            to,
            subject,
            sizes,
        )
        return

    try:
        message = EmailMessage()
        message["From"] = settings.SMTP_FROM
        message["To"] = to
        message["Subject"] = subject
    except ValueError as exc:  # e.g. CR/LF in a header value
        logger.error("Refusing to build email to %s: invalid header (%s)", to, exc)
        raise EmailDeliveryError() from exc
    message.set_content(body)
    for filename, content, mime_type in attachments:
        maintype, _, subtype = mime_type.partition("/")
        message.add_attachment(
            content,
            maintype=maintype or "application",
            subtype=subtype or "octet-stream",
            filename=filename,
        )

    try:
        smtp_class = smtplib.SMTP_SSL if settings.SMTP_PORT == 465 else smtplib.SMTP
        with smtp_class(
            settings.SMTP_HOST, settings.SMTP_PORT, timeout=SMTP_TIMEOUT_SECONDS
        ) as smtp:
            if smtp_class is smtplib.SMTP:
                smtp.ehlo()
                if smtp.has_extn("starttls"):
                    smtp.starttls()
                    smtp.ehlo()
                elif settings.SMTP_USER:
                    # Never send credentials over an unencrypted connection.
                    raise smtplib.SMTPException("Server does not offer STARTTLS")
            if settings.SMTP_USER:
                smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        logger.error("Failed to send email to %s: %s", to, exc)
        raise EmailDeliveryError() from exc
    logger.info("Email sent to %s (subject=%r)", to, subject)
