using System.Globalization;
using System.Text.Json;
using Android.App;
using Android.Content;
using AndroidX.Core.App;

namespace Tsnx.Platforms.Android;

/// <summary>Un rappel tel qu'envoyé par l'interface : id stable, date-heure locale « AAAA-MM-JJTHH:MM ».</summary>
public sealed class ReminderItem
{
    public int Id { get; set; }
    public string At { get; set; } = "";
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
}

/// <summary>
/// Notifications programmées avec AlarmManager : elles arrivent même application fermée.
/// La liste est conservée pour être reprogrammée après un redémarrage ou un changement d'heure.
/// </summary>
public static class ReminderScheduler
{
    public const string ChannelId = "tsnx_reminders";
    private const string PrefsName = "tsnx_reminders";
    private const string PrefsKey = "items";
    private const string Action = "com.tsnx.app.REMINDER";
    private static readonly JsonSerializerOptions Json = new() { PropertyNameCaseInsensitive = true };

    public static void Replace(Context ctx, string json)
    {
        var items = Parse(json);
        var prefs = ctx.GetSharedPreferences(PrefsName, FileCreationMode.Private)!;
        var previous = Parse(prefs.GetString(PrefsKey, "[]") ?? "[]");
        var alarms = (AlarmManager)ctx.GetSystemService(Context.AlarmService)!;
        foreach (var old in previous)
            alarms.Cancel(PendingFor(ctx, old));
        prefs.Edit()!.PutString(PrefsKey, JsonSerializer.Serialize(items))!.Apply();
        foreach (var item in items)
            Schedule(ctx, alarms, item);
    }

    /// <summary>Après redémarrage, mise à jour de l'app ou changement d'heure : reprogramme les rappels à venir.</summary>
    public static void Restore(Context ctx)
    {
        var prefs = ctx.GetSharedPreferences(PrefsName, FileCreationMode.Private)!;
        var items = Parse(prefs.GetString(PrefsKey, "[]") ?? "[]");
        var alarms = (AlarmManager)ctx.GetSystemService(Context.AlarmService)!;
        foreach (var item in items)
            Schedule(ctx, alarms, item);
    }

    private static List<ReminderItem> Parse(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<ReminderItem>>(json, Json) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static void Schedule(Context ctx, AlarmManager alarms, ReminderItem item)
    {
        if (!DateTime.TryParseExact(item.At, "yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var local))
            return;
        var when = new DateTimeOffset(local).ToUnixTimeMilliseconds();
        if (when <= DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())
            return;
        var pending = PendingFor(ctx, item);
        if (OperatingSystem.IsAndroidVersionAtLeast(31) && !alarms.CanScheduleExactAlarms())
            alarms.SetAndAllowWhileIdle(AlarmType.RtcWakeup, when, pending); // à quelques minutes près
        else
            alarms.SetExactAndAllowWhileIdle(AlarmType.RtcWakeup, when, pending);
    }

    private static PendingIntent PendingFor(Context ctx, ReminderItem item)
    {
        var intent = new Intent(ctx, typeof(ReminderReceiver));
        intent.SetAction(Action);
        intent.PutExtra("id", item.Id);
        intent.PutExtra("title", item.Title);
        intent.PutExtra("body", item.Body);
        return PendingIntent.GetBroadcast(ctx, item.Id, intent, PendingIntentFlags.UpdateCurrent | PendingIntentFlags.Immutable)!;
    }

    public static void EnsureChannel(Context ctx)
    {
        if (!OperatingSystem.IsAndroidVersionAtLeast(26)) return;
        var manager = (NotificationManager)ctx.GetSystemService(Context.NotificationService)!;
        if (manager.GetNotificationChannel(ChannelId) is not null) return;
        var channel = new NotificationChannel(ChannelId, "Rappels", NotificationImportance.High)
        {
            Description = "To-do avec heure et rappel du soir",
        };
        manager.CreateNotificationChannel(channel);
    }
}

[BroadcastReceiver(Enabled = true, Exported = false)]
public class ReminderReceiver : BroadcastReceiver
{
    public override void OnReceive(Context? context, Intent? intent)
    {
        if (context is null || intent is null) return;
        ReminderScheduler.EnsureChannel(context);
        var id = intent.GetIntExtra("id", 1);
        var title = intent.GetStringExtra("title") ?? "tsnx";
        var body = intent.GetStringExtra("body") ?? "";

        var open = context.PackageManager?.GetLaunchIntentForPackage(context.PackageName ?? "com.tsnx.app") ?? new Intent();
        open.SetFlags(ActivityFlags.NewTask | ActivityFlags.ClearTop | ActivityFlags.SingleTop);
        var content = PendingIntent.GetActivity(context, 0, open, PendingIntentFlags.UpdateCurrent | PendingIntentFlags.Immutable);

        var notification = new NotificationCompat.Builder(context, ReminderScheduler.ChannelId)
            .SetSmallIcon(Resource.Drawable.ic_stat_tsnx)!
            .SetColor(unchecked((int)0xFFFF0F57))!
            .SetContentTitle(title)!
            .SetContentText(body)!
            .SetStyle(new NotificationCompat.BigTextStyle().BigText(body)!)!
            .SetAutoCancel(true)!
            .SetContentIntent(content)!
            .SetPriority(NotificationCompat.PriorityHigh)!
            .Build()!;

        var manager = NotificationManagerCompat.From(context);
        if (manager is null || !manager.AreNotificationsEnabled()) return;
        try
        {
            manager.Notify(id, notification);
        }
        catch (Java.Lang.SecurityException)
        {
            // Permission retirée entre-temps : rien à faire.
        }
    }
}

[BroadcastReceiver(Enabled = true, Exported = true)]
[IntentFilter([Intent.ActionBootCompleted, Intent.ActionMyPackageReplaced, Intent.ActionTimeChanged, Intent.ActionTimezoneChanged])]
public class RescheduleReceiver : BroadcastReceiver
{
    public override void OnReceive(Context? context, Intent? intent)
    {
        if (context is not null) ReminderScheduler.Restore(context);
    }
}
