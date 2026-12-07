namespace Tsnx;

/// <summary>
/// Page unique : un HybridWebView qui affiche l'interface web partagée (wwwroot = build de la PWA).
/// </summary>
public class MainPage : ContentPage
{
    private readonly HybridWebView _web;

    public MainPage()
    {
        // Le contenu reste dans la zone sûre (barres système, encoche, clavier) ;
        // la couleur de fond de la page sert de couleur aux barres système (bord à bord Android 15+).
        SafeAreaEdges = SafeAreaEdges.All;
        BackgroundColor = Color.FromArgb("#09090B");

        _web = new HybridWebView
        {
            HybridRoot = "wwwroot",
            DefaultFile = "index.html",
        };
        _web.SetInvokeJavaScriptTarget(new NativeBridge(this));
        Content = _web;
    }

    /// <summary>Bouton Retour : l'interface ferme d'abord la feuille ouverte, puis revient à l'Accueil.</summary>
    protected override bool OnBackButtonPressed()
    {
        _ = HandleBackAsync();
        return true;
    }

    private async Task HandleBackAsync()
    {
        try
        {
            var handled = await _web.EvaluateJavaScriptAsync("window.tsnxOnBack ? String(window.tsnxOnBack()) : 'false'");
            if (handled?.Trim('"') == "true")
                return;
        }
        catch
        {
            // En cas d'échec du script, on laisse le comportement système (mise en arrière-plan).
        }
        MoveToBackground();
    }

    public static void MoveToBackground()
    {
#if ANDROID
        Platform.CurrentActivity?.MoveTaskToBack(true);
#endif
    }

    /// <summary>Accorde la couleur de fond et les icônes des barres système au thème de l'app.</summary>
    public void ApplySystemBars(bool dark, string color)
    {
        BackgroundColor = Color.FromArgb(color);
#if ANDROID
        var activity = Platform.CurrentActivity;
        var window = activity?.Window;
        if (window is null) return;
        var controller = AndroidX.Core.View.WindowCompat.GetInsetsController(window, window.DecorView);
        if (controller is null) return;
        controller.AppearanceLightStatusBars = !dark;
        controller.AppearanceLightNavigationBars = !dark;
#endif
    }
}
