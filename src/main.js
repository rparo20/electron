const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let nextServer = null;
let backendServer = null;

async function startBackendServer() {
  if (isDev) {
    // Development mode: assume backend server is already running
    console.log('Development mode: Expecting backend server at http://localhost:8000');
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const backendPath = path.join(process.resourcesPath, 'backend', 'bati-chat-backend');
    const modelPath = path.join(process.resourcesPath, 'backend', 'models');
    
    console.log('🚀 Starting AI Backend server...');
    console.log('📂 Backend path:', backendPath);
    console.log('🧠 Model path:', modelPath);
    console.log('✅ Backend exists:', require('fs').existsSync(backendPath));
    console.log('✅ Model exists:', require('fs').existsSync(modelPath));
    
    // 중요: 리소스 파일들이 존재하는지 확인
    if (!require('fs').existsSync(backendPath)) {
      console.error('❌ Backend binary not found! Check packaging configuration.');
      reject(new Error('Backend binary not found at: ' + backendPath));
      return;
    }
    
    if (!require('fs').existsSync(modelPath)) {
      console.error('❌ Model directory not found! Check packaging configuration.');
      reject(new Error('Model directory not found at: ' + modelPath));
      return;
    }
    
    // Make backend executable
    try {
      require('fs').chmodSync(backendPath, '755');
      console.log('✅ Backend made executable');
    } catch (err) {
      console.log('⚠️ Could not set executable permission:', err.message);
    }
    
    // 환경변수 설정 - 모델 파일 경로 명시
    const modelFilePath = path.join(modelPath, 'Qwen3-0.6B-Q8_0.gguf');
    console.log('🧠 Model file path:', modelFilePath);
    console.log('✅ Model file exists:', require('fs').existsSync(modelFilePath));
    
    const backendEnv = {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '8000',
      MODEL_THREADS: '4',
      MODEL_PATH: modelFilePath, // 모델 파일 전체 경로
      PYTHONPATH: path.dirname(backendPath), // Python 경로 설정
      // llama-cpp-python 관련 환경변수
      LLAMA_CPP_LOG_LEVEL: '1', // 로그 레벨
      OMP_NUM_THREADS: '4', // OpenMP 스레드 수
    };
    
    console.log('🔧 Backend environment variables:', {
      HOST: backendEnv.HOST,
      PORT: backendEnv.PORT,
      MODEL_THREADS: backendEnv.MODEL_THREADS,
      MODEL_PATH: backendEnv.MODEL_PATH,
      OMP_NUM_THREADS: backendEnv.OMP_NUM_THREADS
    });
    
    backendServer = spawn(backendPath, [], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: backendEnv,
      cwd: path.dirname(backendPath) // 작업 디렉토리를 백엔드 경로로 설정
    });

    let output = '';
    let isResolved = false;
    const timeout = setTimeout(() => {
      if (!isResolved) {
        console.error('⏰ AI Backend server startup timeout (120 seconds)');
        console.error('📊 Backend output so far:', output);
        reject(new Error('AI Backend server startup timeout after 120 seconds'));
      }
    }, 120000); // 120초로 타임아웃 확대 (모델 로딩 시간 추가 고려)
    
    backendServer.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.log('[AI Backend]', text);
      
      // AI 서버가 준비되었음을 확인 - 더 구체적인 패턴
      if (!isResolved && (
        text.includes('Uvicorn running on') || 
        text.includes('Application startup complete') ||
        text.includes('started server process') ||
        text.includes('Model loaded successfully')
      )) {
        console.log('🎯 AI Backend server startup detected, performing health check...');
        
        // 헬스 체크로 실제 응답 가능한지 확인
        const checkHealth = async () => {
          let healthCheckAttempts = 0;
          const maxHealthChecks = 10;
          
          const attemptHealthCheck = () => {
            if (isResolved) return;
            
            healthCheckAttempts++;
            console.log(`🔍 Health check attempt ${healthCheckAttempts}/${maxHealthChecks}`);
            
            try {
              const http = require('http');
              const options = {
                hostname: '127.0.0.1',
                port: 8000,
                path: '/health',
                method: 'GET',
                timeout: 3000
              };
              
              const req = http.request(options, (res) => {
                if (!isResolved) {
                  console.log('✅ AI Backend health check passed');
                  clearTimeout(timeout);
                  isResolved = true;
                  resolve();
                }
              });
              
              req.on('error', (err) => {
                console.log(`⚠️ Health check ${healthCheckAttempts} failed:`, err.message);
                if (healthCheckAttempts < maxHealthChecks && !isResolved) {
                  setTimeout(attemptHealthCheck, 2000); // 2초 후 재시도
                } else if (!isResolved) {
                  console.log('⚠️ Health check failed, but proceeding anyway...');
                  clearTimeout(timeout);
                  isResolved = true;
                  resolve(); // 헬스체크 실패해도 진행
                }
              });
              
              req.on('timeout', () => {
                req.destroy();
                console.log(`⏰ Health check ${healthCheckAttempts} timeout`);
                if (healthCheckAttempts < maxHealthChecks && !isResolved) {
                  setTimeout(attemptHealthCheck, 2000);
                } else if (!isResolved) {
                  console.log('⚠️ Health check timeout, but proceeding anyway...');
                  clearTimeout(timeout);
                  isResolved = true;
                  resolve();
                }
              });
              
              req.end();
            } catch (err) {
              console.log(`❌ Health check ${healthCheckAttempts} error:`, err.message);
              if (healthCheckAttempts < maxHealthChecks && !isResolved) {
                setTimeout(attemptHealthCheck, 2000);
              } else if (!isResolved) {
                clearTimeout(timeout);
                isResolved = true;
                resolve();
              }
            }
          };
          
          // 3초 후 헬스 체크 시작
          setTimeout(attemptHealthCheck, 3000);
        };
        
        checkHealth();
      }
    });
    
    backendServer.stderr.on('data', (data) => {
      const errorText = data.toString();
      console.error('[AI Backend Error]', errorText);
      
      // 특정 에러가 발생하면 즉시 실패 처리
      if (errorText.includes('Permission denied') || 
          errorText.includes('No such file or directory') ||
          errorText.includes('cannot load model')) {
        if (!isResolved) {
          clearTimeout(timeout);
          isResolved = true;
          reject(new Error('AI Backend startup failed: ' + errorText));
        }
      }
    });
    
    backendServer.on('error', (err) => {
      console.error('❌ AI Backend process error:', err);
      if (!isResolved) {
        clearTimeout(timeout);
        isResolved = true;
        reject(err);
      }
    });

    backendServer.on('close', (code) => {
      console.log(`🔚 AI Backend server process closed with code ${code}`);
      if (code !== 0 && !isResolved) {
        clearTimeout(timeout);
        isResolved = true;
        reject(new Error(`AI Backend server exited with code ${code}`));
      }
    });
  });
}

