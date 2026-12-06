using System.Threading.RateLimiting;
using DailyTracker.Accounts;
using DailyTracker.Data;
using DailyTracker.Habits;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

const string initFlag = "--init-db";
var initializeDatabase = args.Contains(initFlag, StringComparer.Ordinal);
var builder = WebApplication.CreateBuilder(args.Where(arg => arg != initFlag).ToArray());
var connectionString = builder.Configuration.GetConnectionString("Tracker")
    ?? throw new InvalidOperationException("Configure ConnectionStrings:Tracker.");

builder.Services.AddDbContext<TrackerDbContext>(options => options.UseNpgsql(connectionString));
builder.Services.AddIdentityCore<IdentityUser>(options =>
{
    // Identity uses its unique username index. The normalized email doubles as the username.
    options.Password.RequiredLength = 8;
    options.Password.RequireDigit = false;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireLowercase = false;
    options.User.AllowedUserNameCharacters = null;
})
    .AddEntityFrameworkStores<TrackerDbContext>()
    .AddSignInManager();
builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "DailyTracker.Session";
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});
builder.Services.AddAuthorization();
builder.Services.AddAntiforgery(options =>
{
    options.HeaderName = "X-CSRF-TOKEN";
    options.Cookie.SecurePolicy = builder.Environment.IsDevelopment()
        ? CookieSecurePolicy.SameAsRequest
        : CookieSecurePolicy.Always;
});
builder.Services.AddProblemDetails();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("credentials", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 12, Window = TimeSpan.FromMinutes(1) }));
});

var app = builder.Build();

if (initializeDatabase)
{
    await using var scope = app.Services.CreateAsyncScope();
    var database = scope.ServiceProvider.GetRequiredService<TrackerDbContext>().Database;
    await database.EnsureCreatedAsync();
    // Existing tracker databases predate the one-time task flag.
    await database.ExecuteSqlRawAsync("""
        ALTER TABLE "Habits" ADD COLUMN IF NOT EXISTS "IsOneTime" boolean NOT NULL DEFAULT false
        """);
    return;
}

app.UseExceptionHandler();
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

var api = app.MapGroup("/api").AddEndpointFilter(async (context, next) =>
{
    var http = context.HttpContext;
    http.Response.Headers.CacheControl = "no-store";
    if (!HttpMethods.IsGet(http.Request.Method))
    {
        var antiforgery = http.RequestServices.GetRequiredService<IAntiforgery>();
        if (!await antiforgery.IsRequestValidAsync(http))
        {
            return Results.Problem("Refresh the page and try again.", statusCode: 400);
        }
    }

    return await next(context);
});
api.MapAccounts();
api.MapHabits();
app.Run();
