using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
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

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern IntPtr LoadLibraryW(string path);

        // The WebView2 DLLs are resources of this exe. Unpacked next to the profile (not the exe),
        // so a read-only download folder works, and loaded from real files so the SDK can find its
        // native loader beside the assembly.
        static string unpacked;

        static void Unpack()
        {
            var self = Assembly.GetExecutingAssembly();
            unpacked = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Chogan", "bin", self.GetName().Version.ToString());
            var native = Path.Combine(unpacked, "runtimes", "win-x64", "native");
            Directory.CreateDirectory(native);
            foreach (var name in new[] { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll" })
            {
                var targets = name == "WebView2Loader.dll" ? new[] { Path.Combine(native, name), Path.Combine(unpacked, name) } : new[] { Path.Combine(unpacked, name) };
                foreach (var t in targets)
                {
                    if (File.Exists(t)) continue;
                    using (var r = self.GetManifestResourceStream(name))
                    using (var f = File.Create(t + ".tmp")) r.CopyTo(f);
                    File.Move(t + ".tmp", t);
                }
            }
            if (LoadLibraryW(Path.Combine(native, "WebView2Loader.dll")) == IntPtr.Zero)
                throw new DllNotFoundException("WebView2Loader.dll: " + Marshal.GetLastWin32Error());
            AppDomain.CurrentDomain.AssemblyResolve += (s, e) =>
            {
                var file = Path.Combine(unpacked, new AssemblyName(e.Name).Name + ".dll");
                return File.Exists(file) ? Assembly.LoadFrom(file) : null;
            };
        }

        [STAThread]
        static int Main(string[] args)
        {
            try { Unpack(); }
            catch (Exception ex)
            {
                MessageBox.Show("Chogan could not unpack its files.\n\n" + ex.GetType().Name + ": " + ex.Message, "Chogan");
                return 1;
            }
            return Run(args);
        }

        // Separate method: it names the WebView2 types, so it must not be compiled before Unpack() has
        // registered the resolver.
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        static int Run(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var form = new MainForm();
            // --selftest <file>: open the app, write OK or the error to <file>, exit. CI runs this on
            // a real Windows runner because the exe cannot be tried anywhere else.
            if (args.Length == 2 && args[0] == "--selftest") form.SelfTest(args[1]);
            Application.Run(form);
            return form.ExitCode;
        }

        sealed class MainForm : Form
        {
            readonly WebView2 view = new WebView2();
            FormWindowState lastState;
            FormBorderStyle lastBorder;
            bool full;
            public int ExitCode;
            string selftestFile;

            public void SelfTest(string file)
            {
                selftestFile = file;
                var t = new Timer { Interval = 60000 };
                t.Tick += (s, e) => Finish("FAIL: no navigation finished in 60s", 1);
                t.Start();
            }

            void Finish(string text, int code)
            {
                File.WriteAllText(selftestFile, text);
                ExitCode = code;
                Close();
            }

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
                    if (selftestFile != null) { Finish("FAIL: " + ex.GetType().Name + ": " + ex.Message, 1); return; }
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
                if (selftestFile != null)
                    core.NavigationCompleted += (s, e) => Finish(e.IsSuccess ? "OK " + core.DocumentTitle : "FAIL: navigation " + e.WebErrorStatus, e.IsSuccess ? 0 : 1);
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