async function startNextServer() {
  if (isDev) {
    // Development mode: assume Next.js server is already running
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const chatDir = process.resourcesPath;
    const packageJsonPath = path.join(chatDir, 'package.json');
    const nextDir = path.join(chatDir, '.next');
    
    console.log('🌐 Starting Next.js frontend server...');
    console.log('📂 Chat directory:', chatDir);
    console.log('✅ Directory exists:', require('fs').existsSync(chatDir));
    console.log('✅ Package.json exists:', require('fs').existsSync(packageJsonPath));
    console.log('✅ Next folder exists:', require('fs').existsSync(nextDir));
    
    // 중요: 필요한 파일들이 존재하는지 확인
    if (!require('fs').existsSync(packageJsonPath)) {
      console.error('❌ Package.json not found! Check packaging configuration.');
      reject(new Error('Package.json not found at: ' + packageJsonPath));
      return;
    }
    
    if (!require('fs').existsSync(nextDir)) {
      console.error('❌ .next build folder not found! Check packaging configuration.');
      reject(new Error('.next folder not found at: ' + nextDir));
      return;
    }
    
    nextServer = spawn('npm', ['run', 'start'], {
      cwd: chatDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true,
      env: { 
        ...process.env, 
        PORT: '3001',
        NODE_ENV: 'production'
      }
    });
    
    let output = '';
    let isResolved = false;
    const timeout = setTimeout(() => {
      if (!isResolved) {
        console.error('⏰ Next.js server startup timeout (60 seconds)');
        reject(new Error('Next.js server startup timeout'));
      }
    }, 60000); // 60초 타임아웃
    
    nextServer.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      console.log('[Next.js]', text);
      
      // Next.js 서버가 준비되었음을 확인 - 더 구체적인 패턴
      if (!isResolved && (
        text.includes('Ready on') || 
        text.includes('ready - started server') ||
        text.includes('Local:') ||
        text.includes('localhost:3001')
      )) {
        console.log('🎯 Next.js server startup detected, verifying connection...');
        
        // HTTP 연결 확인
        const verifyConnection = () => {
          try {
            const http = require('http');
            const options = {
              hostname: '127.0.0.1',
              port: 3001,
              path: '/',
              method: 'GET',
              timeout: 5000
            };
            
            const req = http.request(options, (res) => {
              if (!isResolved) {
                console.log('✅ Next.js server connection verified');
                clearTimeout(timeout);
                isResolved = true;
                resolve();
              }
            });
            
            req.on('error', (err) => {
              console.log('⚠️ Next.js connection check failed:', err.message);
              // 연결 실패해도 2초 후 진행 (서버가 아직 완전히 시작되지 않았을 수 있음)
              setTimeout(() => {
                if (!isResolved) {
                  clearTimeout(timeout);
                  isResolved = true;
                  resolve();
                }
              }, 2000);
            });
            
            req.on('timeout', () => {
              req.destroy();
              setTimeout(() => {
                if (!isResolved) {
                  clearTimeout(timeout);
                  isResolved = true;
                  resolve();
                }
              }, 2000);
            });
            
            req.end();
          } catch (err) {
            console.log('❌ Next.js connection error:', err.message);
            setTimeout(() => {
              if (!isResolved) {
                clearTimeout(timeout);
                isResolved = true;
                resolve();
              }
            }, 2000);
          }
        };
        
        // 2초 후 연결 확인 시도
        setTimeout(verifyConnection, 2000);
      }
    });
    
    nextServer.stderr.on('data', (data) => {
      const errorText = data.toString();
      console.error('[Next.js Error]', errorText);
      
      // 치명적 에러 패턴 확인
      if (errorText.includes('ENOENT') || 
          errorText.includes('Cannot resolve module') ||
          errorText.includes('Error: listen EADDRINUSE')) {
        if (!isResolved) {
          clearTimeout(timeout);
          isResolved = true;
          reject(new Error('Next.js startup failed: ' + errorText));
        }
      }
    });
    
    nextServer.on('error', (err) => {
      console.error('❌ Next.js process error:', err);
      if (!isResolved) {
        clearTimeout(timeout);
        isResolved = true;
        reject(err);
      }
    });
    
    nextServer.on('close', (code) => {
      console.log(`🔚 Next.js server process closed with code ${code}`);
      if (code !== 0 && !isResolved) {
        clearTimeout(timeout);
        isResolved = true;
        reject(new Error(`Next.js server exited with code ${code}`));
      }
    });
  });
}

