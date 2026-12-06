using System.Security.Claims;
using DailyTracker.Data;
using Microsoft.EntityFrameworkCore;

namespace DailyTracker.Habits;

internal static class HabitEndpoints
{
    public static void MapHabits(this RouteGroupBuilder api)
    {
        var group = api.MapGroup("/habits").RequireAuthorization();
        group.MapGet("/", ListAsync);
        group.MapPost("/", CreateAsync);
        group.MapPut("/{id:guid}/completions/{date}", SetCompletionAsync);
        group.MapDelete("/{id:guid}", DeleteAsync);
    }

    private static async Task<IResult> ListAsync(DateOnly from, ClaimsPrincipal user,
        TrackerDbContext db, CancellationToken cancellation)
    {
        if (from > DateOnly.MaxValue.AddDays(-6))
        {
            return Results.BadRequest();
        }

        var through = from.AddDays(6);
        var habits = await OwnedBy(db, user).AsNoTracking()
            .Where(habit => habit.StartDate >= from && habit.StartDate <= through)
            .OrderBy(habit => habit.StartDate).ThenBy(habit => habit.Title).ThenBy(habit => habit.Id)
            .Select(habit => new HabitView(habit.Id, habit.Title, habit.StartDate, habit.IsTask,
                habit.Completions.Where(item => item.Date == habit.StartDate)
                    .Select(item => item.Date).ToArray()))
            .ToListAsync(cancellation);
        return Results.Ok(habits);
    }

    private static async Task<IResult> CreateAsync(NewHabit input, ClaimsPrincipal user,
        TrackerDbContext db, CancellationToken cancellation)
    {
        var title = input.Title?.Trim();
        if (title is not { Length: > 0 and <= 80 } || title.Any(char.IsControl)
            || input.StartDate is null || input.StartDate.Value.Year is < 2000 or > 2100)
        {
            return Results.Problem("Enter a title between 1 and 80 characters and select a valid date.", statusCode: 400);
        }

        var habit = new Habit
        {
            Id = Guid.NewGuid(),
            OwnerId = OwnerId(user),
            Title = title,
            StartDate = input.StartDate.Value,
            IsTask = input.IsTask
        };
        db.Habits.Add(habit);
        await db.SaveChangesAsync(cancellation);
        return Results.Json(new HabitView(habit.Id, habit.Title, habit.StartDate, habit.IsTask, []), statusCode: 201);
    }

    private static async Task<IResult> SetCompletionAsync(Guid id, DateOnly date, CompletionChange input,
        ClaimsPrincipal user, TrackerDbContext db, CancellationToken cancellation)
    {
        if (input.Completed is null || date.Year is < 2000 or > 2100)
        {
            return Results.BadRequest();
        }

        var ownerId = OwnerId(user);
        if (!await OwnedBy(db, user).AnyAsync(habit => habit.Id == id && habit.StartDate == date, cancellation))
        {
            return Results.NotFound();
        }

        if (input.Completed.Value)
        {
            // Lock the parent against a concurrent delete for the duration of this statement.
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO "Completions" ("HabitId", "Date")
                SELECT "Id", {date} FROM "Habits"
                WHERE "Id" = {id} AND "OwnerId" = {ownerId} AND "StartDate" = {date}
                FOR KEY SHARE
                ON CONFLICT ("HabitId", "Date") DO NOTHING
                """, cancellation);
        }
        else
        {
            await db.Completions.Where(item => item.HabitId == id && item.Date == date)
                .ExecuteDeleteAsync(cancellation);
        }

        return Results.NoContent();
    }

    private static async Task<IResult> DeleteAsync(Guid id, ClaimsPrincipal user,
        TrackerDbContext db, CancellationToken cancellation)
    {
        var deleted = await OwnedBy(db, user).Where(habit => habit.Id == id).ExecuteDeleteAsync(cancellation);
        return deleted > 0 ? Results.NoContent() : Results.NotFound();
    }

    private static IQueryable<Habit> OwnedBy(TrackerDbContext db, ClaimsPrincipal user)
    {
        var owner = OwnerId(user);
        return db.Habits.Where(habit => habit.OwnerId == owner);
    }

    private static string OwnerId(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;

    internal sealed record NewHabit(string? Title, DateOnly? StartDate, bool IsTask = false);
    internal sealed record CompletionChange(bool? Completed);
    private sealed record HabitView(Guid Id, string Title, DateOnly StartDate, bool IsTask, DateOnly[] CompletedDates);
}
