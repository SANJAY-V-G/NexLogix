using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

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

    public PredictionsController(IHttpClientFactory httpFactory)
    {
        _httpFactory = httpFactory;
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

    private ObjectResult ServiceUnavailable(object value) =>
        StatusCode(503, value);
}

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
