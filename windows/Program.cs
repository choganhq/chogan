using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Chogan
{
    // A window around the web app, nothing more (#1675). The games, their saves and their updates
    // all come from the web build; this file only hosts them. No telemetry, no extra permissions.
    static class Program
    {
        const string Home = "https://choganhq.github.io/chogan/";
        const string RuntimeUrl = "https://developer.microsoft.com/microsoft-edge/webview2/";

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }

        sealed class MainForm : Form
        {
            readonly WebView2 view = new WebView2();
            FormWindowState lastState;
            FormBorderStyle lastBorder;
            bool full;

            public MainForm()
            {
                Text = "Chogan";
                Width = 1100; Height = 760; MinimumSize = new System.Drawing.Size(360, 480);
                StartPosition = FormStartPosition.CenterScreen;
                BackColor = System.Drawing.ColorTranslator.FromHtml("#FBF6EF");
                try { Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }
                view.Dock = DockStyle.Fill;
                Controls.Add(view);
                KeyPreview = true;
                KeyDown += (s, e) => { if (e.KeyCode == Keys.F11) { ToggleFull(); e.Handled = true; } };
                Load += async (s, e) => await Start();
            }

            void ToggleFull()
            {
                if (!full) { lastState = WindowState; lastBorder = FormBorderStyle; FormBorderStyle = FormBorderStyle.None; WindowState = FormWindowState.Maximized; }
                else { FormBorderStyle = lastBorder; WindowState = lastState; }
                full = !full;
            }

            async System.Threading.Tasks.Task Start()
            {
                try
                {
                    // Own profile folder so saves do not depend on where the exe sits.
                    var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Chogan", "WebView2");
                    var env = await CoreWebView2Environment.CreateAsync(null, data);
                    await view.EnsureCoreWebView2Async(env);
                }
                catch (WebView2RuntimeNotFoundException)
                {
                    if (MessageBox.Show("Chogan needs the Microsoft Edge WebView2 runtime, which is missing.\n\nOpen the download page?", "Chogan", MessageBoxButtons.YesNo) == DialogResult.Yes)
                        Process.Start(new ProcessStartInfo(RuntimeUrl) { UseShellExecute = true });
                    Close();
                    return;
                }
                catch (Exception ex)
                {
                    // Any other failure (a missing DLL, a locked profile folder) used to be reported as
                    // a missing runtime, which sent a tester to install what was already there.
                    MessageBox.Show("Chogan could not start its web view.\n\n" + ex.GetType().Name + ": " + ex.Message, "Chogan");
                    Close();
                    return;
                }
                var core = view.CoreWebView2;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.DocumentTitleChanged += (s, e) => Text = string.IsNullOrEmpty(core.DocumentTitle) ? "Chogan" : core.DocumentTitle;
                // Anything outside the app opens in the default browser, never inside this window.
                core.NewWindowRequested += (s, e) => { e.Handled = true; OpenOutside(e.Uri); };
                core.NavigationStarting += (s, e) =>
                {
                    if (!e.Uri.StartsWith(Home, StringComparison.OrdinalIgnoreCase) && !e.Uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase))
                    { e.Cancel = true; OpenOutside(e.Uri); }
                };
                core.Navigate(Home);
            }

            static void OpenOutside(string uri)
            {
                if (uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                    Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
            }
        }
    }
}
