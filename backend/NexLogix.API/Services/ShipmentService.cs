using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;
using NexLogix.API.DTOs.Shipment;
using NexLogix.API.Models;

namespace NexLogix.API.Services;

public class ShipmentService : IShipmentService
{
    private readonly NexLogixDbContext _db;
    private readonly IHttpClientFactory _httpFactory;
    private readonly ILogger<ShipmentService> _logger;

    public ShipmentService(
        NexLogixDbContext db,
        IHttpClientFactory httpFactory,
        ILogger<ShipmentService> logger)
    {
        _db = db;
        _httpFactory = httpFactory;
        _logger = logger;
    }

    public async Task<IEnumerable<ShipmentDto>> GetShipmentsAsync(int page, int pageSize, string? status, string? hub = null)
    {
        var query = _db.Shipments
            .Include(s => s.Customer)
            .Include(s => s.Hub)
            .Include(s => s.Route)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(s => s.Status == status);

        if (!string.IsNullOrWhiteSpace(hub))
            query = query.Where(s =>
                (s.Hub != null && s.Hub.Name.Contains(hub)) ||
                (s.OriginAddress != null && s.OriginAddress.Contains(hub)));

        return await query
            .OrderByDescending(s => s.RiskScore)
            .ThenByDescending(s => s.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => ToDto(s))
            .ToListAsync();
    }

    public async Task<ShipmentDto> GetByIdAsync(int id)
    {
        var shipment = await _db.Shipments
            .Include(s => s.Customer)
            .Include(s => s.Hub)
            .Include(s => s.Route)
            .FirstOrDefaultAsync(s => s.Id == id)
            ?? throw new KeyNotFoundException($"Shipment {id} not found.");

        return ToDto(shipment);
    }

    public async Task<ShipmentDto> CreateAsync(CreateShipmentDto dto, int userId)
    {
        var shipment = new Shipment
        {
            TrackingNumber     = dto.TrackingNumber,
            ScheduledDelivery  = dto.ScheduledDelivery,
            OriginAddress      = dto.OriginAddress,
            DestinationAddress = dto.DestinationAddress,
            WeightKg           = dto.WeightKg,
            CustomerId         = dto.CustomerId,
            HubId              = dto.HubId,
            RouteId            = dto.RouteId,
            AssignedUserId     = userId,
            Status             = "Pending"
        };

        _db.Shipments.Add(shipment);
        await _db.SaveChangesAsync();

        // Auto-score the newly created shipment via Python ML service (non-blocking if ML is offline)
        await TryScoreShipmentWithMlAsync(shipment);

        return await GetByIdAsync(shipment.Id);
    }

    public async Task UpdateStatusAsync(int id, string status)
    {
        var shipment = await _db.Shipments.FindAsync(id)
            ?? throw new KeyNotFoundException($"Shipment {id} not found.");

        shipment.Status = status;
        if (status == "Delivered") shipment.ActualDelivery = DateTime.UtcNow;

        await _db.SaveChangesAsync();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private async Task TryScoreShipmentWithMlAsync(Shipment shipment)
    {
        try
        {
            var routeStops = shipment.RouteId.HasValue
                ? await _db.Routes
                    .Where(r => r.Id == shipment.RouteId.Value)
                    .Select(r => (int?)r.TotalStops)
                    .FirstOrDefaultAsync()
                : null;

            var scheduledDays = Math.Max(1, (int)Math.Ceiling((shipment.ScheduledDelivery - DateTime.UtcNow).TotalDays));
            var isPeakSeason = shipment.ScheduledDelivery.Month is 11 or 12;

            var requestBody = new
            {
                shipment_id = shipment.Id,
                weight_kg = Math.Max(0.1, shipment.WeightKg ?? 3.5),
                distance_km = (routeStops ?? 20) * 12.0,
                scheduled_days = scheduledDays,
                carrier_on_time_rate = 0.88,
                is_peak_season = isPeakSeason,
                weather_risk_score = 0.15
            };

            var client = _httpFactory.CreateClient("MLService");
            client.Timeout = TimeSpan.FromSeconds(5);

            var response = await client.PostAsJsonAsync("/predict/", requestBody);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("ML service returned {StatusCode} while scoring shipment {ShipmentId}.", response.StatusCode, shipment.Id);
                return;
            }

            var ml = await response.Content.ReadFromJsonAsync<MlCreatePredictionResult>();
            if (ml is null) return;

            var scorePct = ml.RiskScorePct > 0 ? ml.RiskScorePct : Math.Round(ml.RiskScore * 100.0, 1);
            shipment.RiskScore = scorePct;
            shipment.PredictedRiskScore = scorePct;
            shipment.RiskLevel = ml.RiskLevel;

            if (scorePct >= 80.0)
            {
                var factorsText = ml.TopFactors.Count > 0
                    ? string.Join(", ", ml.TopFactors)
                    : "Elevated predictive risk";

                _db.DeliveryExceptions.Add(new DeliveryException
                {
                    ShipmentId = shipment.Id,
                    ExceptionType = "ML High-Risk Alert",
                    Description = $"Auto-flagged by NexLogix ML ({scorePct:F1}% risk). Factors: {factorsText}.",
                    Status = "Open",
                    ReportedAt = DateTime.UtcNow
                });
            }

            await _db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not auto-score shipment {ShipmentId} via ML service.", shipment.Id);
        }
    }

    private static ShipmentDto ToDto(Shipment s) => new(
        s.Id, s.TrackingNumber, s.Status, s.ScheduledDelivery,
        s.ActualDelivery, s.OriginAddress, s.DestinationAddress,
        s.WeightKg, s.RiskScore, s.RiskLevel,
        s.CustomerId, s.Customer?.Name ?? string.Empty,
        s.HubId, s.Hub?.Name,
        s.RouteId, s.Route?.RouteCode, s.Route?.DriverName
    );
}

internal sealed class MlCreatePredictionResult
{
    [JsonPropertyName("risk_score")]
    public double RiskScore { get; set; }

    [JsonPropertyName("risk_score_pct")]
    public double RiskScorePct { get; set; }

    [JsonPropertyName("risk_level")]
    public string RiskLevel { get; set; } = "Stable";

    [JsonPropertyName("top_factors")]
    public List<string> TopFactors { get; set; } = new();
}
