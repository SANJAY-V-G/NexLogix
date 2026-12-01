namespace NexLogix.API.Services;

public interface IEmailService
{
    Task<bool> SendSmartLinkEmailAsync(string recipientEmail, string recipientName, string trackingNumber, string exceptionType, string description, string smartLinkUrl);
}
