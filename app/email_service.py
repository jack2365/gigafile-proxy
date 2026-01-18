import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import asyncio
from functools import partial

class EmailService:
    def __init__(self, smtp_server: str, smtp_port: int, username: str, password: str):
        self.smtp_server = smtp_server
        self.smtp_port = int(smtp_port)
        self.username = username
        self.password = password

    async def send_email(self, recipient: str, subject: str, body: str):
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            partial(self._send_email_sync, recipient, subject, body)
        )

    def _send_email_sync(self, recipient: str, subject: str, body: str):
        try:
            msg = MIMEMultipart()
            msg['From'] = self.username
            msg['To'] = recipient
            msg['Subject'] = subject

            msg.attach(MIMEText(body, 'plain'))

            with smtplib.SMTP(self.smtp_server, self.smtp_port) as server:
                server.starttls()
                server.login(self.username, self.password)
                server.send_message(msg)
            
            print(f"Email sent to {recipient}")
            return True
        except Exception as e:
            print(f"Failed to send email to {recipient}: {e}")
            return False
