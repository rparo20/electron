const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let nextServer = null;

async function startNextServer() {
  if (isDev) {
    // Development mode: assume Next.js server is already running
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const chatDir = process.resourcesPath;
    console.log('Starting Next.js server...');
    console.log('Chat directory:', chatDir);
    console.log('Directory exists:', require('fs').existsSync(chatDir));
    console.log('Package.json exists:', require('fs').existsSync(require('path').join(chatDir, 'package.json')));
    console.log('Next folder exists:', require('fs').existsSync(require('path').join(chatDir, '.next')));
    
    nextServer = spawn('npm', ['run', 'start'], {
      cwd: chatDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true,
      env: { ...process.env, PORT: '3000' }
    });
    
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Next.js server startup timeout'));
    }, 30000);
    
    nextServer.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.log('[Next.js]', text);
      
      if (text.includes('Ready') || text.includes('ready') || text.includes('localhost:3000')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    
    nextServer.stderr.on('data', (data) => {
      console.error('[Next.js Error]', data.toString());
    });
    
    nextServer.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

function createWindow() {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true
    },
    icon: path.join(__dirname, '../build/icon.png'), // Will be added later
    show: false, // Don't show until ready-to-show
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default'
  });

  // Load the Next.js app - always use localhost:3000
  const startUrl = 'http://localhost:3000';
  
  mainWindow.loadURL(startUrl);

  // Show window when ready to prevent visual flash
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    // Focus on window (macOS)
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Emitted when the window is closed
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// This method will be called when Electron has finished initialization
app.whenReady().then(async () => {
  try {
    await startNextServer();
    createWindow();
  } catch (error) {
    console.error('Failed to start Next.js server:', error);
    app.quit();
  }
  
  // macOS specific behavior
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      try {
        await startNextServer();
        createWindow();
      } catch (error) {
        console.error('Failed to start Next.js server:', error);
      }
    }
  });
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
  if (nextServer && !nextServer.killed) {
    nextServer.kill('SIGTERM');
  }
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle app quit
app.on('before-quit', () => {
  if (nextServer && !nextServer.killed) {
    nextServer.kill('SIGTERM');
  }
});

// Security: Prevent navigation to external websites
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    // Allow navigation within the app
    if (parsedUrl.origin !== 'http://localhost:3000' && !navigationUrl.startsWith('file://')) {
      event.preventDefault();
      shell.openExternal(navigationUrl);
    }
  });
});

// Set application menu (optional)
const template = [
  {
    label: 'File',
    submenu: [
      {
        label: 'New Chat',
        accelerator: 'CmdOrCtrl+N',
        click: () => {
          if (mainWindow) {
            mainWindow.webContents.executeJavaScript(`
              // Trigger new chat in the frontend
              window.dispatchEvent(new CustomEvent('electron-new-chat'));
            `);
          }
        }
      },
      { type: 'separator' },
      process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }
    ]
  },
  {
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' }
    ]
  },
  {
    label: 'View',
    submenu: [
      { role: 'reload' },
      { role: 'forceReload' },
      { role: 'toggleDevTools' },
      { type: 'separator' },
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' }
    ]
  },
  {
    label: 'Window',
    submenu: [
      { role: 'minimize' },
      { role: 'close' }
    ]
  }
];

if (process.platform === 'darwin') {
  template.unshift({
    label: app.getName(),
    submenu: [
      { role: 'about' },
      { type: 'separator' },
      { role: 'services' },
      { type: 'separator' },
      { role: 'hide' },
      { role: 'hideOthers' },
      { role: 'unhide' },
      { type: 'separator' },
      { role: 'quit' }
    ]
  });
}

const menu = Menu.buildFromTemplate(template);
Menu.setApplicationMenu(menu);