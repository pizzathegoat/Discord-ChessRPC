using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

internal static class TrayController
{
    private const string ControlUrl = "http://127.0.0.1:3021";
    private static string projectRoot;
    private static NotifyIcon trayIcon;
    private static ToolStripMenuItem statusItem;
    private static ToolStripMenuItem pauseItem;
    private static ToolStripMenuItem resumeItem;
    private static ToolStripMenuItem startItem;
    private static ToolStripMenuItem stopItem;
    private static System.Windows.Forms.Timer statusTimer;
    private static Mutex instanceMutex;

    [STAThread]
    private static void Main()
    {
        bool createdNew;
        instanceMutex = new Mutex(true, "Local\\ChessComDiscordRpcTray", out createdNew);
        if (!createdNew) return;

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        projectRoot = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar)).FullName;

        ContextMenuStrip menu = new ContextMenuStrip();
        statusItem = new ToolStripMenuItem("Server: Checking...") { Enabled = false };
        pauseItem = new ToolStripMenuItem("Pause activity", null, delegate { SendCommand("/pause"); RefreshStatus(); });
        resumeItem = new ToolStripMenuItem("Resume activity", null, delegate { SendCommand("/resume"); RefreshStatus(); });
        startItem = new ToolStripMenuItem("Start server", null, StartServer);
        stopItem = new ToolStripMenuItem("Stop server", null, delegate { SendCommand("/shutdown"); RefreshStatus(); });
        ToolStripMenuItem exitItem = new ToolStripMenuItem("Exit tray app", null, ExitTrayApp);

        menu.Items.Add(statusItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(pauseItem);
        menu.Items.Add(resumeItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(startItem);
        menu.Items.Add(stopItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(exitItem);
        menu.Opening += delegate { RefreshStatus(); };

        trayIcon = new NotifyIcon
        {
            Icon = CreateChessIcon(),
            Text = "Chess.com Discord RPC",
            ContextMenuStrip = menu,
            Visible = true
        };
        trayIcon.DoubleClick += delegate { menu.Show(Cursor.Position); };

        statusTimer = new System.Windows.Forms.Timer { Interval = 2000 };
        statusTimer.Tick += delegate { RefreshStatus(); };
        statusTimer.Start();

        StartServer(null, EventArgs.Empty);
        RefreshStatus();
        Application.Run();
    }

    private static void StartServer(object sender, EventArgs args)
    {
        string scriptPath = Path.Combine(projectRoot, "scripts", "start-hidden.ps1");
        try
        {
            ProcessStartInfo info = new ProcessStartInfo
            {
                FileName = "powershell.exe",
                Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + scriptPath + "\"",
                WorkingDirectory = projectRoot,
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            Process.Start(info);
            ShowMessage("Server start requested.", ToolTipIcon.Info);
        }
        catch (Exception error)
        {
            ShowMessage("Could not start the server: " + error.Message, ToolTipIcon.Error);
        }
        RefreshStatus();
    }

    private static void SendCommand(string path)
    {
        try
        {
            Request(path, "POST");
        }
        catch (Exception error)
        {
            ShowMessage("Could not contact the local server: " + error.Message, ToolTipIcon.Warning);
        }
    }

    private static string Request(string path, string method)
    {
        HttpWebRequest request = (HttpWebRequest)WebRequest.Create(ControlUrl + path);
        request.Method = method;
        request.Proxy = null;
        request.Timeout = 1200;
        request.ReadWriteTimeout = 1200;
        request.KeepAlive = false;
        if (method == "POST") request.ContentLength = 0;
        using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
        using (StreamReader reader = new StreamReader(response.GetResponseStream()))
        {
            return reader.ReadToEnd();
        }
    }

    private static void RefreshStatus()
    {
        bool running = false;
        bool paused = false;
        try
        {
            string status = Request("/status", "GET");
            running = status.IndexOf("\"running\":true", StringComparison.OrdinalIgnoreCase) >= 0;
            paused = status.IndexOf("\"paused\":true", StringComparison.OrdinalIgnoreCase) >= 0;
        }
        catch { }

        statusItem.Text = !running ? "Server: Stopped" : paused ? "Server: Running (activity paused)" : "Server: Running";
        startItem.Enabled = !running;
        stopItem.Enabled = running;
        pauseItem.Enabled = running && !paused;
        resumeItem.Enabled = running && paused;
    }

    private static void ShowMessage(string message, ToolTipIcon icon)
    {
        if (trayIcon != null && trayIcon.Visible)
            trayIcon.ShowBalloonTip(2200, "Chess.com Discord RPC", message, icon);
    }

    private static void ExitTrayApp(object sender, EventArgs args)
    {
        statusTimer.Stop();
        trayIcon.Visible = false;
        trayIcon.Dispose();
        statusTimer.Dispose();
        instanceMutex.ReleaseMutex();
        instanceMutex.Dispose();
        Application.Exit();
    }

    private static Icon CreateChessIcon()
    {
        using (Bitmap bitmap = new Bitmap(32, 32))
        using (Graphics graphics = Graphics.FromImage(bitmap))
        using (SolidBrush background = new SolidBrush(Color.FromArgb(45, 136, 65)))
        using (Font font = new Font("Segoe UI Symbol", 23, FontStyle.Regular, GraphicsUnit.Pixel))
        {
            graphics.SmoothingMode = SmoothingMode.AntiAlias;
            graphics.Clear(Color.Transparent);
            graphics.FillEllipse(background, 1, 1, 30, 30);
            graphics.DrawString("\u265E", font, Brushes.White, -1, -3);
            IntPtr handle = bitmap.GetHicon();
            Icon temporary = Icon.FromHandle(handle);
            Icon copy = (Icon)temporary.Clone();
            temporary.Dispose();
            DestroyIcon(handle);
            return copy;
        }
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool DestroyIcon(IntPtr handle);
}