function createLoadingWindow() {
  // Create loading window first
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true
    },
    icon: path.join(__dirname, '../build/icon.png'),
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    resizable: false, // 로딩 화면은 크기 조절 불가
    center: true
  });

  // Load loading screen first
  const loadingPath = path.join(__dirname, 'loading.html');
  mainWindow.loadFile(loadingPath);

  // Show loading window immediately
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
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

function switchToMainApp() {
  if (!mainWindow) {
    console.error('❌ Main window not available for switching');
    return;
  }
  
  console.log('🎯 Switching to main chat application...');
  
  // Resize window for main app
  mainWindow.setResizable(true);
  mainWindow.setSize(1200, 800);
  mainWindow.center();
  
  // Load the main Next.js app with error handling
  const startUrl = 'http://localhost:3001';
  console.log('🌐 Loading main app URL:', startUrl);
  
  mainWindow.loadURL(startUrl).then(() => {
    console.log('✅ Main application loaded successfully');
  }).catch((error) => {
    console.error('❌ Failed to load main application:', error);
    
    // 로딩 실패 시 에러 페이지 표시
    const errorHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>연결 오류</title>
      <style>
        body { 
          font-family: -apple-system, BlinkMacSystemFont, sans-serif; 
          text-align: center; 
          padding: 50px;
          background: #f5f5f5;
        }
        .error-container {
          background: white;
          border-radius: 10px;
          padding: 30px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
          max-width: 500px;
          margin: 0 auto;
        }
        .error-title { color: #e74c3c; font-size: 24px; margin-bottom: 20px; }
        .error-message { color: #666; margin-bottom: 30px; line-height: 1.6; }
        .retry-button {
          background: #3498db;
          color: white;
          border: none;
          padding: 12px 24px;
          border-radius: 5px;
          cursor: pointer;
          font-size: 16px;
        }
        .retry-button:hover { background: #2980b9; }
      </style>
    </head>
    <body>
      <div class="error-container">
        <div class="error-title">🚨 연결 오류</div>
        <div class="error-message">
          AI 채팅 서버에 연결할 수 없습니다.<br>
          서버가 아직 시작 중이거나 오류가 발생했을 수 있습니다.<br>
          잠시 후 다시 시도해주세요.
        </div>
        <button class="retry-button" onclick="location.reload()">다시 시도</button>
      </div>
      <script>
        // 5초 후 자동으로 다시 시도
        setTimeout(() => {
          location.href = '${startUrl}';
        }, 5000);
      </script>
    </body>
    </html>
    `;
    
    mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(errorHtml));
  });
}

// This method will be called when Electron has finished initialization
app.whenReady().then(async () => {
  let serverStartupSuccess = false;
  
  try {
    console.log('🚀 Starting Bati Chat Application...');
    
    // 1단계: 로딩 화면 먼저 표시
    createLoadingWindow();
    console.log('💫 Loading screen displayed');
    
    // 2단계: AI 백엔드 서버 시작
    try {
      console.log('🔄 Starting AI Backend server...');
      await startBackendServer();
      console.log('✅ AI Backend server ready');
    } catch (backendError) {
      console.error('❌ AI Backend server failed to start:', backendError.message);
      // 백엔드 실패해도 계속 진행 (오프라인 모드)
    }
    
    // 3단계: Next.js 프론트엔드 서버 시작
    try {
      console.log('🔄 Starting Next.js frontend server...');
      await startNextServer();
      console.log('✅ Frontend server ready');
      serverStartupSuccess = true;
    } catch (frontendError) {
      console.error('❌ Frontend server failed to start:', frontendError.message);
      
      // 프론트엔드 서버 실패 시 에러 화면 표시
      if (mainWindow) {
        const startupErrorHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Bati Chat - 시작 오류</title>
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, sans-serif; 
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              text-align: center; 
              padding: 50px;
              height: 100vh;
              margin: 0;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .error-container {
              background: rgba(0,0,0,0.3);
              border-radius: 15px;
              padding: 40px;
              backdrop-filter: blur(10px);
              max-width: 600px;
              border: 1px solid rgba(255,255,255,0.1);
            }
            .error-title { 
              font-size: 32px; 
              margin-bottom: 20px; 
              color: #ff6b6b;
            }
            .error-message { 
              font-size: 18px;
              margin-bottom: 30px; 
              line-height: 1.6; 
              opacity: 0.9;
            }
            .error-details {
              background: rgba(0,0,0,0.2);
              border-radius: 8px;
              padding: 20px;
              margin: 20px 0;
              font-family: monospace;
              font-size: 14px;
              text-align: left;
              overflow-x: auto;
            }
            .restart-button {
              background: linear-gradient(45deg, #ff6b6b, #ffa500);
              color: white;
              border: none;
              padding: 15px 30px;
              border-radius: 25px;
              cursor: pointer;
              font-size: 18px;
              font-weight: bold;
              margin: 10px;
              transition: transform 0.2s;
            }
            .restart-button:hover { 
              transform: scale(1.05); 
            }
          </style>
        </head>
        <body>
          <div class="error-container">
            <div class="error-title">⚠️ 앱 시작 오류</div>
            <div class="error-message">
              Bati Chat을 시작하는 중에 문제가 발생했습니다.<br>
              다음과 같은 원인이 있을 수 있습니다:
            </div>
            <div class="error-details">
              • Next.js 서버 시작 실패<br>
              • 포트 3001이 이미 사용 중<br>
              • 앱 패키징 파일 누락<br>
              • 시스템 리소스 부족<br><br>
              오류 상세: ${frontendError.message}
            </div>
            <button class="restart-button" onclick="require('electron').remote.app.relaunch(); require('electron').remote.app.exit();">앱 재시작</button>
            <button class="restart-button" onclick="require('electron').remote.app.quit();">앱 종료</button>
          </div>
        </body>
        </html>
        `;
        
        mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(startupErrorHtml));
      }
      
      return; // 더 이상 진행하지 않음
    }
    
    // 4단계: 메인 앱으로 전환 (서버 시작이 성공한 경우에만)
    if (serverStartupSuccess) {
      console.log('🎯 All servers ready, switching to main app in 3 seconds...');
      setTimeout(() => {
        try {
          switchToMainApp();
          console.log('✅ Main application transition completed');
        } catch (switchError) {
          console.error('❌ Failed to switch to main app:', switchError);
        }
      }, 3000); // 3초 대기 후 전환 (더 안정적)
    }
    
  } catch (error) {
    console.error('💥 Critical startup error:', error);
    
    // 치명적 오류 시 에러 다이얼로그 표시 후 종료
    const { dialog } = require('electron');
    dialog.showErrorBox('Bati Chat 시작 오류', 
      `앱을 시작할 수 없습니다.\n\n오류 내용: ${error.message}\n\n앱을 재설치해보세요.`);
    
    app.quit();
  }
  
  // macOS specific behavior
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      try {
        console.log('🍎 macOS app activation - restarting...');
        createLoadingWindow();
        
        try {
          await startBackendServer();
        } catch (err) {
          console.log('⚠️ Backend restart failed:', err.message);
        }
        
        try {
          await startNextServer();
          setTimeout(() => switchToMainApp(), 3000);
        } catch (err) {
          console.error('❌ Frontend restart failed:', err.message);
        }
      } catch (error) {
        console.error('❌ Failed to restart servers:', error);
      }
    }
  });
});

// Quit when all windows are closed, except on macOS
app.on('window-all-closed', () => {
  // Cleanup both servers
  if (backendServer && !backendServer.killed) {
    console.log('Stopping AI Backend server...');
    backendServer.kill('SIGTERM');
  }
  if (nextServer && !nextServer.killed) {
    console.log('Stopping Next.js server...');
    nextServer.kill('SIGTERM');
  }
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Handle app quit
app.on('before-quit', () => {
  // Cleanup both servers
  if (backendServer && !backendServer.killed) {
    console.log('Stopping AI Backend server...');
    backendServer.kill('SIGTERM');
  }
  if (nextServer && !nextServer.killed) {
    console.log('Stopping Next.js server...');
    nextServer.kill('SIGTERM');
  }
});

// Security: Prevent navigation to external websites
app.on('web-contents-created', (event, contents) => {
  contents.on('will-navigate', (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    // Allow navigation within the app
    if (parsedUrl.origin !== 'http://localhost:3001' && !navigationUrl.startsWith('file://')) {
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