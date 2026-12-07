using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NexLogix.API.Data;

namespace NexLogix.API.Controllers;

/// <summary>
/// Proxies delivery risk prediction requests to the Python FastAPI ML service.
/// Normalizes response fields to match the React dashboard contract.
/// </summary>
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class PredictionsController : ControllerBase
{
    private readonly IHttpClientFactory _httpFactory;
    private readonly NexLogixDbContext _db;

    public PredictionsController(IHttpClientFactory httpFactory, NexLogixDbContext db)
    {
        _httpFactory = httpFactory;
        _db = db;
    }

    /// <summary>Get delivery risk prediction for a shipment (normalized 0–100 scale).</summary>
    [HttpGet("{shipmentId:int}")]
    public async Task<IActionResult> GetPrediction(int shipmentId)
    {
        try
        {
            var client   = _httpFactory.CreateClient("MLService");
            var response = await client.GetAsync($"/predict/{shipmentId}");

            if (!response.IsSuccessStatusCode)
                return StatusCode((int)response.StatusCode,
                    new { message = "ML service returned an error." });

            var json = await response.Content.ReadAsStringAsync();
            var ml = JsonSerializer.Deserialize<MlPredictionPayload>(json);

            if (ml is null)
                return StatusCode(502, new { message = "Invalid response from ML service." });

            var scorePct = ml.RiskScorePct > 0 ? ml.RiskScorePct : Math.Round(ml.RiskScore * 100.0, 1);

            return Ok(new
            {
                shipmentId = ml.ShipmentId,
                riskScore  = scorePct,
                riskLevel  = ml.RiskLevel,
                confidence = Math.Round(ml.Confidence * 100.0, 1),
                factors    = ml.TopFactors
            });
        }
        catch (HttpRequestException)
        {
            return ServiceUnavailable(new { message = "ML prediction service is currently unavailable." });
        }
    }

    /// <summary>Trigger closed-loop ML model retraining from live MySQL records.</summary>
    [HttpPost("retrain")]
    public async Task<IActionResult> RetrainModel()
    {
        try
        {
            var client   = _httpFactory.CreateClient("MLService");
            var response = await client.PostAsync("/retrain", null);
            var body     = await response.Content.ReadAsStringAsync();

            if (!response.IsSuccessStatusCode)
                return StatusCode((int)response.StatusCode, new { message = "ML retraining failed.", detail = body });

            return Content(body, "application/json");
        }
        catch (HttpRequestException)
        {
            return ServiceUnavailable(new { message = "ML prediction service is currently unavailable." });
        }
    }

    /// <summary>
    /// Simulate counterfactual route interventions using real MySQL route parcels
    /// and the Python ML model, computing ML-driven expected cost savings.
    /// </summary>
    [HttpPost("simulate")]
    public async Task<IActionResult> SimulateRoute([FromBody] SimulateRouteDto dto)
    {
        try
        {
            var routeCode = (dto.RouteCode ?? "Route R-042")
                .Replace("Route ", "", StringComparison.OrdinalIgnoreCase)
                .Trim();

            // 1. Load real route & parcel data from MySQL
            var routeEntity = await _db.Routes
                .AsNoTracking()
                .FirstOrDefaultAsync(r => r.RouteCode == routeCode);

            var routeShipments = await _db.Shipments
                .Include(s => s.Route)
                .Include(s => s.Exceptions)
                .AsNoTracking()
                .Where(s =>
                    (s.Route != null && s.Route.RouteCode == routeCode) ||
                    (s.OriginAddress != null && s.OriginAddress.Contains(routeCode)))
                .ToListAsync();

            var stopsCount = routeEntity?.TotalStops ?? dto.StopsCount ?? 28;
            var distanceKm = Math.Max(20.0, stopsCount * 12.0);
            var weightKg = routeShipments.Any()
                ? Math.Max(0.5, routeShipments.Average(s => s.WeightKg ?? 4.2))
                : Math.Max(0.5, dto.WeightKg ?? 4.2);

            var openExceptionsCount = routeShipments
                .SelectMany(s => s.Exceptions)
                .Count(e => !string.Equals(e.Status, "Resolved", StringComparison.OrdinalIgnoreCase));

            var delayedCount = routeShipments.Count(s =>
                s.Status.Contains("delay", StringComparison.OrdinalIgnoreCase) ||
                s.Status.Contains("hold", StringComparison.OrdinalIgnoreCase) ||
                s.Status.Contains("backlog", StringComparison.OrdinalIgnoreCase));

            var hasWeatherAlert = routeShipments.Any(s =>
                s.Status.Contains("weather", StringComparison.OrdinalIgnoreCase) ||
                s.Exceptions.Any(e => e.ExceptionType.Contains("Weather", StringComparison.OrdinalIgnoreCase)));

            var isPeak = routeShipments.Any(s => s.ScheduledDelivery.Month is 11 or 12)
                || DateTime.UtcNow.Month is 11 or 12;

            var baselineCarrierRate = Math.Clamp(0.86 - (openExceptionsCount * 0.10) - (delayedCount * 0.05), 0.55, 0.94);
            var baselineWeather = hasWeatherAlert ? 0.85 : 0.25;

            var client = _httpFactory.CreateClient("MLService");

            // Baseline (before interventions)
            var beforeReq = new
            {
                shipment_id = routeShipments.FirstOrDefault()?.Id ?? 0,
                weight_kg = weightKg,
                distance_km = distanceKm,
                scheduled_days = 1,
                carrier_on_time_rate = baselineCarrierRate,
                is_peak_season = isPeak,
                weather_risk_score = baselineWeather
            };

            // Counterfactual (after toggled interventions)
            var adjustedCarrierRate = Math.Min(0.99, baselineCarrierRate
                + (dto.RedirectLocker ? 0.15 : 0.0)
                + (dto.SmartLink ? 0.12 : 0.0)
                + (dto.ShiftCommercial ? 0.03 : 0.0));

            var adjustedDistance = dto.RedirectLocker ? distanceKm * 0.72 : distanceKm;
            var adjustedDays = dto.ShiftCommercial ? 2 : 1;
            var adjustedWeather = dto.RedirectLocker ? Math.Max(0.10, baselineWeather * 0.35) : baselineWeather * 0.85;
            var adjustedPeak = !(dto.RedirectLocker && dto.SmartLink) && isPeak;

            var afterReq = new
            {
                shipment_id = routeShipments.FirstOrDefault()?.Id ?? 0,
                weight_kg = weightKg,
                distance_km = adjustedDistance,
                scheduled_days = adjustedDays,
                carrier_on_time_rate = adjustedCarrierRate,
                is_peak_season = adjustedPeak,
                weather_risk_score = adjustedWeather
            };

            var beforeResp = await client.PostAsJsonAsync("/predict/", beforeReq);
            var afterResp = await client.PostAsJsonAsync("/predict/", afterReq);

            if (!beforeResp.IsSuccessStatusCode || !afterResp.IsSuccessStatusCode)
                return StatusCode(502, new { message = "ML simulation returned an error." });

            var beforeMl = await beforeResp.Content.ReadFromJsonAsync<MlPredictionPayload>();
            var afterMl = await afterResp.Content.ReadFromJsonAsync<MlPredictionPayload>();

            if (beforeMl is null || afterMl is null)
                return StatusCode(502, new { message = "Invalid ML simulation response." });

            var beforePct = Math.Round(beforeMl.RiskScorePct > 0 ? beforeMl.RiskScorePct : beforeMl.RiskScore * 100.0, 1);
            var afterPct = Math.Round(afterMl.RiskScorePct > 0 ? afterMl.RiskScorePct : afterMl.RiskScore * 100.0, 1);
            var deltaPct = Math.Round(afterPct - beforePct, 1);

            // 3. ML-driven Expected Cost & Savings Model
            var activeInterventions = (dto.RedirectLocker ? 1 : 0) + (dto.ShiftCommercial ? 1 : 0) + (dto.SmartLink ? 1 : 0);
            var parcelCount = Math.Max(routeShipments.Count, Math.Max(4, stopsCount / 6));
            var baseDispatchCost = 92.00 + (stopsCount * 1.10);
            const double redeliveryPenaltyPerParcel = 28.50;
            var interventionToolingCost = activeInterventions * 2.75;

            var costBefore = Math.Round(baseDispatchCost + (beforePct / 100.0) * parcelCount * redeliveryPenaltyPerParcel, 2);
            var costAfter = activeInterventions == 0
                ? costBefore
                : Math.Round(baseDispatchCost + (afterPct / 100.0) * parcelCount * redeliveryPenaltyPerParcel + interventionToolingCost, 2);
            var costSavings = Math.Round(Math.Max(0, costBefore - costAfter), 2);

            return Ok(new
            {
                routeCode = dto.RouteCode ?? $"Route {routeCode}",
                routeShipmentsCount = routeShipments.Count,
                riskBeforePct = beforePct,
                riskAfterPct = afterPct,
                riskDeltaPct = deltaPct,
                confidenceAfterPct = Math.Round(afterMl.Confidence * 100.0, 1),
                factorsAfter = afterMl.TopFactors,
                costBefore = $"${costBefore:F2}",
                costAfter = $"${costAfter:F2}",
                costDelta = costSavings > 0 ? $"+${costSavings:F2} Net Savings" : "$0.00 Net Savings",
                mlPowered = true
            });
        }
        catch (HttpRequestException)
        {
            return ServiceUnavailable(new { message = "ML prediction service is currently unavailable." });
        }
    }

    private ObjectResult ServiceUnavailable(object value) =>
        StatusCode(503, value);
}

public record SimulateRouteDto(
    string? RouteCode,
    bool RedirectLocker,
    bool ShiftCommercial,
    bool SmartLink,
    double? WeightKg = null,
    int? StopsCount = null
);

internal sealed class MlPredictionPayload
{
    [JsonPropertyName("shipment_id")]
    public int ShipmentId { get; set; }

    [JsonPropertyName("risk_score")]
    public double RiskScore { get; set; }

    [JsonPropertyName("risk_score_pct")]
    public double RiskScorePct { get; set; }

    [JsonPropertyName("risk_level")]
    public string RiskLevel { get; set; } = "Stable";

    [JsonPropertyName("confidence")]
    public double Confidence { get; set; }

    [JsonPropertyName("top_factors")]
    public List<string> TopFactors { get; set; } = new();
}
