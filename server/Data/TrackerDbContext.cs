using DailyTracker.Habits;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace DailyTracker.Data;

internal sealed class TrackerDbContext(DbContextOptions<TrackerDbContext> options)
    : IdentityUserContext<IdentityUser>(options)
{
    public DbSet<Habit> Habits => Set<Habit>();
    public DbSet<Completion> Completions => Set<Completion>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);

        model.Entity<Habit>(habit =>
        {
            habit.Property(item => item.Title).HasMaxLength(80);
            habit.Property(item => item.IsTask).HasColumnName("IsOneTime").HasDefaultValue(false);
            habit.HasIndex(item => new { item.OwnerId, item.Id });
            habit.HasOne<IdentityUser>().WithMany().HasForeignKey(item => item.OwnerId);
        });

        model.Entity<Completion>(completion =>
        {
            completion.HasKey(item => new { item.HabitId, item.Date });
            completion.HasOne<Habit>().WithMany(item => item.Completions)
                .HasForeignKey(item => item.HabitId);
        });
    }
}
