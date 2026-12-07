using System.Text.Json;

namespace Tsnx;

/// <summary>
/// Méthodes appelables depuis l'interface web : window.HybridWebView.InvokeDotNet('Nom', [args]).
/// Toutes les valeurs transitent en chaînes (JSON si besoin), ce qui reste sûr après élagage.
/// Les appels arrivent sur un fil d'arrière-plan : toute action d'interface repasse par le fil principal.
/// </summary>
public class NativeBridge(MainPage page)
{
    private static string BackupDir => Path.Combine(FileSystem.AppDataDirectory, "backup");
    private static string BackupFile => Path.Combine(BackupDir, "tsnx-backup.json");

    public string AppInfo() =>
        JsonSerializer.Serialize(new Dictionary<string, string>
        {
            ["version"] = Microsoft.Maui.ApplicationModel.AppInfo.Current.VersionString,
            ["build"] = Microsoft.Maui.ApplicationModel.AppInfo.Current.BuildString,
        });

    /// <summary>
    /// Copie native des données (dossier privé de l'app, inclus dans la sauvegarde Google de l'appareil).
    /// Écriture atomique : fichier temporaire puis remplacement, avec conservation de la version précédente.
    /// </summary>
    public async Task<string> SaveBackup(string json)
    {
        if (string.IsNullOrWhiteSpace(json) || !json.TrimStart().StartsWith('{'))
            return "ignored";
        Directory.CreateDirectory(BackupDir);
        var tmp = BackupFile + ".tmp";
        await File.WriteAllTextAsync(tmp, json);
        if (File.Exists(BackupFile))
            File.Copy(BackupFile, BackupFile + ".prev", overwrite: true);
        File.Move(tmp, BackupFile, overwrite: true);
        return "ok";
    }

    public async Task<string> LoadBackup()
    {
        foreach (var f in new[] { BackupFile, BackupFile + ".prev" })
        {
            if (!File.Exists(f)) continue;
            var text = await File.ReadAllTextAsync(f);
            if (!string.IsNullOrWhiteSpace(text)) return text;
        }
        return "";
    }

    public async Task<string> ShareText(string title, string text)
    {
        await MainThread.InvokeOnMainThreadAsync(() => Share.Default.RequestAsync(new ShareTextRequest { Title = title, Text = text }));
        return "ok";
    }

    /// <summary>Export : écrit le fichier dans le cache puis ouvre la feuille de partage (Drive, Fichiers, e-mail…).</summary>
    public async Task<string> ShareFile(string name, string content, string mime)
    {
        var safe = string.Concat(name.Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
        var dir = Path.Combine(FileSystem.CacheDirectory, "export");
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, safe);
        await File.WriteAllTextAsync(path, content);
        await MainThread.InvokeOnMainThreadAsync(() =>
            Share.Default.RequestAsync(new ShareFileRequest { Title = safe, File = new ShareFile(path, mime) }));
        return "ok";
    }

    /// <summary>Import : sélecteur de fichiers système. Renvoie {"name","content"} ou "" si annulé.</summary>
    public async Task<string> PickFile()
    {
        var types = new FilePickerFileType(new Dictionary<DevicePlatform, IEnumerable<string>>
        {
            [DevicePlatform.Android] = new[] { "application/json", "text/plain", "application/octet-stream" },
        });
        var result = await MainThread.InvokeOnMainThreadAsync(() =>
            FilePicker.Default.PickAsync(new PickOptions { PickerTitle = "Sauvegarde tsnx", FileTypes = types }));
        if (result is null) return "";
        await using var stream = await result.OpenReadAsync();
        using var reader = new StreamReader(stream);
        var content = await reader.ReadToEndAsync();
        return JsonSerializer.Serialize(new Dictionary<string, string> { ["name"] = result.FileName, ["content"] = content });
    }

    /// <summary>Remplace l'ensemble des rappels programmés (to-do avec heure + rappel du soir).</summary>
    public string ScheduleReminders(string json)
    {
#if ANDROID
        Platforms.Android.ReminderScheduler.Replace(Android.App.Application.Context, json);
#endif
        return "ok";
    }

    public string NotificationsAllowed()
    {
#if ANDROID
        return AndroidX.Core.App.NotificationManagerCompat.From(Android.App.Application.Context)?.AreNotificationsEnabled() == true ? "true" : "false";
#else
        return "false";
#endif
    }

    public async Task<string> RequestNotifications()
    {
#if ANDROID
        if (OperatingSystem.IsAndroidVersionAtLeast(33))
        {
            var status = await MainThread.InvokeOnMainThreadAsync(Permissions.RequestAsync<Permissions.PostNotifications>);
            if (status != PermissionStatus.Granted) return "false";
        }
        return NotificationsAllowed();
#else
        await Task.CompletedTask;
        return "false";
#endif
    }

    public string SetSystemBars(string mode, string color)
    {
        MainThread.BeginInvokeOnMainThread(() => page.ApplySystemBars(mode == "dark", color));
        return "ok";
    }

    public string ExitApp()
    {
        MainThread.BeginInvokeOnMainThread(MainPage.MoveToBackground);
        return "ok";
    }
}
