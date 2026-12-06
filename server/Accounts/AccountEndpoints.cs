using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace DailyTracker.Accounts;

internal static class AccountEndpoints
{
    public static void MapAccounts(this RouteGroupBuilder api)
    {
        var group = api.MapGroup("/account");
        group.MapGet("/session", (HttpContext http, IAntiforgery antiforgery) => Results.Ok(new
        {
            email = http.User.FindFirstValue(ClaimTypes.Email),
            csrfToken = antiforgery.GetAndStoreTokens(http).RequestToken
        }));
        group.MapPost("/register", RegisterAsync).RequireRateLimiting("credentials");
        group.MapPost("/login", LoginAsync).RequireRateLimiting("credentials");
        group.MapPost("/logout", async (SignInManager<IdentityUser> signIn) =>
        {
            await signIn.SignOutAsync();
            return Results.NoContent();
        }).RequireAuthorization();
    }

    private static async Task<IResult> RegisterAsync(
        Credentials input, UserManager<IdentityUser> users, SignInManager<IdentityUser> signIn)
    {
        var email = input.Email?.Trim();
        if (!IsValidEmail(email) || input.Password is not { Length: >= 8 and <= 128 } password)
        {
            return Results.Problem("Enter a valid email address and a password between 8 and 128 characters.", statusCode: 400);
        }

        var user = new IdentityUser { UserName = email, Email = email };
        try
        {
            var result = await users.CreateAsync(user, password);
            if (!result.Succeeded)
            {
                return result.Errors.Any(error => error.Code == nameof(IdentityErrorDescriber.DuplicateUserName))
                    ? DuplicateAccount()
                    : Results.Problem("Check your email address and password.", statusCode: 400);
            }
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "UserNameIndex" })
        {
            return DuplicateAccount();
        }

        await signIn.SignInAsync(user, isPersistent: false);
        return Results.NoContent();
    }

    private static async Task<IResult> LoginAsync(Credentials input, SignInManager<IdentityUser> signIn)
    {
        var email = input.Email?.Trim();
        if (IsValidEmail(email) && input.Password is { Length: > 0 and <= 128 } password)
        {
            var result = await signIn.PasswordSignInAsync(email!, password, isPersistent: false, lockoutOnFailure: true);
            if (result.Succeeded)
            {
                return Results.NoContent();
            }
        }

        return Results.Problem("Could not sign in. Check your email and password or try again later.", statusCode: 401);
    }

    private static bool IsValidEmail(string? email) =>
        email is { Length: > 0 and <= 254 } && new EmailAddressAttribute().IsValid(email);

    private static IResult DuplicateAccount() =>
        Results.Problem("An account with this email address already exists.", statusCode: 409);

    internal sealed record Credentials(string? Email, string? Password);
}
