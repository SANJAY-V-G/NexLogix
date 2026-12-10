using NexLogix.API.Data;
using NexLogix.API.Services;
using NexLogix.API.Middleware;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using System.Text;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

// ─────────────────────────────────────────────
// 1. Database — MySQL (local Dev) or PostgreSQL (Production)
// ─────────────────────────────────────────────
var rawConnection = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
    ?? Environment.GetEnvironmentVariable("DATABASE_URL")
    ?? builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("Database connection string is not configured.");

var configuredProvider = builder.Configuration["Database:Provider"];
var useMySql = string.Equals(configuredProvider, "MySql", StringComparison.OrdinalIgnoreCase)
    || (!string.Equals(configuredProvider, "Postgres", StringComparison.OrdinalIgnoreCase)
        && !rawConnection.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
        && !rawConnection.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
        && rawConnection.Contains("Server=", StringComparison.OrdinalIgnoreCase));

builder.Services.AddDbContext<NexLogixDbContext>(options =>
{
    if (useMySql)
    {
        options.UseMySql(rawConnection, ServerVersion.AutoDetect(rawConnection));
    }
    else
    {
        options.UseNpgsql(NormalizePostgresConnectionString(rawConnection));
    }
});

// ─────────────────────────────────────────────
// 2. Authentication — JWT Bearer
// ─────────────────────────────────────────────
var jwtSecret = builder.Configuration["Jwt:Secret"]
    ?? throw new InvalidOperationException("JWT secret is not configured.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer           = true,
            ValidateAudience         = true,
            ValidateLifetime         = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer              = builder.Configuration["Jwt:Issuer"],
            ValidAudience            = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey         = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
        };
    });

builder.Services.AddAuthorization();

// ─────────────────────────────────────────────
// 3. CORS — allow React dev server & deployed Vercel frontend
// ─────────────────────────────────────────────
var allowedOrigins = new List<string>
{
    "http://localhost:5173",   // Vite dev
    "http://localhost:3000"    // fallback
};

var configuredFrontend = builder.Configuration["Frontend:BaseUrl"];
if (!string.IsNullOrWhiteSpace(configuredFrontend))
    allowedOrigins.Add(configuredFrontend.TrimEnd('/'));

var extraOrigins = builder.Configuration["Cors:AllowedOrigins"];
if (!string.IsNullOrWhiteSpace(extraOrigins))
{
    allowedOrigins.AddRange(
        extraOrigins.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(o => o.TrimEnd('/')));
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
        policy.WithOrigins(allowedOrigins.Distinct().ToArray())
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials());
});

// ─────────────────────────────────────────────
// 4. Business services (DI)
// ─────────────────────────────────────────────
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IShipmentService, ShipmentService>();
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddScoped<IDriverChangeService, DriverChangeService>();

// HttpClient for calling the Python ML (FastAPI) service
builder.Services.AddHttpClient("MLService", client =>
{
    var mlBase = builder.Configuration["MLService:BaseUrl"] ?? "http://localhost:8000";
    client.BaseAddress = new Uri(mlBase);
});

// HttpClient for Resend transactional email API (HTTPS port 443)
builder.Services.AddHttpClient("Resend", client =>
{
    client.BaseAddress = new Uri("https://api.resend.com/");
    client.Timeout = TimeSpan.FromSeconds(15);
});

// ─────────────────────────────────────────────
// 5. Controllers + Swagger
// ─────────────────────────────────────────────
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "NexLogix API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        In   = ParameterLocation.Header,
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

// ─────────────────────────────────────────────
var app = builder.Build();
// ─────────────────────────────────────────────

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseMiddleware<ErrorHandlingMiddleware>();
if (app.Environment.IsDevelopment())
{
    app.UseHttpsRedirection();
}
app.UseCors("FrontendPolicy");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// Apply EF Core migrations & seed initial operational data on startup
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<NexLogixDbContext>();
    await DbInitializer.SeedAsync(db);
}

app.Run();

static string NormalizePostgresConnectionString(string raw)
{
    if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
        !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        return raw;
    }

    var uri = new Uri(raw);
    var userInfo = uri.UserInfo.Split(':', 2);
    var username = Uri.UnescapeDataString(userInfo[0]);
    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
    var database = uri.AbsolutePath.TrimStart('/');
    var port = uri.Port > 0 ? uri.Port : 5432;

    return $"Host={uri.Host};Port={port};Database={database};Username={username};Password={password};SSL Mode=Require;Trust Server Certificate=true";
}
