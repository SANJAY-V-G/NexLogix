using System.Net;
using System.Net.Mail;

namespace NexLogix.API.Services;

public class EmailService : IEmailService
{
    private readonly IConfiguration _config;
    private readonly ILogger<EmailService> _logger;

    public EmailService(IConfiguration config, ILogger<EmailService> logger)
    {
        _config = config;
        _logger = logger;
    }

    public async Task<bool> SendSmartLinkEmailAsync(
        string recipientEmail,
        string recipientName,
        string trackingNumber,
        string exceptionType,
        string description,
        string smartLinkUrl)
    {
        var smtpHost = _config["Email:SmtpHost"] ?? "smtp.gmail.com";
        var smtpPort = int.Parse(_config["Email:SmtpPort"] ?? "587");
        var enableSsl = bool.Parse(_config["Email:EnableSsl"] ?? "true");
        var senderName = _config["Email:SenderName"] ?? "NexLogix Logistics";
        var senderEmail = _config["Email:SenderEmail"] ?? "notifications@nexlogix.io";
        var username = _config["Email:SmtpUsername"];
        var password = _config["Email:SmtpPassword"];

        // If credentials are placeholders, log clearly and simulate gracefully
        if (string.IsNullOrWhiteSpace(username) || 
            string.IsNullOrWhiteSpace(password) || 
            username.Contains("your-gmail") || 
            password.Contains("your-16-char"))
        {
            _logger.LogWarning("Gmail SMTP credentials not configured in appsettings.json. Simulated email dispatch to {Email} for parcel {Tracking}.", recipientEmail, trackingNumber);
            return true;
        }

        try
        {
            using var client = new SmtpClient(smtpHost, smtpPort)
            {
                EnableSsl = enableSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
                UseDefaultCredentials = false,
                Credentials = new NetworkCredential(username, password),
                Timeout = 15000
            };

            var htmlBody = $@"
<!DOCTYPE html>
<html>
<head>
  <meta charset=""utf-8"">
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #120704; color: #FAF5EF; margin: 0; padding: 24px; }}
    .container {{ max-width: 580px; margin: 0 auto; background-color: #1F0E0A; border: 1px solid #4A281E; border-radius: 16px; overflow: hidden; }}
    .header {{ background-color: #2D140E; padding: 24px 32px; border-bottom: 2px solid #FFB500; }}
    .brand {{ font-size: 20px; font-weight: 900; color: #FFB500; letter-spacing: 1px; }}
    .content {{ padding: 32px; }}
    .tracking {{ display: inline-block; padding: 4px 10px; background-color: #351C15; border: 1px solid #4A281E; border-radius: 6px; font-family: monospace; font-size: 14px; font-weight: bold; color: #FFB500; margin-bottom: 16px; }}
    .alert-box {{ background-color: #2D120B; border-left: 4px solid #EF4444; padding: 16px; border-radius: 8px; margin: 20px 0; }}
    .alert-title {{ font-size: 14px; font-weight: bold; color: #FCA5A5; margin-bottom: 4px; }}
    .alert-desc {{ font-size: 13px; color: #FED7AA; line-height: 1.5; }}
    .btn {{ display: inline-block; background-color: #FFB500; color: #170D0A; font-weight: 800; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 10px; margin: 24px 0 16px 0; text-align: center; }}
    .footer {{ padding: 20px 32px; background-color: #170A07; border-top: 1px solid #351C15; font-size: 11px; color: #A88B82; line-height: 1.5; }}
  </style>
</head>
<body>
  <div class=""container"">
    <div class=""header"">
      <div class=""brand"">NEXLOGIX &middot; PREDICTIVE OPERATIONS</div>
    </div>
    <div class=""content"">
      <div class=""tracking"">{trackingNumber}</div>
      <h2 style=""margin: 0 0 12px 0; font-size: 20px; color: #FFFFFF;"">Delivery Update for {recipientName}</h2>
      <p style=""font-size: 14px; color: #E8D5D0; line-height: 1.6;"">
        Our automated telemetry system detected an issue along your driver's active route corridor that requires your confirmation.
      </p>

      <div class=""alert-box"">
        <div class=""alert-title"">{exceptionType} Anomaly Detected</div>
        <div class=""alert-desc"">{description}</div>
      </div>

      <p style=""font-size: 14px; color: #E8D5D0; line-height: 1.6;"">
        Please tap below to provide gate access, reroute to a secure 24/7 parcel locker, or authorize a digital waiver drop:
      </p>

      <a href=""{smartLinkUrl}"" class=""btn"" target=""_blank"">Open Smart Link Resolution Portal &rarr;</a>

      <p style=""font-size: 12px; color: #A88B82;"">
        Direct link: <a href=""{smartLinkUrl}"" style=""color: #FFB500;"">{smartLinkUrl}</a>
      </p>
    </div>
    <div class=""footer"">
      This is an automated notification from NexLogix B2B Predictive Operations.<br>
      Recipient: {recipientEmail} &middot; Tracking ID: {trackingNumber}
    </div>
  </div>
</body>
</html>";

            using var message = new MailMessage
            {
                From = new MailAddress(senderEmail, senderName),
                Subject = $"[Action Required] Delivery update for shipment {trackingNumber} - {exceptionType}",
                Body = htmlBody,
                IsBodyHtml = true
            };

            message.To.Add(new MailAddress(recipientEmail, recipientName));

            await client.SendMailAsync(message);
            _logger.LogInformation("Real Gmail SMTP email successfully dispatched to {Email} for shipment {Tracking}", recipientEmail, trackingNumber);
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to send Gmail SMTP email to {Email}", recipientEmail);
            throw;
        }
    }
}
