#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('🚀 Starting development environment...\n');

const projectRoot = path.join(__dirname, '../..');
const chatDir = path.join(projectRoot, 'chat');
const electronDir = path.join(projectRoot, 'electron-app');

let nextProcess = null;
let electronProcess = null;

function startNextDev() {
  return new Promise((resolve, reject) => {
    console.log('🔥 Starting Next.js development server...');
    
    nextProcess = spawn('npm', ['run', 'dev'], {
      cwd: chatDir,
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: true
    });
    
    let output = '';
    
    nextProcess.stdout.on('data', (data) => {
      const text = data.toString();
      output += text;
      process.stdout.write(`[Next.js] ${text}`);
      
      // Check if Next.js is ready
      if (text.includes('Ready') || text.includes('localhost:3000') || text.includes('Local:')) {
        console.log('🎉 Next.js server is ready!');
        resolve();
      }
    });
    
    nextProcess.stderr.on('data', (data) => {
      const text = data.toString();
      process.stderr.write(`[Next.js Error] ${text}`);
    });
    
    nextProcess.on('error', (err) => {
      console.error('❌ Failed to start Next.js:', err.message);
      reject(err);
    });
    
    nextProcess.on('close', (code) => {
      if (code !== 0) {
        console.error(`❌ Next.js process exited with code ${code}`);
      }
    });
    
    // Timeout after 60 seconds
    setTimeout(() => {
      if (!output.includes('Ready') && !output.includes('localhost:3000')) {
        reject(new Error('Next.js startup timeout'));
      }
    }, 60000);
  });
}

function startElectron() {
  console.log('⚡ Starting Electron application...');
  
  electronProcess = spawn('npm', ['run', 'dev:electron'], {
    cwd: electronDir,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NODE_ENV: 'development' }
  });
  
  electronProcess.on('error', (err) => {
    console.error('❌ Failed to start Electron:', err.message);
  });
  
  electronProcess.on('close', (code) => {
    console.log(`Electron process exited with code ${code}`);
    cleanup();
  });
}

function cleanup() {
  console.log('\n🧹 Cleaning up processes...');
  
  if (nextProcess && !nextProcess.killed) {
    nextProcess.kill('SIGTERM');
  }
  
  if (electronProcess && !electronProcess.killed) {
    electronProcess.kill('SIGTERM');
  }
  
  process.exit(0);
}

// Handle process termination
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);

async function main() {
  try {
    // Check if dependencies are installed
    const chatNodeModules = path.join(chatDir, 'node_modules');
    const electronNodeModules = path.join(electronDir, 'node_modules');
    
    if (!fs.existsSync(chatNodeModules)) {
      console.log('📦 Installing frontend dependencies...');
      const { execSync } = require('child_process');
      execSync('npm install', { cwd: chatDir, stdio: 'inherit' });
    }
    
    if (!fs.existsSync(electronNodeModules)) {
      console.log('📦 Installing Electron dependencies...');
      const { execSync } = require('child_process');
      execSync('npm install', { cwd: electronDir, stdio: 'inherit' });
    }
    
    // Start Next.js dev server first
    await startNextDev();
    
    // Wait a bit more for Next.js to fully start
    setTimeout(() => {
      console.log('🚀 Next.js is ready, starting Electron...');
      startElectron();
    }, 3000);
    
  } catch (error) {
    console.error('\n❌ Development startup failed:', error.message);
    cleanup();
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };