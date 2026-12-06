namespace DailyTracker.Habits;

internal sealed class Habit
{
    public Guid Id { get; init; }
    public required string OwnerId { get; init; }
    public required string Title { get; init; }
    public DateOnly StartDate { get; init; }
    public bool IsTask { get; init; }
    public List<Completion> Completions { get; } = [];
}

internal sealed class Completion
{
    public Guid HabitId { get; init; }
    public DateOnly Date { get; init; }
}
